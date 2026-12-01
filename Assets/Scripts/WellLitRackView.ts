// WellLitRackView.ts
// Owns: the 43 MeshBuilder tubes in the tube rack, the rack hole rims, the single-tube
// glow state, and the rack arrow (built, placed, yawed, shown/hidden).
// @inputs: tubesRoot, rackArrow, arrowProxyMesh?, baseMaterial?, glowColor, idleTubeColor,
//          arrowColor, showHoles, debugLog.
// Must NOT: own workflow state (WellLitMain decides which tube glows and where the arrow goes).

import { WellLitMeshKit } from "./WellLitMeshKit";
import { COLORS, TUBE_COUNT, TUBES_PER_ROW, TUBE_PITCH_CM, RACK_SIZE_CM } from "./WellLitSceneContracts";

const TUBE_RADIUS = 0.4;
const TUBE_BODY_H = 3.5;
const CAP_RADIUS = 0.45;
const CAP_H = 0.5;
const TUBE_TOP_Y = TUBE_BODY_H + CAP_H; // 4.0 above tube base
const GLOW_SCALE = 1.08;
const HOLE_INNER = 0.42;
const HOLE_OUTER = 0.5;
const HOLE_Y = 2.51;
const ARROW_LIFT = 0.02;
const FALLBACK_TUBES_LOCAL = new vec3(0, 0.5, 0);
const FALLBACK_ARROW_WORLD = new vec3(-7.9, -38.55, -48.15);

@component
export class WellLitRackView extends BaseScriptComponent {
  @input tubesRoot: SceneObject;
  @input rackArrow: SceneObject;
  @input @allowUndefined arrowProxyMesh: SceneObject;
  @input @allowUndefined baseMaterial: Material;
  @input @widget(new ColorWidget()) glowColor: vec4 = new vec4(1.0, 0.72, 0.28, 1.0);
  @input @widget(new ColorWidget()) idleTubeColor: vec4 = new vec4(0.78, 0.86, 0.94, 1.0);
  @input @widget(new ColorWidget()) arrowColor: vec4 = new vec4(1.0, 0.78, 0.35, 1.0);
  @input showHoles: boolean = true;
  @input debugLog: boolean = false;

  private tubesObj: SceneObject = null;
  private arrowObj: SceneObject = null;
  private tubes: SceneObject[] = [];
  private tubeMats: (Material | null)[] = [];
  private glowIndex = -1;
  private arrowVisible = false;

  onAwake(): void {
    const self = this.getSceneObject();
    const base = this.baseMaterial && !isNull(this.baseMaterial) ? this.baseMaterial : null;

    // Tubes container (wired or fallback).
    if (this.tubesRoot && !isNull(this.tubesRoot)) {
      this.tubesObj = this.tubesRoot;
    } else {
      print("WellLitRackView: tubesRoot not wired; creating a fallback 'Tubes' container.");
      const t = global.scene.createSceneObject("Tubes");
      t.setParent(self);
      t.getTransform().setLocalPosition(FALLBACK_TUBES_LOCAL);
      this.tubesObj = t;
    }

    // Arrow root (wired or fallback).
    if (this.rackArrow && !isNull(this.rackArrow)) {
      this.arrowObj = this.rackArrow;
    } else {
      print("WellLitRackView: rackArrow not wired; creating a fallback 'RackArrow'.");
      const a = global.scene.createSceneObject("RackArrow");
      a.setParent(self);
      a.getTransform().setWorldPosition(FALLBACK_ARROW_WORLD);
      this.arrowObj = a;
    }

    this.buildTubes(base);
    if (this.showHoles) this.buildHoles(self, base);
    this.buildArrow(base);

    if (this.debugLog) print("WellLitRackView: built " + this.tubes.length + " tubes");
  }

  // ---------- public API ----------

  setGlow(tubeIndex: number): void {
    const next = this.validIndex(tubeIndex) ? tubeIndex : -1;
    if (next === this.glowIndex) return;
    if (this.glowIndex >= 0) this.applyTubeState(this.glowIndex, false);
    this.glowIndex = next;
    if (next >= 0) this.applyTubeState(next, true);
    if (this.debugLog) print("WellLitRackView: glow -> " + next);
  }

  getGlowIndex(): number {
    return this.glowIndex;
  }

  getTubeWorldPosition(index: number): vec3 {
    if (this.validIndex(index)) {
      const tube = this.tubes[index];
      if (tube && !isNull(tube)) {
        return tube.getTransform().getWorldTransform().multiplyPoint(new vec3(0, TUBE_TOP_Y, 0));
      }
    }
    return this.getTransform().getWorldTransform().multiplyPoint(new vec3(0, RACK_SIZE_CM.y, 0));
  }

