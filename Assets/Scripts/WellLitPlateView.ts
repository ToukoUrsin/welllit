// WellLitPlateView.ts
// Owns: the plate stand-in detail (well rims), pre-fit outline, the two corner fit targets
// (visual + collider + Interactable), and all well overlays (next ring, done dots, wrong flash,
// fit grid). Public API is consumed by WellLitMain only.
// Must NOT: hold experience/protocol state or call into sibling scripts.

import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { WellLitMeshKit } from "./WellLitMeshKit";
import {
  COLORS,
  PLATE_COLS,
  PLATE_ROWS,
  PLATE_SIZE_CM,
  PLATE_TOP_LOCAL_Y,
  OVERLAY_LIFT_CM,
  WELL_PITCH_CM,
  defaultWellLocal,
  parseWellId,
} from "./WellLitSceneContracts";

const DOT_POOL = 94;
const PULSE_SECONDS = 0.35;
const BLINK_SECONDS = 0.15;
/** Aim outline sits this far above the lit-ring surface (anti z-fight only; well inside 0.05 cm). */
const AIM_ABOVE_RING_CM = 0.02;

@component
export class WellLitPlateView extends BaseScriptComponent {
  @input outlineRoot: SceneObject;
  @input fitTargetA1: SceneObject;
  @input fitTargetH12: SceneObject;
  @input markersRoot: SceneObject;
  @input @allowUndefined baseMaterial: Material;
  @input @widget(new ColorWidget()) ringColor: vec4 = new vec4(0.0, 0.88, 1.0, 1.0);
  @input @widget(new ColorWidget()) dotColor: vec4 = new vec4(0.45, 0.82, 0.92, 1.0);
  @input @widget(new ColorWidget()) wrongColor: vec4 = new vec4(1.0, 0.32, 0.3, 1.0);
  @input @widget(new ColorWidget()) outlineColor: vec4 = new vec4(0.85, 0.88, 0.92, 1.0);
  @input @widget(new ColorWidget()) rimColor: vec4 = new vec4(0.86, 0.88, 0.9, 1.0);
  @input @widget(new ColorWidget()) haloColor: vec4 = new vec4(0.62, 0.93, 1.0, 1.0);
  @input @widget(new ColorWidget()) aimColor: vec4 = new vec4(1.0, 0.72, 0.15, 1.0);
  // Stand-in plate pose on the bench (the physical plate the user fits to). The default start pose is visibly not
  // square to the bench, so the preview shows the Lens following the fitted grid, not a stored pose.
  @input @hint("Stand-in plate yaw on the bench (degrees)") standInYawDeg: number = 8;
  @input @hint("Stand-in plate X offset (cm, + = right)") standInOffsetXCm: number = 0;
  @input @hint("Stand-in plate Z offset (cm, + = toward the camera)") standInOffsetZCm: number = 2;
  @input debugLog: boolean = false;
  private baseLocalPos: vec3 = null;

  /** A pinch or click on the plate's top surface during fitting, at its world hit point (A1 first, then H12). */
  private plateTappedEvent = new Event<vec3>();
  readonly onPlateTapped: PublicApi<vec3> = this.plateTappedEvent;
  private tapSurface: SceneObject = null;

  private outlineObj: SceneObject = null;
  private nextRing: SceneObject = null;
  private aimRing: SceneObject = null;
  private dots: SceneObject[] = [];
  private doneCount = 0;
  private wrongRing: SceneObject = null;
  private targetRings: { [id: string]: SceneObject } = {};
  private targetMats: { [id: string]: Material } = {};

  private pulseLeft = 0;
  private pulseTime = 0;
  private flashLeft = 0;
  private flashTime = 0;

