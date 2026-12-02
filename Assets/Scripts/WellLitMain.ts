// WellLitMain.ts
// Owns: the WellLit run — phases fitting -> fitted (fitConfirmSeconds) -> running -> complete,
// the dispense logic (dispenseAt), per-frame plate/tube visibility (look-back pulse, rack arrow), the voice
// "done" listening window (VoiceSource, WellLitVoice.ts),
// and the public LEAF test API. Attached to WellLitRoot.
// @inputs: plateView, rackView, previewPipette, stepLabelUI, statusLineUI, controlsUI,
//          standInTagsUI, camera + tuning knobs (see below).
// Must NOT: build visuals (views own them), create UI text (UI modules own it), or find the tip
// itself — the tip arrives only through the TipSource interface (WellLitTipSource.ts).

import { WellLitPlateView } from "./WellLitPlateView";
import { WellLitRackView } from "./WellLitRackView";
import { WellLitPreviewPipette } from "./WellLitPreviewPipette";
import { WellLitStepLabelUI } from "./WellLitStepLabelUI";
import { WellLitStatusLineUI } from "./WellLitStatusLineUI";
import { WellLitControlsUI } from "./WellLitControlsUI";
import { WellLitStandInTagsUI } from "./WellLitStandInTagsUI";
import { TipSource } from "./WellLitTipSource";
import { VoiceSource, AsrVoiceSource, doneCommandWord, undoCommandWord } from "./WellLitVoice";
import { WellLitState, Phase } from "./WellLitState";
import { WellLitPlateGeometry } from "./WellLitPlateGeometry";
import { WellLitVisibility } from "./WellLitVisibility";
import { TRANSFERS } from "./WellLitPlateLayout";
import {
  parseWellId,
  LABEL_OFFSET_FROM_COL12,
  ARROW_OFFSET_FROM_COL1,
  TOTAL_TRANSFERS,
} from "./WellLitSceneContracts";

/** Done / New plate: this far in front of row H (along the plate's rows) and below the plate top. */
const CONTROLS_FRONT_OF_ROW_H_CM = 3.25;
const CONTROLS_BELOW_TOP_CM = -0.8;

export type DispenseResult = "correct" | "wrong" | "miss" | "ignored";

export interface WellLitSnapshot {
  phase: Phase;
  stepIndex: number;
  nextWell: string | null;
  doneWells: string[];
  wrongCount: number;
  labelText: string;
  statusText: string;
  tubeGlowIndex: number;
  pulseCount: number;
  /** Label pulses on look-back (one per return to view). */
  labelPulseCount: number;
  arrowVisible: boolean;
  plateVisible: boolean;
  lastWrongWell: string | null;
  /** Well a release would count for right now (pipette held, tip within the hit rule), else null. */
  aimWell: string | null;
  tipHeld: boolean;
  /** Voice "done"/"next" is listened for (running phase only). */
  voiceListening: boolean;
  /** Voice commands that dispensed (counted for the test log). */
  voiceDoneCount: number;
}

@component
export class WellLitMain extends BaseScriptComponent {
  // ---- Authored refs (wired by bootstrap) ----
  @input plateView!: WellLitPlateView;
  @input rackView!: WellLitRackView;
  @input previewPipette!: WellLitPreviewPipette;
  @input stepLabelUI!: WellLitStepLabelUI;
  @input statusLineUI!: WellLitStatusLineUI;
  @input controlsUI!: WellLitControlsUI;
  @input @allowUndefined standInTagsUI: WellLitStandInTagsUI;
  @input @allowUndefined camera: Camera;

  // ---- Tuning ----
  @input @widget(new SliderWidget(0.2, 1.0, 0.05)) hitRadiusCm: number = 0.45;
  @input fitConfirmSeconds: number = 2;
  @input pulseTimes: number = 2;
  @input wrongFlashSeconds: number = 0.6;
  @input maxTipHeightCm: number = 6;
  @input tubeViewMarginNdc: number = 0.0;
  @input debugColliders: boolean = false;
  @input debugLog: boolean = false;

