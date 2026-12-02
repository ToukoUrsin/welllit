# LEAF results, 1 Dec 2026

Lens Studio 5.25.1, Interactive Preview, current code. All 10 scenarios pass, run one at a time in the foreground.

| Scenario | Result | Key evidence |
|---|---|---|
| c1-fit | **Pass** | Real pinches on A1 and H12, then "Plate fitted · 94 wells · CDC FINAL.TPL", then label "A1 · Standard · 1:600 · 1 of 94". |
| c2-right-well | **Pass** | 0.4 cm off A3 → `correct`. 0.6 cm diagonally off B1 → `miss`. 0.6 cm off B1 along the row → `wrong` ("That's B2. Next is B1."). Real Done pinch advanced the step. |
| c2b-pipette-drag | **Pass** | LEAF's simulated hand (Interaction Kit), one grab per transfer; A1 and A2 both landed 0.036 cm from target. |
| c3-wrong-well | **Pass** | Release over D7 → `wrong`, "That's D7. Next is A2.", step unchanged, red flash on at release. |
| c4-look-away | **Pass** | Real camera turn. Full label kept, well pulsed twice, step unchanged. |
| c5-whole-plate | **Pass** | 94 dispenses with 1 wrong. "Plate loaded · 94 of 94 · 1 wrong well". |
| d1-design-checks | **Pass** | Aim outline on A1 and 0.4 cm off C5, none between wells or off the plate. Labels about 1.01 cm (step) and 0.86 cm (wrong well). |
| e1-hit-rule-sweep | **Pass** | `{"centre":[94,0,0],"r2":[752,0,0],"r4":[752,0,0],"d6":[0,0,376]}` (correct, wrong, miss): 1,598 of 1,598 within 4 mm counted for the right well, 0 of 376 at 6 mm diagonally counted. |
| f1-mouse-drag | **Pass** | Drives Interaction Kit's real MouseInteractor. With the plane drag off, the far-field grab runs away (about 10⁹ cm). With it on: A1 `correct` with the outline on A1, then a second drag to A2 `correct`, pipette in view after each release. |
| f2-mouse-drag-from-rest | **Pass** | Real MouseInteractor press on the pipette lying on the bench, drag to A1: tip 12.24 cm below the body while held, outline on A1, `correct`, in view. Second drag to A2: `correct`, in view. |

The F scenarios drive Interaction Kit's MouseInteractor, so they need real user input left on (`__leaf__disable_user_input=false`).
