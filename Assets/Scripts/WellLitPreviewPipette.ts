// WellLitPreviewPipette.ts
// Owns: the preview stand-in micropipette — a MeshBuilder silhouette, a translate-only
// InteractionKit grab (Interactable + InteractableManipulation), a tip-above-surface clamp,
// and the TipSource contract (tip world position + grab/release events).
// Must NOT: know about wells, the plate grid, or the fill order (WellLitMain owns those).

import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { TargetingMode } from "InteractionKit.lspkg/Core/Interactor/Interactor";
import { InteractableManipulation } from "InteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation";
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { TipSource } from "./WellLitTipSource";
import { WellLitMeshKit } from "./WellLitMeshKit";
import { COLORS, TIP_LOCAL, PIPETTE_SIZE_CM } from "./WellLitSceneContracts";

/** Local z of the plunger end of the silhouette axis, and its height. */
const AXIS_END_Z = 12.4;
const AXIS_END_Y = 2.2;
/** Grab handle height above the pipette root (bench top): mid-body. Collider spans y 0..2*GRIP_LOCAL_Y. */
const GRIP_LOCAL_Y = 1.6;
/** Parked (after a release) the pipette stands up about its tip, like a real pipette at a well, so its
 *  body does not lie across the plate toward the user and cover the Done button. */
const PARK_TILT_DEG = 80;
/** Far-field (mouse) grab: tip-end hover height above the plate top (or the bench before fitting), cm. Kept low
 *  (just above the well rims) so at eye height the tip, the pointer cursor and the aim outline line up on one well. */
export const FAR_HOVER_CM = 0.2;

@component
export class WellLitPreviewPipette extends BaseScriptComponent implements TipSource {
  @input
  @allowUndefined
  @hint("Child marking the pipette tip (created at TIP_LOCAL when unwired)")
  tipPoint: SceneObject;

  @input
  @allowUndefined
  @hint("Placeholder box mesh; hidden when the silhouette is built")
  proxyMesh: SceneObject;

  @input
  @hint("Disable proxyMesh once the MeshBuilder silhouette is built")
  hideProxyMesh: boolean = true;

  @input
  @hint("Build the MeshBuilder micropipette silhouette")
  buildSilhouette: boolean = true;

  @input
  @widget(new SliderWidget(0, 3, 0.1))
  @hint("Minimum tip height above the surface (cm)")
  minTipClearanceCm: number = 0.2;

  @input
  @hint("Far-field grabs (preview mouse, hand ray) slide the pipette on the bench plane under the pointer")
  farFieldPlaneDrag: boolean = true;

  @input
  debugLog: boolean = false;

  private releaseEvent = new Event<vec3>();
  readonly onRelease: PublicApi<vec3> = this.releaseEvent.publicApi();
  private grabEvent = new Event<void>();
  readonly onGrab: PublicApi<void> = this.grabEvent.publicApi();

  private interactable: Interactable | null = null;
  private manip: InteractableManipulation | null = null;
  private enabledFlag = true;
  private held = false;
  private surfaceY: number | null = null;
  private initialLocalPos: vec3 = vec3.zero();
  private initialLocalRot: quat = quat.quatIdentity();
  private started = false;
  /** Set by resetPose(); a release that triggered a reset (plate complete) must not park upright after it. */
  private resetDuringRelease = false;
  /** Far-field grab (mouse / hand ray): the pipette slides on a horizontal plane under the pointer ray. */
  private farGrab = false;
  private farPlaneY = 0;
  private restTipY = 0;