  private state = new WellLitState();
  private geometry = new WellLitPlateGeometry();
  private tipSource: TipSource | null = null;
  private started = false;
  private refsOk = false;

  private plateVisible = true;
  private plateVisibleOverride: boolean | null = null;
  private arrowVisible = false;
  private pulseCount = 0;
  private labelPulseCount = 0;
  private tipHeld = false;
  private aimWell: string | null = null;
  private lastDispenseResult: DispenseResult = "ignored";
  private fitTimer: DelayedCallbackEvent;
  // Hands-free done: both hands hold the pipette and the tube, so a final transcript of just "done"/"next"
  // runs the Done path. Listening only while running (after the fit; stops when loaded or reset).
  private voice: VoiceSource = new AsrVoiceSource();
  private voiceDoneCount = 0;
  /** Where the A1 tap landed (null = use the plate's known A1 centre). */
  private a1TapPos: vec3 | null = null;
  /** How long the label shows 'Heard "done"' after a voice command counted. */
  private static readonly HEARD_SECONDS = 1.5;
  private heardTimer: DelayedCallbackEvent;

  onAwake(): void {
    this.refsOk = this.validateRefs();
    this.fitTimer = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent;
    this.fitTimer.bind(() => this.onFitConfirmElapsed());
    this.heardTimer = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent;
    this.heardTimer.bind(() => this.onHeardElapsed());
    // Cross-component work waits for OnStartEvent: siblings have not awoken yet.
    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  private validateRefs(): boolean {
    const missing: string[] = [];
    if (!this.plateView) missing.push("plateView");
    if (!this.rackView) missing.push("rackView");
    if (!this.previewPipette) missing.push("previewPipette");
    if (!this.stepLabelUI) missing.push("stepLabelUI");
    if (!this.statusLineUI) missing.push("statusLineUI");
    if (!this.controlsUI) missing.push("controlsUI");
    if (missing.length > 0) {
      print("WellLitMain: required @input not wired: " + missing.join(", ") + ". Check bootstrap wiring.");
      return false;
    }
    if (!this.camera) print("WellLitMain: camera not wired; plate/tube visibility checks fail open (always visible).");
    return true;
  }

  private onStart(): void {
    if (!this.refsOk) return;
    this.tipSource = this.previewPipette;
    this.tipSource.onGrab.add(() => {
      this.tipHeld = true;
    });
    this.tipSource.onRelease.add((tip: vec3) => {
      this.tipHeld = false;
      this.setAim(null);
      this.lastDispenseResult = this.dispenseAt(tip);
    });
    // Fit from where the user actually taps: first tap on the plate top = A1, second = H12, at their hit points.
    this.plateView.onPlateTapped.add((p: vec3) => this.onPlateTap(p));
    this.controlsUI.onDone.add(() => this.pressDone());
    this.controlsUI.onNewPlate.add(() => this.newPlate());
    this.controlsUI.onUndo.add(() => this.undo());
    if (this.standInTagsUI) this.standInTagsUI.setTagsVisible(true);
    if (this.debugColliders) this.setColliderDebugAll(this.getSceneObject(), true);
    this.started = true;
    this.enterFitting();
  }

  // ======================= Public test API (LEAF) =======================

  /**
   * During fitting: 'A1' then 'H12' fits the plate. A pinch / click on the plate top calls this with its hit point.
   * tapWorldPos (optional): where the tap landed. With it, the fit uses the tap's X/Z for that corner (the plate top
   * height stays the stand-in plate's); without it (test helpers only) the corner is the stand-in plate's
   * known well centre. Fit = A1 is the origin, the A1->H12 direction sets the rotation, and its length / sqrt(11^2+7^2)
   * sets the well pitch (scale is fitted, not fixed at 9 mm).
   */
  tapWell(id: string, tapWorldPos?: vec3): void {
    if (!this.started) return;
    const r = this.state.tapCorner(id);
    if (r === "a1") {
      this.a1TapPos = tapWorldPos ? tapWorldPos : null;
      this.plateView.setFitTargetsActive(false, true);
      this.log("A1 tapped");
    } else if (r === "fitted") {
      this.geometry.fitFromCorners(
        this.cornerFor("A1", this.a1TapPos),
        this.cornerFor("H12", tapWorldPos ? tapWorldPos : null)
      );
      this.plateView.setFitTargetsActive(false, false);
      this.plateView.setOutlineVisible(false);
      this.plateView.showFitGrid(this.geometry.allWellWorldPositions());
      this.previewPipette.setSurfaceY(this.geometry.getPlaneY());
      this.placeControls();
      this.fitTimer.reset(Math.max(0.01, this.fitConfirmSeconds));
      this.log("plate fitted");
    }
    this.refresh();
  }

  /** A pinch / click on the plate top during fitting: the first is A1, the second H12, each at its hit point. */
  private onPlateTap(hit: vec3): void {
    if (!this.started || this.state.phase !== "fitting") return;
    this.tapWell(this.state.a1Tapped ? "H12" : "A1", hit);
  }

  /** Corner for the fit: the tap's X/Z when given, on the stand-in plate's top; else the plate's known well centre. */
  private cornerFor(id: string, tap: vec3 | null): vec3 {
    const known = this.plateView.getDefaultWellWorldPosition(id);
    return tap ? new vec3(tap.x, known.y, tap.z) : known;
  }

  /** The dispense rule. TipSource.onRelease routes here. */
  dispenseAt(worldPos: vec3): DispenseResult {
    if (!this.started || this.state.phase !== "running") return "ignored";
    const id = this.geometry.nearestWell(worldPos, this.hitRadiusCm, this.maxTipHeightCm);
    if (id === null) {
      this.log("miss");
      return "miss";
    }
    const res = this.state.submitWell(id);
    const pos = this.geometry.wellWorldPosition(id);
    if (res === "correct") {
      if (pos) this.plateView.addDoneWell(pos);
      if ((this.state.phase as Phase) === "complete") this.enterComplete();
    } else if (res === "wrong") {
      if (pos) this.plateView.flashWrong(pos, this.wrongFlashSeconds);
    }
    this.log("dispense " + id + " -> " + res);
    this.refresh();
    return res === "ignored" ? "ignored" : res;
  }

  /** Moves the pipette so its tip is at worldPos, then releases it (same path as a real release). */
  releaseTipAt(worldPos: vec3): DispenseResult {
    if (!this.started) return "ignored";
    this.lastDispenseResult = "ignored";
    this.previewPipette.moveTipTo(worldPos);
    this.previewPipette.simulateRelease();
    return this.lastDispenseResult;
  }

  /** Same path as the Done button: dispense into the lit well. */
  pressDone(): void {
    if (!this.started || this.state.phase !== "running") return;
    const next = this.state.nextWell();
    if (!next) return;
    const pos = this.geometry.wellWorldPosition(next);
    if (pos) this.dispenseAt(pos);
  }

  /** Test hook (LEAF e1-hit-rule-sweep): make transfer `index` (0-based, fill order) the lit one.
   *  Works once the plate is fitted (running, or complete after the last well -> back to running). */
  jumpToStepForTest(index: number): void {
    if (!this.started || (this.state.phase !== "running" && this.state.phase !== "complete")) return;
    this.state.phase = "running";
    const step = Math.max(0, Math.min(TOTAL_TRANSFERS - 1, Math.floor(index)));
    this.state.stepIndex = step;
    this.state.labelMode = "step";
    this.state.lastWrongWell = null;
    // Reset the plate to "transfers 1..step done" so the done dots, the done set and the label counter agree
    // (dots == counter - 1, as in a real run) whichever well a test jumps to.
    this.state.doneWells.clear();
    this.plateView.clearDoneWells();
    for (let i = 0; i < step; i++) {
      const id = TRANSFERS[i].wellId;
      this.state.doneWells.add(id);
      const pos = this.geometry.wellWorldPosition(id);
      if (pos) this.plateView.addDoneWell(pos);
    }
    this.refresh();
  }

  /** Test hook (LEAF c7): replace the voice source (e.g. one that feeds transcripts). Keeps the listening state. */
  setVoiceSourceForTest(src: VoiceSource): void {
    const wasListening = this.voice.isListening();
    this.voice.stop();
    this.voice = src;
    if (wasListening) this.startVoice();
  }

  /**
   * Undo (button or voice "undo"/"back"): un-counts the last counted well, removes its dot and lights it again; the
   * label says 'Undid A2. Next is A2.' for 1.5 s. At step 0 the label says there is nothing to undo, briefly.
   * Returns the well un-counted, or null.
   */
  undo(): string | null {
    if (!this.started || this.state.phase !== "running") return null;
    const id = this.state.undo();
    if (id) this.plateView.removeLastDoneWell();
    this.refresh();
    this.heardTimer.reset(WellLitMain.HEARD_SECONDS);
    this.log("undo -> " + (id ? id : "nothing"));
    return id;
  }

  newPlate(): void {
    if (!this.started) return;
    this.enterFitting();
  }

  getWellWorldPosition(id: string): vec3 {
    const p = this.geometry.isFitted() ? this.geometry.wellWorldPosition(id) : null;
    return p ? p : this.plateView.getDefaultWellWorldPosition(id);
  }

  getTubeWorldPosition(index: number): vec3 {
    return this.rackView.getTubeWorldPosition(index);
  }

  /** null = use the camera frustum (default). */
  setPlateVisibleOverride(visible: boolean | null): void {
    this.plateVisibleOverride = visible === undefined ? null : visible;
    if (this.started) this.updateVisibility();
  }

  getState(): WellLitSnapshot {
    return {
      phase: this.state.phase,
      stepIndex: this.state.stepIndex,
      nextWell: this.state.nextWell(),
      doneWells: this.state.doneWellList(),
      wrongCount: this.state.wrongCount,
      labelText: this.state.labelText(),
      statusText: this.state.statusText(),
      tubeGlowIndex: this.rackView ? this.rackView.getGlowIndex() : -1,
      pulseCount: this.pulseCount,
      labelPulseCount: this.labelPulseCount,
      arrowVisible: this.arrowVisible,
      plateVisible: this.plateVisible,
      lastWrongWell: this.state.lastWrongWell,
      aimWell: this.aimWell,
      tipHeld: this.tipHeld,
      voiceListening: this.voice.isListening(),
      voiceDoneCount: this.voiceDoneCount,
    };
  }

  // ======================= Phases =======================

  private enterFitting(): void {
    this.state.reset();
    this.geometry.reset();
    this.plateView.clearDoneWells();
    this.plateView.setNextWell(null);
    this.plateView.showFitGrid(null);
    this.plateView.setOutlineVisible(true);
    this.plateView.setFitTargetsActive(true, false);
    this.previewPipette.setSurfaceY(null);
    this.previewPipette.resetPose();
    this.setArrow(false);
    this.stopVoice();
    this.placeControls();
    this.refresh();
  }

  private onFitConfirmElapsed(): void {
    if (this.state.phase !== "fitted") return;
    this.state.beginRunning();
    this.plateView.showFitGrid(null);
    this.refresh();
    this.startVoice();
  }

  private enterComplete(): void {
    this.plateView.setNextWell(null);
    this.setArrow(false);
    this.stopVoice();
    // Plate loaded: the pipette goes back to its resting spot so it does not stand over the end line.
    this.previewPipette.resetPose();
  }

  /** Pushes the current state into views and UI. Idempotent. */
  private refresh(): void {
    const phase = this.state.phase;
    const status = this.state.statusText();
    this.statusLineUI.setText(status);
    this.statusLineUI.setVisible(status.length > 0);

    const label = this.state.labelText();
    const next = this.state.nextWell();
    if (label.length > 0) {
      if (this.stepLabelUI.getText() !== label) this.stepLabelUI.setText(label);
      const anchor = this.labelAnchorFor(next);
      if (anchor) this.stepLabelUI.setAnchorWorld(anchor, this.geometry.getYawRad());
    }
    this.stepLabelUI.setVisible(label.length > 0 && this.plateVisible);

    const running = phase === "running";
    const nextPos = running && next ? this.geometry.wellWorldPosition(next) : null;
    this.plateView.setNextWell(nextPos);
    const t = running ? this.state.currentTransfer() : null;
    this.rackView.setGlow(t ? t.tubeIndex : -1);

    if (phase === "complete") {
      this.controlsUI.hideDone();
      this.controlsUI.showNewPlate();
    } else {
      this.controlsUI.hideNewPlate();
      this.controlsUI.showDone();
      this.controlsUI.setDoneEnabled(running);
    }
    if (!running) this.setArrow(false);
  }

  private labelAnchorFor(well: string | null): vec3 | null {
    if (!well) return null;
    const p = parseWellId(well);
    if (!p) return null;
    const col12 = this.geometry.wellWorldPositionRC(p.row, 12);
    if (!col12) return null;
    return this.gridOffset(col12, LABEL_OFFSET_FROM_COL12);
  }

  /** p + offset given in the fitted grid's frame (x along the columns, y up, z along the rows). */
  private gridOffset(p: vec3, o: { x: number; y: number; z: number }): vec3 {
    const c = this.geometry.getColAxis();
    const r = this.geometry.getRowAxis();
    return p.add(c.uniformScale(o.x)).add(new vec3(0, o.y, 0)).add(r.uniformScale(o.z));
  }

  /**
   * Done / Start a new plate sit in front of the plate's row H, centred on it, and turn with it: from the fitted grid
   * once fitted, else from the stand-in plate's own pose (so a plate placed anywhere never covers them).
   */
  private placeControls(): void {
    const tr = this.controlsUI.getSceneObject().getTransform();
    if (!this.controlsBaseRot) this.controlsBaseRot = tr.getWorldRotation();
    const w = (id: string) => (this.geometry.isFitted() ? this.geometry.wellWorldPosition(id) : null) || this.plateView.getDefaultWellWorldPosition(id);
    const a1 = w("A1");
    const col = w("A2").sub(a1).normalize();
    const row = w("B1").sub(a1).normalize();
    const mid = w("H6").add(w("H7")).uniformScale(0.5);
    tr.setWorldPosition(mid.add(row.uniformScale(CONTROLS_FRONT_OF_ROW_H_CM)).add(new vec3(0, CONTROLS_BELOW_TOP_CM, 0)));
    const yaw = Math.atan2(-col.z, col.x);
    tr.setWorldRotation(quat.angleAxis(yaw, vec3.up()).multiply(this.controlsBaseRot));
  }
  private controlsBaseRot: quat | null = null;

  // ======================= Per-frame visibility =======================

  private onUpdate(): void {
    if (!this.started) return;
    this.updateVisibility();
    this.updateAim();
  }

  /** While the pipette is held, outline the well a release would count for (4.5 mm rule). */
  private updateAim(): void {
    let id: string | null = null;
    if (this.tipHeld && this.state.phase === "running" && this.geometry.isFitted()) {
      id = this.geometry.nearestWell(this.tipSource.getTipWorldPosition(), this.hitRadiusCm, this.maxTipHeightCm);
    }
    this.setAim(id);
  }

  private setAim(id: string | null): void {
    if (id === this.aimWell) return;
    this.aimWell = id;
    const pos = id ? this.geometry.wellWorldPosition(id) : null;
    this.plateView.setAimWell(pos);
  }

  /** Test hook: hold the preview pipette with its tip at worldPos (no release). Same path as a held drag. */
  holdTipAt(worldPos: vec3): void {
    if (!this.started) return;
    this.previewPipette.moveTipTo(worldPos);
    this.tipHeld = true;
    this.updateAim();
  }

  /** Test hook: end a holdTipAt without dispensing. */
  endHoldWithoutRelease(): void {
    this.tipHeld = false;
    this.setAim(null);
  }

  private updateVisibility(): void {
    let visible: boolean;
    if (this.plateVisibleOverride !== null) {
      visible = this.plateVisibleOverride;
    } else {
      visible = WellLitVisibility.isAnyPointInView(this.camera, this.plateView.getPlateCornersWorld(), 0);
    }
    if (visible !== this.plateVisible) {
      this.plateVisible = visible;
      this.plateView.setOverlaysVisible(visible);
      const lookBack = visible && this.state.phase === "running";
      // Look-back: keep the full step label (well, contents, dilution, count)...
      if (lookBack) this.state.markLookBack();
      this.refresh();
      // ...then pulse (after refresh, because setNextWell cancels any running pulse).
      if (lookBack) {
        this.plateView.pulseNext(this.pulseTimes);
        this.pulseCount += this.pulseTimes;
        this.stepLabelUI.pulse();
        this.labelPulseCount++;
        this.log("plate back in view, pulse x" + this.pulseTimes);
      }
    }
    this.updateArrow();
  }

  private updateArrow(): void {
    if (this.state.phase !== "running" || !this.plateVisible) {
      this.setArrow(false);
      return;
    }
    const t = this.state.currentTransfer();
    if (!t) {
      this.setArrow(false);
      return;
    }
    const tubePos = this.rackView.getTubeWorldPosition(t.tubeIndex);
    const tubeInView = WellLitVisibility.isPointInFrustum(this.camera, tubePos, this.tubeViewMarginNdc);
    this.setArrow(!tubeInView);
  }

  private setArrow(visible: boolean): void {
    if (!this.rackView) return;
    if (visible) {
      const next = this.state.nextWell();
      const p = next ? parseWellId(next) : null;
      const col1 = p ? this.geometry.wellWorldPositionRC(p.row, 1) : null;
      if (!col1) {
        visible = false;
      } else {
        const pos = this.gridOffset(col1, ARROW_OFFSET_FROM_COL1);
        this.rackView.setArrow(true, pos);
      }
    }
    if (!visible && (this.arrowVisible || this.rackView.isArrowVisible())) this.rackView.setArrow(false);
    this.arrowVisible = visible;
  }

  // ======================= Voice "done" =======================

  private startVoice(): void {
    this.voice.start((text: string, isFinal: boolean) => this.onVoiceTranscript(text, isFinal));
  }

  private stopVoice(): void {
    this.voice.stop();
  }

  /** A final transcript that is just "done" or "next" runs the Done path (pressDone); anything else is ignored. */
  private onVoiceTranscript(text: string, isFinal: boolean): void {
    if (isFinal && undoCommandWord(text) && this.state.phase === "running") {
      this.undo();
      return;
    }
    const word = isFinal ? doneCommandWord(text) : null;
    if (!word || this.state.phase !== "running") return;
    const step = this.state.stepIndex;
    this.voiceDoneCount++;
    this.log('voice "' + text + '" -> done');
    this.pressDone();
    // Feedback where the eyes already are: for HEARD_SECONDS the label gets a last line 'Heard "done"'.
    // (Not when the plate just completed -- the end line says it all.)
    if (this.state.phase === "running" && this.state.stepIndex === step + 1) {
      this.state.labelMode = "heard";
      this.state.heardWord = word;
      this.refresh();
      this.heardTimer.reset(WellLitMain.HEARD_SECONDS);
    }
  }

  private onHeardElapsed(): void {
    // Back to the step label after a heard / undo / nothing-to-undo message (unless a release or look-back already did).
    const m = this.state.labelMode;
    if (m !== "heard" && m !== "undo" && m !== "nothingToUndo") return;
    this.state.labelMode = "step";
    this.refresh();
  }

  // ======================= Debug =======================

  private log(msg: string): void {
    if (this.debugLog) print("WellLitMain: " + msg);
  }

  private setColliderDebugAll(obj: SceneObject, enable: boolean): void {
    const c = obj.getComponent("Physics.ColliderComponent") as ColliderComponent;
    if (c) c.debugDrawEnabled = enable;
    const b = obj.getComponent("Physics.BodyComponent") as ColliderComponent;
    if (b) b.debugDrawEnabled = enable;
    for (let i = 0; i < obj.getChildrenCount(); i++) {
      this.setColliderDebugAll(obj.getChild(i), enable);
    }
  }
}