  onAwake(): void {
    this.baseLocalPos = this.getTransform().getLocalPosition();
    const plateTf = this.getTransform();
    const plateWorld = plateTf.getWorldPosition();

    // Fallbacks for unwired @inputs: children of this object at the authored world positions.
    let warned = false;
    const ensure = (obj: SceneObject, name: string, offset: vec3): SceneObject => {
      if (obj && !isNull(obj)) return obj;
      if (!warned) {
        print("WellLitPlateView: some @inputs unwired; creating fallback children under the plate");
        warned = true;
      }
      const so = global.scene.createSceneObject(name);
      so.setParent(this.sceneObject);
      so.getTransform().setWorldPosition(plateWorld.add(offset));
      return so;
    };
    this.outlineRoot = ensure(this.outlineRoot, "PlateOutline", new vec3(0, 1.45, 0));
    this.fitTargetA1 = ensure(this.fitTargetA1, "FitTargetA1", new vec3(-4.95, 1.6, -3.15));
    this.fitTargetH12 = ensure(this.fitTargetH12, "FitTargetH12", new vec3(4.95, 1.6, 3.15));
    this.markersRoot = ensure(this.markersRoot, "WellMarkers", new vec3(0, 1.45, 0));

    // The plate's own 96 wells belong to the stand-in plate mesh (WellLitStandInDetail), not to the Lens:
    // the Lens never draws future wells -- only done dots, the lit ring, the aim outline and the red flash.

    // 2. Outline.
    const outline = WellLitMeshKit.addVisual(
      this.outlineRoot,
      "OutlineFrame",
      WellLitMeshKit.rectFrame(PLATE_SIZE_CM.x, PLATE_SIZE_CM.z, 0.12),
      WellLitMeshKit.tintedMaterial(this.outlineColor, this.baseMaterial)
    );
    this.outlineObj = outline.getSceneObject();

    // 3. Fit targets.
    this.buildFitTarget(this.fitTargetA1, "A1");
    this.buildFitTarget(this.fitTargetH12, "H12");
    this.fitTargetA1.enabled = true;
    this.fitTargetH12.enabled = false;
    this.buildTapSurface();
    this.tapSurface.enabled = true;
    this.setStandInPose(this.standInYawDeg, this.standInOffsetXCm, this.standInOffsetZCm);

    // 4. Markers.
    // Lit well: bright thick ring + soft halo (~2x well size). Halo = two pale rings just below the
    // ring, fading toward the plate colour; children of the ring so the look-back pulse scales them too.
    this.nextRing = WellLitMeshKit.addVisual(
      this.markersRoot,
      "NextWellRing",
      WellLitMeshKit.ring(0.22, 0.47),
      WellLitMeshKit.tintedMaterial(this.ringColor, this.baseMaterial)
    ).getSceneObject();
    const haloInner = WellLitMeshKit.addVisual(
      this.nextRing,
      "NextWellHaloInner",
      WellLitMeshKit.ring(0.47, 0.68),
      WellLitMeshKit.tintedMaterial(this.haloColor, this.baseMaterial)
    ).getSceneObject();
    haloInner.getTransform().setLocalPosition(new vec3(0, -0.005, 0));
    const h = this.haloColor;
    const outerCol = new vec4(0.5 * h.r + 0.45, 0.5 * h.g + 0.47, 0.5 * h.b + 0.5, 1.0);
    const haloOuter = WellLitMeshKit.addVisual(
      this.nextRing,
      "NextWellHaloOuter",
      WellLitMeshKit.ring(0.68, 0.9),
      WellLitMeshKit.tintedMaterial(outerCol, this.baseMaterial)
    ).getSceneObject();
    haloOuter.getTransform().setLocalPosition(new vec3(0, -0.01, 0));
    this.nextRing.enabled = false;

    // Aim outline: thin ring on the well a release would count for (shown only while held).
    this.aimRing = WellLitMeshKit.addVisual(
      this.markersRoot,
      "AimWellOutline",
      WellLitMeshKit.ring(0.4, 0.47),
      WellLitMeshKit.tintedMaterial(this.aimColor, this.baseMaterial)
    ).getSceneObject();
    this.aimRing.enabled = false;

    const dotMesh = WellLitMeshKit.disc(0.2);
    const dotMat = WellLitMeshKit.tintedMaterial(this.dotColor, this.baseMaterial);
    for (let i = 0; i < DOT_POOL; i++) {
      const d = WellLitMeshKit.addVisual(this.markersRoot, "DoneDot" + i, dotMesh, dotMat).getSceneObject();
      d.enabled = false;
      this.dots.push(d);
    }

    this.wrongRing = WellLitMeshKit.addVisual(
      this.markersRoot,
      "WrongFlash",
      WellLitMeshKit.ring(0.3, 0.45),
      WellLitMeshKit.tintedMaterial(this.wrongColor, this.baseMaterial)
    ).getSceneObject();
    this.wrongRing.enabled = false;

    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
    if (this.debugLog) print("WellLitPlateView: built rims, outline, fit targets, markers");
  }

