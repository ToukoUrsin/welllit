// WellLitPlateGeometry
// Owns: pure world-space math for the 96-well plate grid (fit from A1/H12 corners,
//       well centre lookup, nearest-well hit test).
// Inputs: none (plain class, not a @component).
// Must not: touch the scene, create objects, or depend on any ScriptComponent.

import { PLATE_ROWS, PLATE_COLS, WELL_PITCH_CM, parseWellId, wellId } from "./WellLitSceneContracts";

const LOCAL_DIAG_COLS = 11;
const LOCAL_DIAG_ROWS = 7;

export class WellLitPlateGeometry {
  private fitted: boolean = false;
  private origin: vec3 = new vec3(0, 0, 0);
  private colAxis: vec3 = new vec3(1, 0, 0);
  private rowAxis: vec3 = new vec3(0, 0, 1);
  private pitch: number = WELL_PITCH_CM;
  private planeY: number = 0;
  private yaw: number = 0;

  constructor() {
    this.reset();
  }

  isFitted(): boolean {
    return this.fitted;
  }

  reset(): void {
    this.fitted = false;
    this.origin = new vec3(0, 0, 0);
    this.colAxis = new vec3(1, 0, 0);
    this.rowAxis = new vec3(0, 0, 1);
    this.pitch = WELL_PITCH_CM;
    this.planeY = 0;
    this.yaw = 0;
  }

  fitFromCorners(a1World: vec3, h12World: vec3): void {
    const wx = h12World.x - a1World.x;
    const wz = h12World.z - a1World.z;
    const wLen = Math.sqrt(wx * wx + wz * wz);

    const phiW = Math.atan2(-wz, wx);
    const phiL = Math.atan2(-LOCAL_DIAG_ROWS, LOCAL_DIAG_COLS);
    let yaw = wLen > 1e-6 ? phiW - phiL : 0;
    // Normalise to (-pi, pi].
    while (yaw > Math.PI) yaw -= 2 * Math.PI;
    while (yaw <= -Math.PI) yaw += 2 * Math.PI;

    let pitch = wLen / Math.sqrt(LOCAL_DIAG_COLS * LOCAL_DIAG_COLS + LOCAL_DIAG_ROWS * LOCAL_DIAG_ROWS);
    if (!(pitch >= 0.1)) {
      pitch = WELL_PITCH_CM;
    }

    this.yaw = yaw;
    this.pitch = pitch;
    this.colAxis = new vec3(Math.cos(yaw), 0, -Math.sin(yaw));
    this.rowAxis = new vec3(Math.sin(yaw), 0, Math.cos(yaw));
    this.planeY = (a1World.y + h12World.y) / 2;
    this.origin = new vec3(a1World.x, this.planeY, a1World.z);
    this.fitted = true;
  }

  wellWorldPosition(id: string): vec3 | null {
    if (!this.fitted) return null;
    const rc = parseWellId(id);
    if (!rc) return null;
    return this.wellWorldPositionRC(rc.row, rc.col);
  }

  wellWorldPositionRC(row: number, col: number): vec3 | null {
    if (!this.fitted) return null;
    if (!Number.isInteger(row) || !Number.isInteger(col)) return null;
    if (row < 0 || row >= PLATE_ROWS || col < 1 || col > PLATE_COLS) return null;
    const cu = (col - 1) * this.pitch;
    const rv = row * this.pitch;
    return new vec3(
      this.origin.x + this.colAxis.x * cu + this.rowAxis.x * rv,
      this.planeY,
      this.origin.z + this.colAxis.z * cu + this.rowAxis.z * rv
    );
  }

  allWellWorldPositions(): vec3[] {
    const out: vec3[] = [];
    if (!this.fitted) return out;
    for (let row = 0; row < PLATE_ROWS; row++) {
      for (let col = 1; col <= PLATE_COLS; col++) {
        const p = this.wellWorldPositionRC(row, col);
        if (p) out.push(p);
      }
    }
    return out;
  }

  nearestWell(worldPos: vec3, radiusCm: number, maxTipHeightCm: number): string | null {
    if (!this.fitted || !worldPos) return null;
    const h = worldPos.y - this.planeY;
    if (h < -1.0 || h > maxTipHeightCm) return null;

    const dx = worldPos.x - this.origin.x;
    const dz = worldPos.z - this.origin.z;
    const u = (dx * this.colAxis.x + dz * this.colAxis.z) / this.pitch;
    const v = (dx * this.rowAxis.x + dz * this.rowAxis.z) / this.pitch;
    const ru = Math.round(u);
    const rv = Math.round(v);
    const col = ru + 1;
    const row = rv;
    if (row < 0 || row >= PLATE_ROWS || col < 1 || col > PLATE_COLS) return null;

    const du = u - ru;
    const dv = v - rv;
    const dist = this.pitch * Math.sqrt(du * du + dv * dv);
    if (dist > radiusCm) return null;
    return wellId(row, col);
  }

  getPlaneY(): number {
    return this.planeY;
  }

  getYawRad(): number {
    return this.yaw;
  }

  getPitchCm(): number {
    return this.pitch;
  }

  getColAxis(): vec3 {
    return new vec3(this.colAxis.x, this.colAxis.y, this.colAxis.z);
  }

  getRowAxis(): vec3 {
    return new vec3(this.rowAxis.x, this.rowAxis.y, this.rowAxis.z);
  }
}
