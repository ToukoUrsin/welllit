// WellLitSceneContracts.ts
// Owns: stable SceneObject names, GeneratedMeshes paths, layout constants and colours
// taken from .clad/steps/plan.json (spatial_layout) and the skeleton scene.
// No scene access, no @component. Pure constants + tiny well-id helpers.
// Must NOT: create scene objects, hold state, or import any other WellLit file.

/** Authored SceneObject names (skeleton step). "[PREVIEW STAND-IN]" marks preview-only stand-ins. */
export const SCENE_NAMES = {
  root: "WellLitRoot",
  bench: "Bench [PREVIEW STAND-IN]",
  plate: "Plate [PREVIEW STAND-IN]",
  plateOutline: "PlateOutline",
  fitTargetA1: "FitTargetA1",
  fitTargetH12: "FitTargetH12",
  wellMarkers: "WellMarkers",
  rack: "TubeRack [PREVIEW STAND-IN]",
  tubes: "Tubes",
  rackArrow: "RackArrow",
  pipette: "Pipette [PREVIEW STAND-IN]",
  tipPoint: "TipPoint",
  stepLabelRoot: "StepLabelRoot",
  statusLineRoot: "StatusLineRoot",
  controlsRoot: "ControlsRoot",
  standInTagsRoot: "StandInTagsRoot",
};

/** Deterministic GLB paths (informational; primitives at exact target size). */
export const MESH_PATHS = {
  bench: "Assets/GeneratedMeshes/Bench.glb",
  plate: "Assets/GeneratedMeshes/Plate.glb",
  tubeRack: "Assets/GeneratedMeshes/TubeRack.glb",
  tube: "Assets/GeneratedMeshes/Tube.glb",
  pipette: "Assets/GeneratedMeshes/Pipette.glb",
  wellRing: "Assets/GeneratedMeshes/WellRing.glb",
  wellDot: "Assets/GeneratedMeshes/WellDot.glb",
  rackArrow: "Assets/GeneratedMeshes/RackArrow.glb",
};

// ---- Plate (all cm) ----
export const PLATE_ROWS = 8;
export const PLATE_COLS = 12;
export const ROW_LETTERS = "ABCDEFGH";
export const WELL_PITCH_CM = 0.9;
export const TOTAL_TRANSFERS = 94;
/** Plate footprint (x width, y height, z depth). Plate root origin is grounded (bottom centre). */
export const PLATE_SIZE_CM = { x: 12.8, y: 1.4, z: 8.5 };
/** Plate top, in plate-root local Y. */
export const PLATE_TOP_LOCAL_Y = 1.4;
/** A1 well centre in plate-root local XZ (A1 = back-left). col c (1..12): x = (c-6.5)*0.9; row r (0..7): z = -3.15 + 0.9*r. */
export const A1_LOCAL_X = -4.95;
export const A1_LOCAL_Z = -3.15;
/** World layout reference values (WellLitRoot sits at the origin, so local == world). */
export const BENCH_TOP_Y = -40;
export const PLATE_ROOT_WORLD = { x: 0, y: -40, z: -45 };
export const PLATE_TOP_WORLD_Y = -38.6;

// ---- Tube rack ----
export const RACK_ROOT_WORLD = { x: -13.9, y: -40, z: -45 };
export const RACK_SIZE_CM = { x: 9, y: 2.5, z: 7 };
export const TUBE_PITCH_CM = 1.0;
export const TUBES_PER_ROW = 8;
export const TUBE_COUNT = 43;
export const TUBE_SIZE_CM = { x: 0.8, y: 4, z: 0.8 };

// ---- Pipette ----
export const PIPETTE_SIZE_CM = { x: 3, y: 3, z: 25 };
/** TipPoint in pipette-root local space (pipette lies along Z, tip pointing away, -Z). */
export const TIP_LOCAL = { x: 0, y: 0.4, z: -12.5 };

// ---- Overlay offsets ----
/** Step label anchor relative to the lit row's column-12 well centre. */
// x: 0.3 cm past the plate's right edge (col 12 centre 4.95 + 1.45 = plate edge 6.4, + 0.3).
// y: flat on the bench (bench top -40): the 18 deg tilted 3-line block clears the bench top by ~0.5 cm.
// Fits a 10.3 cm lane (WellLitStepLabelUI.maxWidthCm); the pipette rests upright in a stand behind it.
export const LABEL_OFFSET_FROM_COL12 = { x: 1.75, y: -0.3, z: 0 };
/** Rack arrow (centre) relative to the lit row's column-1 well centre. */
// x: col 1 centre -4.95 - 1.45 = plate left edge -6.4; the 1.5 cm arrow's centre sits 1.0 cm past it, so its
//    tail is about 0.25 cm off the plate edge. y: flat on the bench (plate top -38.6 -> bench top -40, + 0.04).
export const ARROW_OFFSET_FROM_COL1 = { x: -2.45, y: -1.36, z: 0 };
/** Lift for flat overlays (rings/dots) above a well centre on the plate top. */
export const OVERLAY_LIFT_CM = 0.08; // above the stand-in wells (+0.03..0.04) so overlays never z-fight with them

// ---- Colours (RGBA 0..1). Additive display: keep them light. ----
export type RGBA = [number, number, number, number];
export const COLORS: { [key: string]: RGBA } = {
  ring: [0.55, 0.95, 1.0, 1.0],
  dot: [0.85, 0.98, 1.0, 1.0],
  wrong: [1.0, 0.32, 0.3, 1.0],
  outline: [0.85, 0.88, 0.92, 1.0],
  rim: [0.78, 0.84, 0.9, 1.0],
  fitGrid: [0.5, 0.85, 0.95, 1.0],
  fitTarget: [0.55, 0.95, 1.0, 1.0],
  fitTargetHover: [0.9, 1.0, 1.0, 1.0],
  glow: [1.0, 0.72, 0.28, 1.0],
  tubeIdle: [0.78, 0.86, 0.94, 1.0],
  arrow: [0.62, 0.93, 1.0, 1.0], // light cyan, same family as the glowing tube halo
  pipetteBody: [0.93, 0.94, 0.96, 1.0],
  pipetteGrey: [0.72, 0.76, 0.82, 1.0],
  pipetteTip: [0.82, 0.93, 1.0, 1.0],
  tipMarker: [0.55, 0.95, 1.0, 1.0],
  rackHole: [0.62, 0.66, 0.72, 1.0],
};

/** "A1".."H12" from row 0..7 and col 1..12. */
export function wellId(row: number, col: number): string {
  return ROW_LETTERS.charAt(row) + String(col);
}

/** Parses "D7" -> { row: 3, col: 7 }. Returns null for anything outside A1..H12. */
export function parseWellId(id: string): { row: number; col: number } | null {
  if (!id || id.length < 2) return null;
  const row = ROW_LETTERS.indexOf(id.charAt(0).toUpperCase());
  const col = parseInt(id.substring(1), 10);
  if (row < 0 || isNaN(col) || col < 1 || col > PLATE_COLS) return null;
  return { row: row, col: col };
}

/** Default (unfitted) well centre in plate-root local space, on the plate top. */
export function defaultWellLocal(row: number, col: number): { x: number; y: number; z: number } {
  return {
    x: A1_LOCAL_X + (col - 1) * WELL_PITCH_CM,
    y: PLATE_TOP_LOCAL_Y,
    z: A1_LOCAL_Z + row * WELL_PITCH_CM,
  };
}