  private buildFitTarget(target: SceneObject, id: string): void {
    const mat = WellLitMeshKit.tintedMaterial(WellLitMeshKit.toVec4(COLORS.fitTarget), this.baseMaterial);
    const ring = WellLitMeshKit.addVisual(target, "FitTargetRing", WellLitMeshKit.ring(0.55, 0.85), mat).getSceneObject();
    ring.getTransform().setLocalPosition(new vec3(0, -0.17, 0));
    this.targetRings[id] = ring;
    this.targetMats[id] = mat;

    // Hint only: no collider or Interactable. A tap anywhere on the plate top counts, at its hit point.
  }

  /** Thin box collider + Interactable covering the plate top (child of the plate, so it follows the plate's pose). */
  private buildTapSurface(): void {
    const so = global.scene.createSceneObject("PlateTapSurface");
    so.setParent(this.sceneObject);
    // Top face of the box at the plate top (PLATE_TOP_LOCAL_Y), so a ray hits the plate surface itself.
    so.getTransform().setLocalPosition(new vec3(0, PLATE_TOP_LOCAL_Y - 0.1, 0));
    so.getTransform().setLocalRotation(quat.quatIdentity());
    const collider = so.createComponent("Physics.ColliderComponent") as ColliderComponent;
    const shape = Shape.createBoxShape();
    shape.size = new vec3(PLATE_SIZE_CM.x, 0.2, PLATE_SIZE_CM.z);
    collider.shape = shape;
    so.createComponent(Interactable.getTypeName());
    so.enabled = false;
    this.tapSurface = so;
  }

  private onStart(): void {
    const it = this.tapSurface ? (this.tapSurface.getComponent(Interactable.getTypeName()) as Interactable) : null;
    if (!it) {
      print("WellLitPlateView: no Interactable on the plate tap surface");
      return;
    }
    it.onTriggerStart.add((e: any) => this.onSurfaceTap(e));
  }

  /** Passes the hit point of a pinch / click on the plate top; taps that miss the plate never reach here. */
  private onSurfaceTap(e: any): void {
    const it = e ? e.interactor : null;
    let p: vec3 | null = it ? it.targetHitPosition : null;
    if (!p && it && it.targetHitInfo && it.targetHitInfo.hit) p = it.targetHitInfo.hit.position;
    if (!p) {
      print("WellLitPlateView: plate tap without a hit point; ignored");
      return;
    }
    // Inside the plate's footprint (plate-local X/Z), else ignore.
    const local = this.getTransform().getInvertedWorldTransform().multiplyPoint(p);
    if (Math.abs(local.x) > PLATE_SIZE_CM.x / 2 + 0.01 || Math.abs(local.z) > PLATE_SIZE_CM.z / 2 + 0.01) {
      print("WellLitPlateView: tap outside the plate; ignored");
      return;
    }
    if (this.debugLog) print("WellLitPlateView: plate tapped at " + p.toString());
    this.plateTappedEvent.invoke(p);
  }

  /** Test hook (LEAF): true while the plate top takes fit taps. */
  isTapSurfaceActive(): boolean {
    return !!this.tapSurface && !isNull(this.tapSurface) && this.tapSurface.enabled;
  }

  private setTargetHover(id: string, hover: boolean): void {
    const ring = this.targetRings[id];
    const mat = this.targetMats[id];
    if (mat) WellLitMeshKit.setMaterialColor(mat, hover ? COLORS.fitTargetHover : COLORS.fitTarget);
    if (ring && !isNull(ring)) ring.getTransform().setLocalScale(vec3.one().uniformScale(hover ? 1.2 : 1));
  }

