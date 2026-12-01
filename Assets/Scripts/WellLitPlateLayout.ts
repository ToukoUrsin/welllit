/**
 * WellLitPlateLayout — pure data module (not a @component).
 * Owns: the CDC FINAL.TPL 94-transfer fill order (standards, samples 1-4, QC 1-3),
 *       per-transfer well, group, dilution and source-tube index, plus step labels.
 * Inputs: none.
 * Must not: touch the scene, create components, hold mutable runtime state,
 *           or import anything but ./WellLitSceneContracts.
 */
import { TOTAL_TRANSFERS, wellId } from "./WellLitSceneContracts";

export type GroupName =
  | "Standard"
  | "Sample 1"
  | "Sample 2"
  | "Sample 3"
  | "Sample 4"
  | "QC 1"
  | "QC 2"
  | "QC 3";

export interface Transfer {
  /** 1..94 */
  index: number;
  wellId: string;
  group: GroupName;
  /** e.g. "1:600"; null for QC */
  dilution: string | null;
  /** 0..42 */
  tubeIndex: number;
}

function dilutionLabel(factor: number): string {
  return "1:" + Math.round(factor).toString();
}

function buildTransfers(): Transfer[] {
  const out: Transfer[] = [];
  const push = (well: string, group: GroupName, dilution: string | null, tubeIndex: number) => {
    out.push({ index: out.length + 1, wellId: well, group: group, dilution: dilution, tubeIndex: tubeIndex });
  };

  // Standards: rows A..H, columns 1-3, dilution 600 * 2^r.
  for (let r = 0; r < 8; r++) {
    const dil = dilutionLabel(600 * Math.pow(2, r));
    for (let c = 1; c <= 3; c++) {
      push(wellId(r, c), "Standard", dil, r);
    }
  }

  // Samples 1-4: rows (2k-2, 2k-1), columns 4-11 column-by-column, dilution 300 * 2^(c-4).
  for (let k = 1; k <= 4; k++) {
    const group = ("Sample " + k) as GroupName;
    const top = 2 * k - 2;
    const bottom = 2 * k - 1;
    for (let c = 4; c <= 11; c++) {
      const dil = dilutionLabel(300 * Math.pow(2, c - 4));
      const tube = k * 8 + (c - 4);
      push(wellId(top, c), group, dil, tube);
      push(wellId(bottom, c), group, dil, tube);
    }
  }

  // QC 1-3: column 12, rows (2q-2, 2q-1), no dilution.
  for (let q = 1; q <= 3; q++) {
    const group = ("QC " + q) as GroupName;
    const tube = 40 + (q - 1);
    push(wellId(2 * q - 2, 12), group, null, tube);
    push(wellId(2 * q - 1, 12), group, null, tube);
  }

  if (out.length !== TOTAL_TRANSFERS) {
    print("[WellLitPlateLayout] expected " + TOTAL_TRANSFERS + " transfers, built " + out.length);
  }
  return out;
}

export const TRANSFERS: Transfer[] = buildTransfers();

export const BLANK_WELLS: string[] = ["G12", "H12"];

const BY_WELL: { [id: string]: Transfer } = {};
for (let i = 0; i < TRANSFERS.length; i++) {
  BY_WELL[TRANSFERS[i].wellId] = TRANSFERS[i];
}

/** 0-based step index; null when out of range. */
export function getTransfer(stepIndex0: number): Transfer | null {
  if (typeof stepIndex0 !== "number" || !isFinite(stepIndex0)) return null;
  const i = Math.floor(stepIndex0);
  if (i < 0 || i >= TRANSFERS.length) return null;
  return TRANSFERS[i];
}

export function transferForWell(id: string): Transfer | null {
  if (!id) return null;
  const t = BY_WELL[id.toUpperCase()];
  return t ? t : null;
}

/** "<well> · <group> · <dilution> · <n> of 94", e.g. "A1 · Standard · 1:600 · 1 of 94"; QC omits the dilution. */
export function formatStepLabel(t: Transfer): string {
  const sep = " \u00B7 ";
  const parts: string[] = [t.wellId, t.group];
  if (t.dilution !== null) parts.push(t.dilution);
  parts.push(t.index + " of " + TOTAL_TRANSFERS);
  return parts.join(sep);
}