  onAwake(): void {
    const so = this.getSceneObject();
    const tr = so.getTransform();
    this.initialLocalPos = tr.getLocalPosition();
    this.initialLocalRot = tr.getLocalRotation();
    this.restTipY = tr.getWorldPosition().y + TIP_LOCAL.y;

    if (!this.tipPoint || isNull(this.tipPoint)) {
      const tp = global.scene.createSceneObject("TipPoint");
      tp.setParent(so);
      tp.getTransform().setLocalPosition(new vec3(TIP_LOCAL.x, TIP_LOCAL.y, TIP_LOCAL.z));
      this.tipPoint = tp;
      this.log("tipPoint unwired; created child TipPoint at TIP_LOCAL");
    }

    if (this.buildSilhouette) {
      const built = this.buildVisual(so);
      if (built && this.hideProxyMesh && this.proxyMesh && !isNull(this.proxyMesh)) {
        this.proxyMesh.enabled = false;
      }
    }

    // Grab handle. The pipette root sits at bench level (y = 0 local = bench top), so an Interactable on
    // the root puts its origin -- the point a hand-tracking pinch (and LEAF's IK hand) aims for -- at the
    // bottom of the body, level with the bench, where IK registered hover but never started a pinch.
    // The handle is a child at mid-body height; it carries the collider (covering the whole pipette),
    // the Interactable and the manipulation, which moves the pipette root 1:1.
    const grip = global.scene.createSceneObject("PipetteGrip");
    grip.setParent(so);
    grip.getTransform().setLocalPosition(new vec3(0, GRIP_LOCAL_Y, 0));
    const collider = grip.createComponent("Physics.ColliderComponent") as ColliderComponent;
    const shape = Shape.createBoxShape();
    shape.size = new vec3(PIPETTE_SIZE_CM.x, GRIP_LOCAL_Y * 2, PIPETTE_SIZE_CM.z);
    collider.shape = shape;

    this.interactable = grip.createComponent(Interactable.getTypeName()) as Interactable;
    // Subscribe BEFORE InteractableManipulation exists so these run first on every trigger: a near-field
    // (Direct) grab switches the manipulation's translation on, a far-field (pointer ray) grab switches it
    // off before the manipulation reacts -- InteractableManipulation's indirect translation runs away with
    // the preview MouseInteractor and throws the pipette out of view.
    this.interactable.onTriggerStart.add((e: any) => this.beginGrab(e));
    this.interactable.onTriggerUpdate.add((e: any) => this.updateFarGrab(e));
    this.interactable.onTriggerEnd.add(() => this.endFarGrab());
    this.interactable.onTriggerCanceled.add(() => this.endFarGrab());
    this.manip = grip.createComponent(InteractableManipulation.getTypeName()) as InteractableManipulation;
    this.manip.setManipulateRoot(tr);
    // 1:1 near-field response: no one-euro position smoothing, so the tip is exactly where the hand put
    // it at release (a smoothed root lags the hand and a release lands short by the remaining lag).
    this.manip.useFilter = false;

    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  private onStart(): void {
    if (this.started) return;
    this.started = true;
    if (!this.manip) {
      print("WellLitPreviewPipette: InteractableManipulation missing; grab disabled");
      return;
    }
    this.manip.setCanRotate(false);
    this.manip.setCanScale(false);
    if (this.interactable) this.interactable.enabled = this.enabledFlag;

    this.manip.onManipulationStart.add(() => {
      if (!this.enabledFlag || this.farGrab) return;
      this.held = true;
      this.log("grab");
      this.grabEvent.invoke();
    });
    this.manip.onManipulationUpdate.add(() => {
      if (!this.enabledFlag) return;
      this.clampTip();
    });
    this.manip.onManipulationEnd.add(() => {
      // A far-field grab owns its own release (endFarGrab); InteractableManipulation goes idle when its
      // translation is switched off at the start of a far-field grab, and that end must not dispense.
      if (!this.enabledFlag || this.farGrab) return;
      this.held = false;
      this.clampTip();
      const tip = this.getTipWorldPosition();
      this.log("release at " + tip.toString());
      this.resetDuringRelease = false;
      this.releaseEvent.invoke(tip);
      if (!this.resetDuringRelease) this.parkUpright();
    });
  }

  private onUpdate(): void {
    if (this.held && this.enabledFlag) this.clampTip();
  }

  /**
   * Trigger start. Near-field (Direct/Poke) grabs: InteractableManipulation moves the pipette 1:1.
   * Far-field grabs (the preview mouse, a hand ray beyond arm's reach): the pipette stands upright at once,
   * tip down, with the tip under the pointer at hover height (FAR_HOVER_CM above the plate, or the bench
   * before fitting); while held the tip follows the pointer ray's intersection with that hover plane.
   */
  private beginGrab(e: any): void {
    const it = e ? e.interactor : null;
    if (!it || !this.enabledFlag) return;
    const near = it.activeTargetingMode === TargetingMode.Direct || it.activeTargetingMode === TargetingMode.Poke;
    if (near || !this.farFieldPlaneDrag) {
      if (this.manip) this.manip.setCanTranslate(true);
      return;
    }
    if (this.manip) this.manip.setCanTranslate(false);
    const start: vec3 | null = it.startPoint;
    const dir: vec3 | null = it.direction;
    if (!start || !dir) return;
    const base = this.surfaceY !== null ? this.surfaceY : this.restTipY;
    this.farPlaneY = base + FAR_HOVER_CM;
    const p = this.rayPlane(start, dir, this.farPlaneY);
    if (!p) return;
    this.farGrab = true;
    this.standUpright();
    this.moveTipTo(p);
    this.clampTip();
    if (!this.held) {
      this.held = true;
      this.grabEvent.invoke();
    }
    print("WellLitPreviewPipette: far-field grab (pointer ray): upright, tip under pointer at y=" + this.farPlaneY.toFixed(2));
  }

  private updateFarGrab(e: any): void {
    if (!this.farGrab) return;
    const it = e ? e.interactor : null;
    if (!it || !it.startPoint || !it.direction) return;
    const p = this.rayPlane(it.startPoint, it.direction, this.farPlaneY);
    if (!p) return;
    this.moveTipTo(p);
    this.clampTip();
  }

  private endFarGrab(): void {
    if (!this.farGrab) return;
    this.farGrab = false;
    // Translation stays off until the next near-field grab switches it on (beginGrab), so the manipulation
    // cannot wake up after the release and move the pipette.
    if (!this.enabledFlag) return;
    this.held = false;
    this.clampTip();
    const tip = this.getTipWorldPosition();
    print("WellLitPreviewPipette: far-field grab end, tip=" + tip.toString());
    this.resetDuringRelease = false;
    this.releaseEvent.invoke(tip);
    if (!this.resetDuringRelease) this.parkUpright();
  }

  /** Intersection of a ray with the horizontal plane y = planeY (null if parallel or behind the origin). */
  private rayPlane(start: vec3, dir: vec3, planeY: number): vec3 | null {
    if (Math.abs(dir.y) < 1e-4) return null;
    const t = (planeY - start.y) / dir.y;
    if (t <= 0) return null;
    return start.add(dir.uniformScale(t));
  }

  // ---------------- public API (TipSource + test hooks) ----------------

  getTipWorldPosition(): vec3 {
    if (this.tipPoint && !isNull(this.tipPoint)) {
      return this.tipPoint.getTransform().getWorldPosition();
    }
    return this.getSceneObject().getTransform().getWorldPosition();
  }

  setEnabled(on: boolean): void {
    this.enabledFlag = on;
    if (!on) this.held = false;
    if (this.interactable && !isNull(this.interactable)) this.interactable.enabled = on;
  }

  setSurfaceY(worldY: number | null): void {
    this.surfaceY = worldY;
  }

  moveTipTo(worldPos: vec3): void {
    const tr = this.getSceneObject().getTransform();
    const delta = worldPos.sub(this.getTipWorldPosition());
    tr.setWorldPosition(tr.getWorldPosition().add(delta));
  }

  simulateRelease(): vec3 {
    const tip = this.getTipWorldPosition();
    if (this.enabledFlag) {
      this.held = false;
      this.resetDuringRelease = false;
      this.releaseEvent.invoke(tip);
      if (!this.resetDuringRelease) this.parkUpright();
    }
    return tip;
  }

  /** Stand the pipette up about its tip (tip stays exactly where it was let go). Idempotent. */
  parkUpright(): void {
    const tip = this.getTipWorldPosition();
    this.standUpright();
    this.moveTipTo(tip);
  }

  /** Upright orientation (tip down, body tilted PARK_TILT_DEG up from the bench); position not kept. */
  private standUpright(): void {
    const tr = this.getSceneObject().getTransform();
    const parent = this.getSceneObject().getParent();
    const parentRot = parent ? parent.getTransform().getWorldRotation() : quat.quatIdentity();
    // Absolute upright pose (tip down, body leaning 10 deg toward the user) -- the same pose as the resting
    // pipette in its stand, so grabbing from rest and parking after a release never re-orient it.
    tr.setWorldRotation(parentRot.multiply(quat.angleAxis(-PARK_TILT_DEG * MathUtils.DegToRad, vec3.right())));
    this.setTagVisible(false);
  }

  /** The pipette's own "preview stand-in" tag is only meaningful at the resting spot on the bench. */
  private setTagVisible(on: boolean): void {
    const so = this.getSceneObject();
    for (let i = 0; i < so.getChildrenCount(); i++) {
      const c = so.getChild(i);
      if (c.name === "PipetteTag") c.enabled = on;
    }
  }

  isHeld(): boolean {
    return this.held;
  }

  resetPose(): void {
    const tr = this.getSceneObject().getTransform();
    tr.setLocalPosition(this.initialLocalPos);
    tr.setLocalRotation(this.initialLocalRot);
    this.held = false;
    this.resetDuringRelease = true;
    this.setTagVisible(true);
  }

  // ---------------- internals ----------------

  private clampTip(): void {
    if (this.surfaceY === null) return;
    const minY = this.surfaceY + this.minTipClearanceCm;
    const tipY = this.getTipWorldPosition().y;
    if (tipY < minY) {
      const tr = this.getSceneObject().getTransform();
      const p = tr.getWorldPosition();
      tr.setWorldPosition(new vec3(p.x, p.y + (minY - tipY), p.z));
    }
  }

  /** Builds the micropipette silhouette along the straight axis tip -> plunger end. */
  private buildVisual(so: SceneObject): boolean {
    const visual = global.scene.createSceneObject("PipetteVisual");
    visual.setParent(so);

    const tipLocal = this.tipPoint && !isNull(this.tipPoint)
      ? this.tipPoint.getTransform().getLocalPosition()
      : new vec3(TIP_LOCAL.x, TIP_LOCAL.y, TIP_LOCAL.z);
    const end = new vec3(tipLocal.x, AXIS_END_Y, AXIS_END_Z);
    const axis = end.sub(tipLocal);
    const axisLen = axis.length;
    const dir = axis.normalize();
    const spanZ = Math.max(0.0001, end.z - tipLocal.z);
    const rot = quat.rotationFromTo(vec3.up(), dir);

    // Point on the axis at a given local z.
    const at = (z: number): vec3 => tipLocal.add(axis.uniformScale((z - tipLocal.z) / spanZ));
    // Axis length between two local z values.
    const len = (z0: number, z1: number): number => ((z1 - z0) / spanZ) * axisLen;

    const matBody = WellLitMeshKit.tintedMaterial(COLORS.pipetteBody);
    const matGrey = WellLitMeshKit.tintedMaterial(COLORS.pipetteGrey);
    const matTip = WellLitMeshKit.tintedMaterial(COLORS.pipetteTip);
    const matMarker = WellLitMeshKit.tintedMaterial(COLORS.tipMarker);
    if (!matBody) return false;

    const place = (name: string, mesh: RenderMesh, mat: Material | null, z0: number): void => {
      const rmv = WellLitMeshKit.addVisual(visual, name, mesh, mat);
      const t = rmv.getSceneObject().getTransform();
      t.setLocalPosition(at(z0));
      t.setLocalRotation(rot);
    };

    // Body (handle) z +2 .. +10
    place("Body", WellLitMeshKit.cylinder(1.1, len(2, 10), 24), matBody, 2);
    // Body shoulder ring (grey collar) at the body base
    place("Collar", WellLitMeshKit.cylinder(0.75, len(1.6, 2), 20), matGrey, 1.6);
    // Plunger stem z +10 .. +12, then grey cap z +12 .. +12.4
    place("Plunger", WellLitMeshKit.cylinder(0.45, len(10, 12), 16), matBody, 10);
    place("PlungerCap", WellLitMeshKit.cylinder(0.6, len(12, AXIS_END_Z), 16), matGrey, 12);
    // Tapered shaft z +2 .. -7 (r 0.6 at the body, 0.3 at the tip end): frustum built from -7 up.
    place("Shaft", WellLitMeshKit.frustum(0.3, 0.6, len(-7, 2), 20), matGrey, -7);
    // Disposable tip from TipPoint (r 0.05) to z -7 (r 0.3).
    place("DisposableTip", WellLitMeshKit.frustum(0.05, 0.3, len(tipLocal.z, -7), 16), matTip, tipLocal.z);

    // Finger hook near z +7, sticking up from the body (world-up, kept inside the 3 cm height).
    const hook = WellLitMeshKit.addVisual(visual, "FingerHook", WellLitMeshKit.box(0.5, 0.6, 0.7), matGrey);
    const hp = at(7);
    hook.getSceneObject().getTransform().setLocalPosition(new vec3(hp.x, Math.min(hp.y + 1.0, PIPETTE_SIZE_CM.y - 0.3), hp.z));

    // Tip marker: tiny cyan disc at the tip point.
    const marker = WellLitMeshKit.addVisual(visual, "TipMarker", WellLitMeshKit.disc(0.15, 16), matMarker);
    marker.getSceneObject().getTransform().setLocalPosition(tipLocal);

    this.log("silhouette built, axis length " + axisLen.toFixed(2) + " cm");
    return true;
  }

  private log(msg: string): void {
    if (this.debugLog) print("WellLitPreviewPipette: " + msg);
  }
}