  setArrow(visible: boolean, worldPos?: vec3): void {
    const arrow = this.arrowObj;
    if (!arrow || isNull(arrow)) return;
    const tr = arrow.getTransform();
    if (worldPos) tr.setWorldPosition(worldPos);
    const from = tr.getWorldPosition();
    const centre = this.getTransform().getWorldPosition();
    const dx = centre.x - from.x;
    const dz = centre.z - from.z;
    if (Math.abs(dx) + Math.abs(dz) > 0.0001) {
      // Local -X rotated about +Y by theta = (-cos, 0, sin); match normalised (dx, dz).
      const theta = Math.atan2(dz, -dx);
      tr.setWorldRotation(quat.angleAxis(theta, vec3.up()));
    }
    arrow.enabled = visible;
    this.arrowVisible = visible;
    if (this.debugLog) print("WellLitRackView: arrow " + (visible ? "on" : "off"));
  }

  isArrowVisible(): boolean {
    return this.arrowVisible;
  }

  // ---------- builders ----------

  private buildTubes(base: Material | null): void {
    const bodyMesh = WellLitMeshKit.cylinder(TUBE_RADIUS, TUBE_BODY_H);
    const capMesh = WellLitMeshKit.cylinder(CAP_RADIUS, CAP_H);
    for (let idx = 0; idx < TUBE_COUNT; idx++) {
      const r = Math.floor(idx / TUBES_PER_ROW);
      const i = idx % TUBES_PER_ROW;
      const tube = global.scene.createSceneObject("Tube_" + idx);
      tube.setParent(this.tubesObj);
      tube.getTransform().setLocalPosition(this.tubeLocal(r, i));
      const mat = WellLitMeshKit.tintedMaterial(this.idleTubeColor, base);
      WellLitMeshKit.addVisual(tube, "TubeBody", bodyMesh, mat);
      const cap = WellLitMeshKit.addVisual(tube, "TubeCap", capMesh, mat);
      cap.getSceneObject().getTransform().setLocalPosition(new vec3(0, TUBE_BODY_H, 0));
      this.tubes.push(tube);
      this.tubeMats.push(mat);
    }
  }

  private buildHoles(self: SceneObject, base: Material | null): void {
    const centres: number[][] = [];
    for (let idx = 0; idx < TUBE_COUNT; idx++) {
      const r = Math.floor(idx / TUBES_PER_ROW);
      const i = idx % TUBES_PER_ROW;
      const p = this.tubeLocal(r, i);
      centres.push([p.x, p.z]);
    }
    const mesh = WellLitMeshKit.ringsAt(centres, HOLE_INNER, HOLE_OUTER);
    const mat = WellLitMeshKit.tintedMaterial(WellLitMeshKit.toVec4(COLORS.rackHole), base);
    const v = WellLitMeshKit.addVisual(self, "RackHoles", mesh, mat);
    v.getSceneObject().getTransform().setLocalPosition(new vec3(0, HOLE_Y, 0));
  }

  private buildArrow(base: Material | null): void {
    const arrow = this.arrowObj;
    const mat = WellLitMeshKit.tintedMaterial(this.arrowColor, base);
    const v = WellLitMeshKit.addVisual(arrow, "RackArrowShape", WellLitMeshKit.arrowFlat(1.5, 1.0), mat);
    v.getSceneObject().getTransform().setLocalPosition(new vec3(0, ARROW_LIFT, 0));
    const proxy = this.arrowProxyMesh;
    if (proxy && !isNull(proxy)) proxy.enabled = false;
    arrow.enabled = false;
    this.arrowVisible = false;
  }

  // ---------- helpers ----------

  /** Tube base position in tubes-container local space (same XZ as the rack-local holes). */
  private tubeLocal(r: number, i: number): vec3 {
    return new vec3((i - 3.5) * TUBE_PITCH_CM, 0, -2.5 + TUBE_PITCH_CM * r);
  }

  private validIndex(index: number): boolean {
    return typeof index === "number" && index >= 0 && index < this.tubes.length && Math.floor(index) === index;
  }

  private applyTubeState(index: number, glowing: boolean): void {
    const tube = this.tubes[index];
    if (!tube || isNull(tube)) return;
    const mat = this.tubeMats[index];
    if (mat) WellLitMeshKit.setMaterialColor(mat, glowing ? this.glowColor : this.idleTubeColor);
    const s = glowing ? GLOW_SCALE : 1.0;
    tube.getTransform().setLocalScale(new vec3(s, s, s));
  }
}
