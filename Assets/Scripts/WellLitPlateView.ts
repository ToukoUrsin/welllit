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
  @input showRims: boolean = true;
  @input debugLog: boolean = false;

  private cornerTappedEvent = new Event<string>();
  readonly onCornerTapped: PublicApi<string> = this.cornerTappedEvent;

  private outlineObj: SceneObject = null;
  private nextRing: SceneObject = null;
  private aimRing: SceneObject = null;
  private dots: SceneObject[] = [];
  private doneCount = 0;
  private wrongRing: SceneObject = null;
  private gridObj: SceneObject = null;
  private gridVisual: RenderMeshVisual = null;
  private targetRings: { [id: string]: SceneObject } = {};
  private targetMats: { [id: string]: Material } = {};

  private pulseLeft = 0;
  private pulseTime = 0;
  private flashLeft = 0;
  private flashTime = 0;

  onAwake(): void {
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

    // 1. Well rims (physical plate detail, merged mesh, child of this object).
    if (this.showRims) {
      const centers: number[][] = [];
      for (let r = 0; r < PLATE_ROWS; r++) {
        for (let c = 1; c <= PLATE_COLS; c++) {
          const w = defaultWellLocal(r, c);
          centers.push([w.x, w.z]);
        }
      }
      const rimMat = WellLitMeshKit.tintedMaterial(this.rimColor, this.baseMaterial);
      const rims = WellLitMeshKit.addVisual(this.sceneObject, "WellRims", WellLitMeshKit.ringsAt(centers, 0.37, 0.4), rimMat);
      rims.getSceneObject().getTransform().setLocalPosition(new vec3(0, PLATE_TOP_LOCAL_Y + 0.01, 0));

      // Edge tick hints: 8 dots left of column 1, 12 above row A.
      const ticks: number[][] = [];
      const a1 = defaultWellLocal(0, 1);
      for (let r = 0; r < PLATE_ROWS; r++) ticks.push([a1.x - WELL_PITCH_CM, defaultWellLocal(r, 1).z]);
      for (let c = 1; c <= PLATE_COLS; c++) ticks.push([defaultWellLocal(0, c).x, a1.z - WELL_PITCH_CM]);
      const tickVis = WellLitMeshKit.addVisual(this.sceneObject, "EdgeTicks", WellLitMeshKit.ringsAt(ticks, 0, 0.08, 10), rimMat);
      tickVis.getSceneObject().getTransform().setLocalPosition(new vec3(0, PLATE_TOP_LOCAL_Y + 0.01, 0));
    }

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

    this.gridVisual = WellLitMeshKit.addVisual(
      this.markersRoot,
      "FitGrid",
      WellLitMeshKit.ringsAt([[0, 0]], 0.3, 0.38),
      WellLitMeshKit.tintedMaterial(WellLitMeshKit.toVec4(COLORS.fitGrid), this.baseMaterial)
    );
    this.gridObj = this.gridVisual.getSceneObject();
    this.gridObj.enabled = false;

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

    const collider = target.createComponent("Physics.ColliderComponent") as ColliderComponent;
    const shape = Shape.createBoxShape();
    shape.size = new vec3(1.8, 0.6, 1.8);
    collider.shape = shape;
    target.createComponent(Interactable.getTypeName());
  }

  private onStart(): void {
    this.wireTarget(this.fitTargetA1, "A1");
    this.wireTarget(this.fitTargetH12, "H12");
  }

  private wireTarget(target: SceneObject, id: string): void {
    const it = target.getComponent(Interactable.getTypeName()) as Interactable;
    if (!it) {
      print("WellLitPlateView: no Interactable on fit target " + id);
      return;
    }
    it.onHoverEnter.add(() => this.setTargetHover(id, true));
    it.onHoverExit.add(() => this.setTargetHover(id, false));
    it.onTriggerEnd.add(() => {
      if (this.debugLog) print("WellLitPlateView: corner tapped " + id);
      this.cornerTappedEvent.invoke(id);
    });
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
  }

  setOutlineVisible(visible: boolean): void {
    if (this.outlineObj && !isNull(this.outlineObj)) this.outlineObj.enabled = visible;
  }

  showFitGrid(positions: vec3[] | null): void {
    if (!positions || positions.length === 0) {
      this.gridObj.enabled = false;
      return;
    }
    const inv = this.markersRoot.getTransform().getInvertedWorldTransform();
    const centers: number[][] = [];
    let ySum = 0;
    for (let i = 0; i < positions.length; i++) {
      const l = inv.multiplyPoint(positions[i]);
      centers.push([l.x, l.z]);
      ySum += l.y;
    }
    this.gridVisual.mesh = WellLitMeshKit.ringsAt(centers, 0.3, 0.38);
    this.gridObj.getTransform().setLocalPosition(new vec3(0, ySum / positions.length + OVERLAY_LIFT_CM, 0));
    this.gridObj.enabled = true;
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
    this.aimRing.getTransform().setWorldPosition(new vec3(pos.x, pos.y + OVERLAY_LIFT_CM * 3, pos.z));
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

  clearDoneWells(): void {
    for (let i = 0; i < this.dots.length; i++) this.dots[i].enabled = false;
    this.doneCount = 0;
  }

  getDoneDotCount(): number {
    return this.doneCount;
  }

  flashWrong(pos: vec3, seconds: number): void {
    // Slightly higher than other overlays so it reads on top of a done dot.
    this.wrongRing.getTransform().setWorldPosition(new vec3(pos.x, pos.y + OVERLAY_LIFT_CM * 2, pos.z));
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
