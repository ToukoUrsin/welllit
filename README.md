# WellLit

A Lens for Snap Spectacles (SPECS) that lights the next well to fill on a 96-well ELISA plate, in the order of a real CDC plate template, so you don't lose your place while pipetting.

- Live page: https://hk-learn-specs.fly.dev
- Video (2.5 min): https://youtu.be/K79PcU1N6tk
- Entry for [Learn AR with SPECS](https://learn-specs.devpost.com/) on Devpost

## The number

**1,598 of 1,598** test releases within 4 mm of a well centre counted for that well, across all 94 wells. **0 of 376** releases 6 mm off diagonally counted for anything. (LEAF scenario `e1-hit-rule-sweep`: per well, the centre, 2 mm and 4 mm off in 8 directions, and 6 mm off on the 4 diagonals. Wells are 9 mm apart.)

All 12 LEAF scenarios pass in the Lens Studio 5.25.1 preview: one per done criterion, the rack arrow, a design check, the hit-rule sweep, a tracking-error sweep, a simulated-hand drag and two mouse drags.

Reproduce:
1. Open this folder in Lens Studio 5.25.1 with the LEAF plugin installed.
2. Open the Interactive Preview and run the LEAF scenarios in `Assets/Tests` one at a time.
3. `e1-hit-rule-sweep` logs `{"centre":[94,0,0],"r2":[752,0,0],"r4":[752,0,0],"d6":[0,0,376]}` (each triple is correct, wrong well, miss) and `dotsMatchCounter=94/94`.

Last run (2 Dec 2026, after the design pass, the rack arrow and the 0.2 cm tip hover), details in [devpost/leaf-results.md](devpost/leaf-results.md):

| Scenario | What it checks | Result |
|---|---|---|
| c1-fit | Tap A1, then H12: grid fits, "Plate fitted · 94 wells · CDC FINAL.TPL", then "A1 · Standard · 1:600 · 1 of 94", tube 1 glows | Pass |
| c2-right-well | Release 0.4 cm off A3 counts; 0.6 cm diagonally off B1 is a miss; 0.6 cm along the row is the neighbour ("That's B2. Next is B1.") | Pass |
| c2b-pipette-drag | LEAF's simulated hand pinches the pipette, drags and releases over A1, then again over A2 from where it was let go | Pass: 2 of 2 transfers, 0.37 and 0.05 cm off |
| c3-wrong-well | Release over D7: red flash, "That's D7. Next is A2.", nothing counted | Pass |
| c4-look-away | Camera turned away and back: label still "A2 · Standard · 1:600 · 2 of 94", well pulses twice, step unchanged | Pass |
| c5-whole-plate | All 94 steps released in code at the lit well, with one wrong release on purpose: "Plate loaded · 94 of 94 · 1 wrong well" | Pass |
| c6-rack-arrow | Camera turned so the glowing tube leaves the view: a small arrow appears at the plate's left edge on the lit row, pointing to the rack; it moves with the lit row and hides when the tube is back in view | Pass |
| d1-design-checks | Only the lit ring drawn after the fit (the wells belong to the plate), plus the rack arrow only while the tube is out of view; aim outline on the well under the tip, on the well surface, and none between wells; label flat on the bench past the plate edge, on the lit row, 0.88 cm text | Pass |
| e1-hit-rule-sweep | Every well: centre, 2 mm and 4 mm off in 8 directions, 6 mm off diagonally (1,974 releases); dots on the plate match the counter | Pass: 1,598 of 1,598 within 4 mm counted; 0 of 376 at 6 mm |
| e2-tip-noise-sweep | 1,880 releases per tracking-error level (1 to 4 mm), aimed at the lit well with random tip error (seed 7), through the same hit rule | Measured: 0.5% wrong well at 1.5 mm, 2.6% at 2 mm, 14.5% at 3 mm |
| f1-mouse-drag | Interaction Kit's own mouse interactor (the preview mouse) presses the pipette, drags the tip to A1 and releases, then again to A2; the pipette stays in view | Pass: 2 of 2 transfers |
| f2-mouse-drag-from-rest | Mouse press on the pipette standing in its stand, drag to A1: tip down under the pointer, A1 counts, then a second drag to A2; pipette in view after each release | Pass: 2 of 2 transfers |

## How it works

- Tap A1 and then H12 on the plate to fit a 12 × 8 grid (ANSI/SLAS footprint, 127.76 × 85.48 mm, wells 9 mm apart).
- The next well lights with a ring, its source tube in the 43-tube rack glows, and a label lies flat on the bench just past the plate's right edge, level with the lit row: which well and what goes in ("A1 · Standard · 1:600 · 1 of 94").
- While you hold the pipette, an outline marks the well a release would count for.
- Release the tip within 4.5 mm of the lit well's centre and it counts: the well gets a small done dot and the next well lights. Release over another well and nothing is counted; the label says, for example, "That's C3. Next is A1."
- Turn so the glowing tube leaves your view, and a small arrow at the plate's left edge, on the lit row, points back to the rack.
- Look away and back, and the next well pulses twice. The label keeps the well and step.
- The Lens draws only the lit ring, the done dots, the aim outline, a red flash on a wrong well and the rack arrow. The wells themselves belong to the plate.
- Done marks the lit well as dispensed (a backup to the pipette).

## How exact hand tracking has to be

LEAF scenario e2-tip-noise-sweep aims 20 releases at each of the 94 lit wells (1,880 per level) and adds random error to the tip position, through the same hit rule as the Lens. Up to 1.5 mm of error, fewer than 1 release in 200 lands in a wrong well; at 3 mm, about 1 in 7 does. A miss (no well) counts for nothing and can be retried.

| Tip error (sigma) | Correct | Wrong well | Miss |
|---|---|---|---|
| 1 mm | 1880 | 0 (0%) | 0 |
| 1.5 mm | 1858 | 9 (0.5%) | 13 |
| 2 mm | 1723 | 48 (2.6%) | 109 |
| 2.5 mm | 1521 | 148 (7.9%) | 211 |
| 3 mm | 1309 | 273 (14.5%) | 298 |
| 4 mm | 890 | 540 (28.7%) | 450 |

Nobody has measured SPECS hand tracking on a gloved pipette hand. If it is coarser than this, the Done pinch (tested in c2) marks the lit well without a tip position. The lit well, the tube and the label still keep your place; only the wrong-well check is lost.

## Changes from the brief

- The preview pipette stands upright in a stand right of the plate, instead of lying on the bench.
- The label starts with the well name: "A1 · Standard · 1:600 · 1 of 94" instead of "Standard · 1:600 · 1 of 94".
- After a look-away the label keeps the full step instead of switching to "next: D6".
- After the fit the Lens draws no grid; the plate's own wells show it. The Lens draws only the lit ring, done dots, aim outline, a red flash on a wrong well and the rack arrow.

## Prior art

Lighting the next well is not new. [Well-Lit](https://doi.org/10.1101/2021.12.17.473010) (Gómez-Sjöberg, Cabrera and Cote, CZ Biohub, bioRxiv 2021) sets the plate on a touchscreen that lights a disc under each well, and LED panels such as Scripps's open-source [M.A.P.L.E.](https://hts.scripps.ufl.edu/our-capabilities/instrumentation-development/microplate-assistive-pipetting-light-guide-m-a-p-l-e) light wells from below. Each needs the plate on its own device.

WellLit puts the light in glasses: nothing under the plate, so any plate on any bench; the source tube lit in the rack too; the next well pulsed again after a look-away; and the release position checked, so a release over the wrong well is named and not counted (in the preview; hand tracking on SPECS is not built).

## Architecture

TypeScript components in `Assets/Scripts`:

- `WellLitState.ts`: fill order, step, hits, wrong count.
- `WellLitPlateLayout.ts`: the FINAL.TPL map.
- `WellLitPlateGeometry.ts`: grid fit and the 4.5 mm hit rule.
- `WellLitPlateView.ts`, `WellLitRackView.ts`, `WellLitMeshKit.ts`: plate, rack and meshes.
- `WellLitPreviewPipette.ts`, `WellLitTipSource.ts`: pipette (Interaction Kit grab; mouse grabs slide on the bench plane) and tip source.
- `WellLitStandInDetail.ts`: the preview stand-in bench and pipette stand.
- `WellLitVisibility.ts`: look-away detection and pulse.
- `*UI.ts`: label, status line, controls and stand-in tags.
- `WellLitMain.ts`: wiring.

LEAF scenarios live in `Assets/Tests`.

How it was built:
1. Planned with the Devpost Learn skill pack (`plan-lens`). The brief is in `devpost/design-brief.md`.
2. Built in Lens Studio by Claude Code with the CLAD plugin through the Lens Studio MCP: 486 Lens Studio MCP calls in one logged Claude Code session, 146 of them LEAF test runs.
3. A design pass on 2 Dec 2026 moved the preview camera to eye height above a bench, laid the label flat past the plate's edge as the brief asks, and stopped drawing the plate's wells. Notes in `devpost/design-notes.md`.
4. Tested with LEAF in the preview after every change.

## What is real, stand-in or simulated

- **Real:** the plate map and dilutions. They are the sample template FINAL.TPL from CDC's *Program ELISA for Windows User's Manual*, v2 (Plikaytis & Carlone, CDC 2005, Appendix B), https://stacks.cdc.gov/view/cdc/78720:
  - standards from 1:600, in triplicate, in columns 1-3
  - four unknowns from 1:300 in columns 4-11
  - three QCs in column 12
  - G12 and H12 blank
- **Ours, not CDC's:** the template says what goes in each well, not the pipetting order. The order the Lens walks (standards, then samples, then QCs) is ours.
- **Real:** plate geometry at the ANSI/SLAS footprint.
- **Stand-in:** the bench, plate, tube rack, pipette and pipette stand are virtual and labelled "preview stand-in" in the scene.
- **Simulated:** in the preview the pipette is moved with the mouse or by LEAF's simulated hand. In the video, the whole-plate fill (LEAF test c5) and the sweep (e1) release the tip in code at each well, with no hand or mouse; both are labelled and shown in real time.

## Limits

- It has not run on SPECS hardware. Everything shown is the Lens Studio 5.25.1 preview.
- On SPECS the grid would be fitted to a real plate and the tip found by hand tracking. That part is not built.
- Nobody has used it at a real bench yet; the tests check the Lens's own rules, not a person's error rate.
- QC labels show no dilution. The template gives QC1 1:1200, QC2 1:1800 and QC3 1:19200.
- The plate on the live page is a JavaScript replay of the fill order, not the Lens.

Built by Touko Ursin with AI agents (Claude).

## Licence

MIT, see [LICENSE](LICENSE).
