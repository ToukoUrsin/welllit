// WellLitStandInDetail.ts
// Owns: PREVIEW STAND-IN geometry only -- what the real bench and the real plate would show by themselves:
//  - the stand-in plate's 96 wells (rim + well floor) and its A-H / 1-12 edge ticks, built into the plate
//    stand-in ("StandInWells" under Plate [PREVIEW STAND-IN]), like a real microplate's moulded wells;
//  - the stand-in lab bench: dark-grey resin top, light front edge and a splashback wall;
//  - a simple pipette stand (base + post) where the stand-in pipette rests upright.
// The Lens itself never draws future wells: its overlays (WellLitPlateView) are only the done dots, the lit
// ring, the aim outline and the red flash. Replace this whole script with nothing on a real bench.
// @inputs: plateStandIn, benchWidthCm, benchDepthCm, splashbackHeightCm, colours.

import { WellLitMeshKit } from "./WellLitMeshKit";
import { PLATE_COLS, PLATE_ROWS, PLATE_TOP_LOCAL_Y, WELL_PITCH_CM, defaultWellLocal } from "./WellLitSceneContracts";

@component
export class WellLitStandInDetail extends BaseScriptComponent {
  @input
  @hint("Plate [PREVIEW STAND-IN] (its wells are built as a child of it)")
  plateStandIn: SceneObject;

  @input benchWidthCm: number = 140;
  @input benchDepthCm: number = 70;
  @input splashbackHeightCm: number = 45;
  @input @widget(new ColorWidget()) wellRimColor: vec4 = new vec4(0.8, 0.82, 0.86, 1.0);
  @input @widget(new ColorWidget()) wellFloorColor: vec4 = new vec4(0.86, 0.88, 0.91, 1.0);
  @input @widget(new ColorWidget()) benchTopColor: vec4 = new vec4(0.26, 0.27, 0.29, 1.0);
  @input @widget(new ColorWidget()) benchEdgeColor: vec4 = new vec4(0.86, 0.88, 0.9, 1.0);
  @input @widget(new ColorWidget()) standColor: vec4 = new vec4(0.8, 0.82, 0.86, 1.0);
  @input
  @hint("World position of the pipette stand base (on the bench top)")
  pipetteStandWorld: vec3 = new vec3(12, -40, -60);
  @input @widget(new ColorWidget()) splashbackColor: vec4 = new vec4(0.88, 0.89, 0.9, 1.0);

  onAwake(): void {
    this.buildPlateWells();
    this.buildBench();
  }

  /** 96 moulded wells on the stand-in plate: a rim ring and a slightly darker floor disc per well. */
  private buildPlateWells(): void {
    const plate = this.plateStandIn;
    if (!plate || isNull(plate)) {
      print("WellLitStandInDetail: plateStandIn not wired; stand-in plate shows no wells");
      return;
    }
    const centres: number[][] = [];
    for (let r = 0; r < PLATE_ROWS; r++) {
      for (let c = 1; c <= PLATE_COLS; c++) {
        const w = defaultWellLocal(r, c);
        centres.push([w.x, w.z]);
      }
    }
    const root = global.scene.createSceneObject("StandInWells");
    root.setParent(plate);
    root.getTransform().setLocalPosition(new vec3(0, PLATE_TOP_LOCAL_Y + 0.03, 0)); // clear of the plate top (no z-fighting)
    WellLitMeshKit.addVisual(root, "WellFloors", WellLitMeshKit.ringsAt(centres, 0, 0.33, 16),
      WellLitMeshKit.tintedMaterial(this.wellFloorColor));
    const rims = WellLitMeshKit.addVisual(root, "WellRims", WellLitMeshKit.ringsAt(centres, 0.33, 0.4, 20),
      WellLitMeshKit.tintedMaterial(this.wellRimColor));
    rims.getSceneObject().getTransform().setLocalPosition(new vec3(0, 0.01, 0));
    // Moulded row/column ticks (A-H down the left, 1-12 across the back), as on a real plate.
    const ticks: number[][] = [];
    const a1 = defaultWellLocal(0, 1);
    for (let r = 0; r < PLATE_ROWS; r++) ticks.push([a1.x - WELL_PITCH_CM, defaultWellLocal(r, 1).z]);
    for (let c = 1; c <= PLATE_COLS; c++) ticks.push([defaultWellLocal(0, c).x, a1.z - WELL_PITCH_CM]);
    WellLitMeshKit.addVisual(root, "EdgeTicks", WellLitMeshKit.ringsAt(ticks, 0, 0.08, 10),
      WellLitMeshKit.tintedMaterial(this.wellRimColor));
  }

  /** Front edge lip and a splashback wall along the back of the stand-in bench (bench top at local y 0). */
  private buildBench(): void {
    const self = this.getSceneObject();
    const w = this.benchWidthCm > 0 ? this.benchWidthCm : 140;
    const d = this.benchDepthCm > 0 ? this.benchDepthCm : 70;
    const h = this.splashbackHeightCm > 0 ? this.splashbackHeightCm : 45;
    // Bench root is the slab's bottom-centre; the slab is 2 cm thick, so the top is local y = 2.
    const top = 2;
    const edge = WellLitMeshKit.addVisual(self, "StandInBenchEdge", WellLitMeshKit.box(w, 3.5, 1.2),
      WellLitMeshKit.tintedMaterial(this.benchEdgeColor));
    edge.getSceneObject().getTransform().setLocalPosition(new vec3(0, top - 1.75 + 0.3, d / 2 + 0.6));
    const back = WellLitMeshKit.addVisual(self, "StandInSplashback", WellLitMeshKit.box(w, h, 1.5),
      WellLitMeshKit.tintedMaterial(this.splashbackColor));
    back.getSceneObject().getTransform().setLocalPosition(new vec3(0, top + h / 2, -d / 2 - 0.75));

    // Dark-grey resin top (lab bench). The slab mesh is the BenchMesh child created from the GLB.
    for (let i = 0; i < self.getChildrenCount(); i++) {
      const child = self.getChild(i);
      if (child.name.indexOf("Mesh") < 0) continue;
      const v = WellLitMeshKit.findVisual(child);
      // Tint the bench's own material (used only by the bench) rather than a runtime clone: the clone did
      // not depth-test like the original and painted the bench over the plate standing on it.
      if (v && v.mainMaterial) WellLitMeshKit.setMaterialColor(v.mainMaterial, this.benchTopColor);
    }

    // Pipette stand: a base the tip rests on and a post behind the pipette.
    const inv = this.getTransform().getInvertedWorldTransform();
    const baseLocal = inv.multiplyPoint(this.pipetteStandWorld);
    const standMat = WellLitMeshKit.tintedMaterial(this.standColor);
    const base = WellLitMeshKit.addVisual(self, "StandInPipetteStandBase", WellLitMeshKit.box(5, 1, 5), standMat);
    base.getSceneObject().getTransform().setLocalPosition(new vec3(baseLocal.x, top + 0.5, baseLocal.z));
    const post = WellLitMeshKit.addVisual(self, "StandInPipetteStandPost", WellLitMeshKit.box(1.2, 18, 1.2), standMat);
    post.getSceneObject().getTransform().setLocalPosition(new vec3(baseLocal.x, top + 9, baseLocal.z - 3));
  }
}
