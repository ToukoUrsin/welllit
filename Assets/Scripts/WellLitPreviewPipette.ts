// WellLitPreviewPipette.ts
// Owns: the preview stand-in micropipette — a MeshBuilder silhouette, a translate-only
// InteractionKit grab (Interactable + InteractableManipulation), a tip-above-surface clamp,
// and the TipSource contract (tip world position + grab/release events).
// Must NOT: know about wells, the plate grid, or the fill order (WellLitMain owns those).

import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { InteractableManipulation } from "InteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation";
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { TipSource } from "./WellLitTipSource";
import { WellLitMeshKit } from "./WellLitMeshKit";
import { COLORS, TIP_LOCAL, PIPETTE_SIZE_CM } from "./WellLitSceneContracts";

/** Local z of the plunger end of the silhouette axis, and its height. */
const AXIS_END_Z = 12.4;
const AXIS_END_Y = 2.2;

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
  minTipClearanceCm: number = 0.5;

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

  onAwake(): void {
    const so = this.getSceneObject();
    const tr = so.getTransform();
    this.initialLocalPos = tr.getLocalPosition();
    this.initialLocalRot = tr.getLocalRotation();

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

    // Collider on this object (ColliderComponent has no offset; tall Y covers the raised body).
    const collider = so.createComponent("Physics.ColliderComponent") as ColliderComponent;
    const shape = Shape.createBoxShape();
    shape.size = new vec3(PIPETTE_SIZE_CM.x, PIPETTE_SIZE_CM.y * 2, PIPETTE_SIZE_CM.z);
    collider.shape = shape;

    this.interactable = so.createComponent(Interactable.getTypeName()) as Interactable;
    this.manip = so.createComponent(InteractableManipulation.getTypeName()) as InteractableManipulation;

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
      if (!this.enabledFlag) return;
      this.held = true;
      this.log("grab");
      this.grabEvent.invoke();
    });
    this.manip.onManipulationUpdate.add(() => {
      if (!this.enabledFlag) return;
      this.clampTip();
    });
    this.manip.onManipulationEnd.add(() => {
      if (!this.enabledFlag) return;
      this.held = false;
      this.clampTip();
      const tip = this.getTipWorldPosition();
      this.log("release at " + tip.toString());
      this.releaseEvent.invoke(tip);
    });
  }

  private onUpdate(): void {
    if (this.held && this.enabledFlag) this.clampTip();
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
      this.releaseEvent.invoke(tip);
    }
    return tip;
  }

  isHeld(): boolean {
    return this.held;
  }

  resetPose(): void {
    const tr = this.getSceneObject().getTransform();
    tr.setLocalPosition(this.initialLocalPos);
    tr.setLocalRotation(this.initialLocalRot);
    this.held = false;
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