  private onUpdate(): void {
    const dt = getDeltaTime();
    if (this.pulseLeft > 0) {
      this.pulseLeft -= dt;
      this.pulseTime += dt;
      let s = 1;
      if (this.pulseLeft > 0) {
        const frac = (this.pulseTime % PULSE_SECONDS) / PULSE_SECONDS;
        s = 1 + 0.6 * Math.sin(Math.PI * frac);
      } else {
        this.pulseLeft = 0;
      }
      this.nextRing.getTransform().setLocalScale(vec3.one().uniformScale(s));
    }
    if (this.flashLeft > 0) {
      this.flashLeft -= dt;
      this.flashTime += dt;
      if (this.flashLeft <= 0) {
        this.flashLeft = 0;
        this.wrongRing.enabled = false;
      } else {
        this.wrongRing.enabled = Math.floor(this.flashTime / BLINK_SECONDS) % 2 === 0;
      }
    }
  }

  private lifted(p: vec3): vec3 {
    return new vec3(p.x, p.y + OVERLAY_LIFT_CM, p.z);
  }

  // ---------------- Public API ----------------

  getDefaultWellWorldPosition(id: string): vec3 {
    const parsed = parseWellId(id);
    const wm = this.getTransform().getWorldTransform();
    if (!parsed) return wm.multiplyPoint(new vec3(0, PLATE_TOP_LOCAL_Y, 0));
    const l = defaultWellLocal(parsed.row, parsed.col);
    return wm.multiplyPoint(new vec3(l.x, l.y, l.z));
  }

  /**
   * Places the stand-in plate on the bench: yaw (deg) about world up and an X/Z offset (cm) from its authored spot.
   * Its own children (mesh, wells, tap surface) follow; the A1/H12 hint rings and the pre-fit outline are re-placed.
   * Lens overlays are not touched here: after a fit they follow the fitted grid.
   */
  setStandInPose(yawDeg: number, offsetXCm: number, offsetZCm: number): void {
    const tr = this.getTransform();
    if (!this.baseLocalPos) this.baseLocalPos = tr.getLocalPosition();
    tr.setLocalPosition(this.baseLocalPos.add(new vec3(offsetXCm, 0, offsetZCm)));
    tr.setLocalRotation(quat.angleAxis(yawDeg * MathUtils.DegToRad, vec3.up()));
    const rot = tr.getWorldRotation();
    const place = (so: SceneObject, id: string) => {
      if (!so || isNull(so)) return;
      so.getTransform().setWorldPosition(this.getDefaultWellWorldPosition(id).add(new vec3(0, 0.2, 0)));
      so.getTransform().setWorldRotation(rot);
    };
    place(this.fitTargetA1, "A1");
    place(this.fitTargetH12, "H12");
    if (this.outlineRoot && !isNull(this.outlineRoot)) {
      this.outlineRoot.getTransform().setWorldPosition(tr.getWorldTransform().multiplyPoint(new vec3(0, PLATE_TOP_LOCAL_Y + 0.05, 0)));
      this.outlineRoot.getTransform().setWorldRotation(rot);
    }
  }

  getPlateCornersWorld(): vec3[] {
    const wm = this.getTransform().getWorldTransform();
    const hx = PLATE_SIZE_CM.x / 2;
    const hz = PLATE_SIZE_CM.z / 2;
    return [
      wm.multiplyPoint(new vec3(-hx, PLATE_TOP_LOCAL_Y, -hz)),
      wm.multiplyPoint(new vec3(hx, PLATE_TOP_LOCAL_Y, -hz)),
      wm.multiplyPoint(new vec3(hx, PLATE_TOP_LOCAL_Y, hz)),
      wm.multiplyPoint(new vec3(-hx, PLATE_TOP_LOCAL_Y, hz)),
    ];
  }

  getPlateTopWorldY(): number {
    return this.getTransform().getWorldTransform().multiplyPoint(new vec3(0, PLATE_TOP_LOCAL_Y, 0)).y;
  }

