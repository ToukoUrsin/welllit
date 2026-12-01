// WellLitMeshKit.ts
// Owns: small runtime MeshBuilder primitives (disc, ring, multi-ring, rect frame, box,
// cylinder, frustum, flat arrow) plus material tint helpers for the WellLit stand-ins
// and overlays. All meshes are in cm, built around the local origin.
// @inputs: none (static helper, not a component).
// Must NOT: hold experience state or touch scene objects other than the ones it is handed.

import { RGBA } from "./WellLitSceneContracts";

// Fixed internal base material (light unlit, created by the skeleton step). Cloned per tint.
const BASE_MATERIAL = requireAsset("../WellLitPlateMat.mat") as Material;

class Geo {
  verts: number[] = [];
  indices: number[] = [];
  count = 0;

  /** Adds a vertex (position, normal, uv) and returns its index. */
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = 0, w = 0): number {
    this.verts.push(x, y, z, nx, ny, nz, u, w);
    return this.count++;
  }

  tri(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }

  build(): RenderMesh {
    const mb = new MeshBuilder([
      { name: "position", components: 3 },
      { name: "normal", components: 3, normalized: true },
      { name: "texture0", components: 2 },
    ]);
    mb.topology = MeshTopology.Triangles;
    mb.indexType = MeshIndexType.UInt16;
    mb.appendVerticesInterleaved(this.verts);
    mb.appendIndices(this.indices);
    mb.updateMesh();
    return mb.getMesh();
  }
}

/** Flat annulus in the XZ plane at height y, facing +Y (CCW seen from above). */
function addRing(g: Geo, cx: number, cz: number, y: number, inner: number, outer: number, seg: number): void {
  const base = g.count;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    g.v(cx + c * outer, y, cz + s * outer, 0, 1, 0);
    g.v(cx + c * inner, y, cz + s * inner, 0, 1, 0);
  }
  for (let i = 0; i < seg; i++) {
    const o0 = base + i * 2;
    const i0 = o0 + 1;
    const o1 = o0 + 2;
    const i1 = o0 + 3;
    // +Y facing winding (seen from above, angle increases toward +Z which is clockwise from above)
    g.tri(o0, i0, o1);
    g.tri(i0, i1, o1);
  }
}

function addDisc(g: Geo, cx: number, cz: number, y: number, r: number, seg: number, ny = 1): void {
  const center = g.v(cx, y, cz, 0, ny, 0);
  const first = g.count;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    g.v(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, 0, ny, 0);
  }
  for (let i = 0; i < seg; i++) {
    if (ny > 0) g.tri(center, first + i + 1, first + i);
    else g.tri(center, first + i, first + i + 1);
  }
}

/** Side wall of a frustum along +Y from (y0, r0) to (y1, r1). */
function addSide(g: Geo, y0: number, r0: number, y1: number, r1: number, seg: number): void {
  const base = g.count;
  const slope = (r0 - r1) / Math.max(0.0001, y1 - y0);
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const len = Math.sqrt(1 + slope * slope);
    g.v(c * r0, y0, s * r0, c / len, slope / len, s / len);
    g.v(c * r1, y1, s * r1, c / len, slope / len, s / len);
  }
  for (let i = 0; i < seg; i++) {
    const b0 = base + i * 2;
    const t0 = b0 + 1;
    const b1 = b0 + 2;
    const t1 = b0 + 3;
    g.tri(b0, t0, b1);
    g.tri(t0, t1, b1);
  }
}

export class WellLitMeshKit {
  /** Filled disc, XZ plane at y=0, facing +Y. */
  static disc(radius: number, segments = 32): RenderMesh {
    const g = new Geo();
    addDisc(g, 0, 0, 0, radius, segments);
    return g.build();
  }

  /** Annulus, XZ plane at y=0, facing +Y. */
  static ring(innerRadius: number, outerRadius: number, segments = 40): RenderMesh {
    const g = new Geo();
    addRing(g, 0, 0, 0, innerRadius, outerRadius, segments);
    return g.build();
  }

  /** Many annuli merged into one mesh. centers = [[x, z], ...] in local space, all at y=0. */
  static ringsAt(centers: number[][], innerRadius: number, outerRadius: number, segments = 20): RenderMesh {
    const g = new Geo();
    for (let i = 0; i < centers.length; i++) {
      addRing(g, centers[i][0], centers[i][1], 0, innerRadius, outerRadius, segments);
    }
    return g.build();
  }

  /** Rectangular outline (width along X, depth along Z) centred at origin, y=0, line width lineW. */
  static rectFrame(width: number, depth: number, lineW: number): RenderMesh {
    const g = new Geo();
    const hx = width / 2;
    const hz = depth / 2;
    const strips = [
      [-hx, -hz, hx, -hz + lineW],
      [-hx, hz - lineW, hx, hz],
      [-hx, -hz, -hx + lineW, hz],
      [hx - lineW, -hz, hx, hz],
    ];
    for (const s of strips) {
      const a = g.v(s[0], 0, s[1], 0, 1, 0);
      const b = g.v(s[0], 0, s[3], 0, 1, 0);
      const c = g.v(s[2], 0, s[3], 0, 1, 0);
      const d = g.v(s[2], 0, s[1], 0, 1, 0);
      g.quad(a, b, c, d);
    }
    return g.build();
  }

