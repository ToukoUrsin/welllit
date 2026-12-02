// WellLitState.ts
// Owns: the pure plate-loading state machine (fitting -> fitted -> running -> complete),
//       step progress, done wells, wrong-tap bookkeeping, and label/status text.
// Inputs: none (not a @component; plain class consumed by WellLitMain).
// Must not: touch the scene, create events/timers, or call into any ScriptComponent.

import { TOTAL_TRANSFERS } from "./WellLitSceneContracts";
import { Transfer, TRANSFERS, formatStepLabel } from "./WellLitPlateLayout";

export type Phase = "fitting" | "fitted" | "running" | "complete";
export type SubmitResult = "correct" | "wrong" | "ignored";
export type CornerResult = "a1" | "fitted" | "ignored";
export type LabelMode = "step" | "wrong" | "heard" | "undo" | "nothingToUndo";

const SEP = " · ";

export class WellLitState {
  phase: Phase = "fitting";
  stepIndex: number = 0;
  readonly doneWells: Set<string> = new Set<string>();
  wrongCount: number = 0;
  lastWrongWell: string | null = null;
  a1Tapped: boolean = false;
  labelMode: LabelMode = "step";
  /** Voice command word shown for a moment after it counted ("done" / "next"); used when labelMode is "heard". */
  heardWord: string | null = null;
  /** Well the last undo un-counted (labelMode "undo"). */
  lastUndoWell: string | null = null;

  reset(): void {
    this.phase = "fitting";
    this.stepIndex = 0;
    this.doneWells.clear();
    this.wrongCount = 0;
    this.lastWrongWell = null;
    this.a1Tapped = false;
    this.labelMode = "step";
  }

  tapCorner(id: string): CornerResult {
    if (this.phase !== "fitting") {
      return "ignored";
    }
    const key = (id || "").trim().toUpperCase();
    if (key === "A1") {
      this.a1Tapped = true;
      return "a1";
    }
    if (key === "H12" && this.a1Tapped) {
      this.phase = "fitted";
      return "fitted";
    }
    return "ignored";
  }

  beginRunning(): void {
    if (this.phase !== "fitted") {
      return;
    }
    this.phase = "running";
    this.labelMode = "step";
  }

  currentTransfer(): Transfer | null {
    if (this.phase !== "fitted" && this.phase !== "running") {
      return null;
    }
    if (this.stepIndex < 0 || this.stepIndex >= TRANSFERS.length) {
      return null;
    }
    return TRANSFERS[this.stepIndex] ?? null;
  }

  nextWell(): string | null {
    const t = this.currentTransfer();
    return t ? t.wellId : null;
  }

  submitWell(id: string): SubmitResult {
    if (this.phase !== "running") {
      return "ignored";
    }
    const next = this.nextWell();
    if (next !== null && id === next) {
      this.doneWells.add(id);
      this.stepIndex++;
      this.labelMode = "step";
      this.lastWrongWell = null;
      if (this.stepIndex >= TOTAL_TRANSFERS) {
        this.phase = "complete";
      }
      return "correct";
    }
    this.wrongCount++;
    this.lastWrongWell = id;
    this.labelMode = "wrong";
    return "wrong";
  }

  /** Plate back in view: show the full step label (well, contents, dilution, count), never a bare "next:". */
  /**
   * Un-counts the last counted well (running only): it is no longer done, becomes the lit well again, and the label
   * says so. At step 0 there is nothing to undo (label says that). The wrong-well count is not changed.
   */
  undo(): string | null {
    if (this.phase !== "running") return null;
    if (this.stepIndex <= 0) {
      this.labelMode = "nothingToUndo";
      return null;
    }
    this.stepIndex--;
    const id = TRANSFERS[this.stepIndex].wellId;
    this.doneWells.delete(id);
    this.lastUndoWell = id;
    this.lastWrongWell = null;
    this.labelMode = "undo";
    return id;
  }

  markLookBack(): void {
    if (this.phase !== "running") {
      return;
    }
    this.labelMode = "step";
  }

  labelText(): string {
    if (this.phase !== "running") {
      return "";
    }
    const t = this.currentTransfer();
    if (!t) {
      return "";
    }
    const next = t.wellId;
    switch (this.labelMode) {
      case "wrong":
        return `That's ${this.lastWrongWell}. Next is ${next}.`;
      case "undo":
        return `Undid ${this.lastUndoWell}. Next is ${next}.`;
      case "nothingToUndo":
        return `Nothing to undo. Next is ${next}.`;
      case "heard":
        // Voice feedback: an extra short last line below the normal step label (well/step info unchanged).
        return formatStepLabel(t) + SEP + `Heard "${this.heardWord}"`;
      case "step":
      default:
        return formatStepLabel(t);
    }
  }

  statusText(): string {
    switch (this.phase) {
      case "fitting":
        return "Tap A1, then H12 to fit the plate.";
      case "fitted":
        return `Plate fitted${SEP}${TOTAL_TRANSFERS} wells${SEP}CDC FINAL.TPL`;
      case "complete":
        return `Plate loaded${SEP}${this.doneWells.size} of ${TOTAL_TRANSFERS}${SEP}${this.wrongCount} wrong ${this.wrongCount === 1 ? "well" : "wells"}`;
      case "running":
      default:
        return "";
    }
  }

  doneWellList(): string[] {
    const out: string[] = [];
    for (const t of TRANSFERS) {
      if (this.doneWells.has(t.wellId)) {
        out.push(t.wellId);
      }
    }
    return out;
  }
}