  setFitTargetsActive(a1: boolean, h12: boolean): void {
    if (this.fitTargetA1 && !isNull(this.fitTargetA1)) this.fitTargetA1.enabled = a1;
    if (this.fitTargetH12 && !isNull(this.fitTargetH12)) this.fitTargetH12.enabled = h12;
    if (!a1) this.setTargetHover("A1", false);
    if (!h12) this.setTargetHover("H12", false);
    // The plate top takes taps only while fitting (A1 or H12 still to tap).
    if (this.tapSurface && !isNull(this.tapSurface)) this.tapSurface.enabled = a1 || h12;
  }

  setOutlineVisible(visible: boolean): void {
    if (this.outlineObj && !isNull(this.outlineObj)) this.outlineObj.enabled = visible;
  }

  /** Kept for API compatibility: the Lens does not draw the 96-well grid (future wells are not drawn). */
  showFitGrid(_positions: vec3[] | null): void {}

  /** Names of the Lens overlay objects currently drawn under the markers root (for tests). */
  getDrawnOverlayNames(): string[] {
    const out: string[] = [];
    const root = this.markersRoot;
    if (!root || isNull(root) || !root.enabled) return out;
    for (let i = 0; i < root.getChildrenCount(); i++) {
      const c = root.getChild(i);
      if (c.enabled) out.push(c.name);
    }
    return out;
  }

  setNextWell(pos: vec3 | null): void {
    this.pulseLeft = 0;
    this.pulseTime = 0;
    this.nextRing.getTransform().setLocalScale(vec3.one());
    if (!pos) {
      this.nextRing.enabled = false;
      return;
    }
    this.nextRing.getTransform().setWorldPosition(this.lifted(pos));
    this.nextRing.enabled = true;
  }

  /** Thin outline on the well a release would count for; null hides it. */
  setAimWell(pos: vec3 | null): void {
    if (!this.aimRing || isNull(this.aimRing)) return;
    if (!pos) {
      this.aimRing.enabled = false;
      return;
    }
    // Same surface as the lit ring (lifted = well centre + OVERLAY_LIFT_CM); +0.02 cm only so it does not z-fight
    // with the lit ring when it outlines the lit well. Drawn higher, it slid toward the row behind on screen at eye height.
    this.aimRing.getTransform().setWorldPosition(this.lifted(pos).add(new vec3(0, AIM_ABOVE_RING_CM, 0)));
    this.aimRing.enabled = true;
  }

  isAimVisible(): boolean {
    return !!this.aimRing && !isNull(this.aimRing) && this.aimRing.enabled;
  }

  addDoneWell(pos: vec3): void {
    if (this.doneCount >= this.dots.length) {
      if (this.debugLog) print("WellLitPlateView: done-dot pool exhausted");
      return;
    }
    const d = this.dots[this.doneCount++];
    d.getTransform().setWorldPosition(this.lifted(pos));
    d.enabled = true;
  }

  /** Removes the most recent done dot (undo). Dots are added in counting order, so the last one is the last well. */
  removeLastDoneWell(): void {
    if (this.doneCount <= 0) return;
    this.doneCount--;
    this.dots[this.doneCount].enabled = false;
  }

  clearDoneWells(): void {
    for (let i = 0; i < this.dots.length; i++) this.dots[i].enabled = false;
    this.doneCount = 0;
  }

  getDoneDotCount(): number {
    return this.doneCount;
  }

  flashWrong(pos: vec3, seconds: number): void {
    // On the well surface, same height as the lit ring and done dots (the ring's 0.3 cm hole clears a 0.2 cm dot).
    this.wrongRing.getTransform().setWorldPosition(this.lifted(pos));
    this.flashLeft = Math.max(0.01, seconds);
    this.flashTime = 0;
    this.wrongRing.enabled = true;
  }

  /** True while the wrong-well flash is running (the ring itself blinks on/off inside that window). */
  isWrongFlashing(): boolean {
    return this.flashLeft > 0;
  }

  pulseNext(times: number): void {
    if (times <= 0) return;
    this.pulseTime = 0;
    this.pulseLeft = times * PULSE_SECONDS;
  }

  setOverlaysVisible(visible: boolean): void {
    if (this.markersRoot && !isNull(this.markersRoot)) this.markersRoot.enabled = visible;
  }
}