  /** Axis-aligned box centred at the origin. */
  static box(w: number, h: number, d: number): RenderMesh {
    const g = new Geo();
    const x = w / 2;
    const y = h / 2;
    const z = d / 2;
    const faces: number[][] = [
      // normal, then 4 corners CCW seen from outside
      [0, 0, 1, -x, -y, z, x, -y, z, x, y, z, -x, y, z],
      [0, 0, -1, x, -y, -z, -x, -y, -z, -x, y, -z, x, y, -z],
      [1, 0, 0, x, -y, z, x, -y, -z, x, y, -z, x, y, z],
      [-1, 0, 0, -x, -y, -z, -x, -y, z, -x, y, z, -x, y, -z],
      [0, 1, 0, -x, y, z, x, y, z, x, y, -z, -x, y, -z],
      [0, -1, 0, -x, -y, -z, x, -y, -z, x, -y, z, -x, -y, z],
    ];
    for (const f of faces) {
      const i0 = g.v(f[3], f[4], f[5], f[0], f[1], f[2]);
      const i1 = g.v(f[6], f[7], f[8], f[0], f[1], f[2]);
      const i2 = g.v(f[9], f[10], f[11], f[0], f[1], f[2]);
      const i3 = g.v(f[12], f[13], f[14], f[0], f[1], f[2]);
      g.quad(i0, i1, i2, i3);
    }
    return g.build();
  }

  /** Capped cylinder along +Y, base at y=0, top at y=height. */
  static cylinder(radius: number, height: number, segments = 24): RenderMesh {
    return WellLitMeshKit.frustum(radius, radius, height, segments);
  }

  /** Capped frustum/cone along +Y: radius r0 at y=0, r1 at y=height (r1 may be ~0 for a cone). */
  static frustum(r0: number, r1: number, height: number, segments = 24): RenderMesh {
    const g = new Geo();
    addSide(g, 0, r0, height, r1, segments);
    if (r0 > 0.0001) addDisc(g, 0, 0, 0, r0, segments, -1);
    if (r1 > 0.0001) addDisc(g, 0, 0, height, r1, segments, 1);
    return g.build();
  }

  /** Flat arrow in the XZ plane at y=0, facing +Y, pointing toward -X, centred on the origin. */
  static arrowFlat(length: number, width: number): RenderMesh {
    const g = new Geo();
    const hl = length / 2;
    const headLen = length * 0.45;
    const shaftW = width * 0.35;
    const tip = g.v(-hl, 0, 0, 0, 1, 0);
    const hb1 = g.v(-hl + headLen, 0, -width / 2, 0, 1, 0);
    const hb2 = g.v(-hl + headLen, 0, width / 2, 0, 1, 0);
    g.tri(tip, hb2, hb1);
    g.tri(tip, hb1, hb2);
    const a = g.v(-hl + headLen, 0, -shaftW / 2, 0, 1, 0);
    const b = g.v(-hl + headLen, 0, shaftW / 2, 0, 1, 0);
    const c = g.v(hl, 0, shaftW / 2, 0, 1, 0);
    const d = g.v(hl, 0, -shaftW / 2, 0, 1, 0);
    g.quad(a, b, c, d);
    g.quad(a, d, c, b);
    return g.build();
  }

  /** Returns a tinted clone of `base` (or the internal light unlit material), two-sided. */
  static tintedMaterial(rgba: RGBA | vec4, base?: Material | null): Material | null {
    const src = base && !isNull(base) ? base : BASE_MATERIAL;
    if (!src || isNull(src)) {
      print("WellLitMeshKit: no base material available (WellLitPlateMat.mat missing?)");
      return null;
    }
    const m = src.clone();
    try {
      m.mainPass.twoSided = true;
    } catch (e) {
      // some shaders do not expose twoSided; ignore
    }
    WellLitMeshKit.setMaterialColor(m, rgba);
    return m;
  }

  /** Sets baseColor on a material's main pass. */
  static setMaterialColor(m: Material, rgba: RGBA | vec4): void {
    if (!m || isNull(m)) return;
    const c = rgba instanceof vec4 ? rgba : new vec4(rgba[0], rgba[1], rgba[2], rgba[3]);
    (m.mainPass as any).baseColor = c;
  }

  /** Creates a child SceneObject named `name` under `parent` with a RenderMeshVisual. */
  static addVisual(parent: SceneObject, name: string, mesh: RenderMesh, material: Material | null): RenderMeshVisual {
    const so = global.scene.createSceneObject(name);
    so.setParent(parent);
    const rmv = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    rmv.mesh = mesh;
    if (material) rmv.mainMaterial = material;
    return rmv;
  }

  /** Finds the first RenderMeshVisual on obj or any descendant. */
  static findVisual(obj: SceneObject): RenderMeshVisual | null {
    const v = obj.getComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    if (v) return v;
    for (let i = 0; i < obj.getChildrenCount(); i++) {
      const r = WellLitMeshKit.findVisual(obj.getChild(i));
      if (r) return r;
    }
    return null;
  }

  /** Converts an RGBA tuple to vec4. */
  static toVec4(rgba: RGBA): vec4 {
    return new vec4(rgba[0], rgba[1], rgba[2], rgba[3]);
  }
}
