// WellLitTipSource.ts
// Owns: the TipSource contract — "where is the pipette tip, and when was it released".
// Keeps tip finding separate from the dispense logic (WellLitMain.dispenseAt), so the
// preview stand-in (WellLitPreviewPipette) can later be swapped for hand tracking.
// Must NOT: know about wells, the plate grid, or the fill order.

import { PublicApi } from "InteractionKit.lspkg/Utils/Event";

export interface TipSource {
  /** Current tip position in world space (cm). */
  getTipWorldPosition(): vec3;
  /** Fires once when the tool is let go; carries the tip world position at release. */
  readonly onRelease: PublicApi<vec3>;
  /** Fires when the tool is picked up. */
  readonly onGrab: PublicApi<void>;
  /** Enables/disables the source (a disabled source emits nothing). */
  setEnabled(on: boolean): void;
}
