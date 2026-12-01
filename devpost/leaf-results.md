# LEAF results, 1 Dec 2026

Lens Studio 5.25.1, Interactive Preview, current code.

Six of the seven scenarios pass; only `c2b-pipette-drag` fails, as before. Everything ran one at a time in the foreground, after a clean recompile, with no code changes.

| Scenario | Result | Key evidence |
|---|---|---|
| c1-fit | **Pass** | Real pinches on A1 and H12, then "Plate fitted · 94 wells · CDC FINAL.TPL". After that: next well A1, label "Standard · 1:600 · 1 of 94", tube glow 0. |
| c2-right-well | **Pass** | 0.4 cm off A3 → `correct`. 0.6 cm diagonally off B1 → `miss`. 0.6 cm off B1 along the row → `wrong` ("That's B2. Next is B1."). The real Done pinch advanced to A3. |
| c3-wrong-well | **Pass** | Release over D7 → `wrong`, label "That's D7. Next is A2.", step unchanged, wrong count 1, red flash off after 1 s. |
| c4-look-away | **Pass** | Real camera turn (`method=camera`). Pulse count rose 0 → 2, label "next: A2", step unchanged. |
| c5-whole-plate | **Pass** | 94 dispenses with 1 wrong. End line "Plate loaded · 94 of 94 · 1 wrong well", 94 dots, Done hidden, Start a new plate shown. |
| d1-design-checks | **Pass** | Aim outline on A1 and 0.4 cm off C5, and none between wells or off the plate. Labels about 1.01 cm (step) and 0.86 cm (wrong-well). Halo on the glowing tube. |
| c2b-pipette-drag | **Fail** | The simulated hand grabs the pipette cleanly, but all 6 releases missed. The closest landed 6.25 cm from the target. |

Preview 1 is back in the start state, with the camera at setPosition (0, 28, −24), lookAt (0, −38.6, −45).
