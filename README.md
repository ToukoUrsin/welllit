# WellLit

A Lens for Snap Spectacles (SPECS) that lights the next well to fill on a 96-well ELISA plate, in the order of a real CDC plate template, so you don't lose your place while pipetting.

- Live page: https://hk-learn-specs.fly.dev
- Video (2 min): https://youtu.be/mfm3MahKNPQ
- Entry for [Learn AR with SPECS](https://learn-specs.devpost.com/) on Devpost

## The number

**94 of 94** wells loaded in the CDC FINAL.TPL order in the Lens Studio preview, with G12 and H12 left blank (LEAF scenario `c5-whole-plate`). All 5 done criteria pass their LEAF tests in the preview.

Reproduce:
1. Open this folder in Lens Studio 5.25.1 with the LEAF plugin installed.
2. Open the Interactive Preview, then run the LEAF scenarios in `Assets/Tests` one at a time: `c1-fit`, `c2-right-well`, `c3-wrong-well`, `c4-look-away`, `c5-whole-plate`, `d1-design-checks`, `c2b-pipette-drag`.
3. `c5-whole-plate` ends on "Plate loaded · 94 of 94 · 1 wrong well" (it releases over one wrong well on purpose).

Last run (1 Dec 2026), from [devpost/leaf-results.md](devpost/leaf-results.md):

| Scenario | Result |
|---|---|
| c1-fit | Pass |
| c2-right-well | Pass |
| c3-wrong-well | Pass |
| c4-look-away | Pass |
| c5-whole-plate | Pass |
| d1-design-checks | Pass |
| c2b-pipette-drag | **Fail**: the simulated hand grabs the pipette, but its releases miss (closest 6.25 cm). A mouse drag in the preview works. |

## How it works

- Tap A1 and then H12 on the plate to fit a 12 × 8 grid (ANSI/SLAS footprint, 127.76 × 85.48 mm, wells 9 mm apart).
- The next well lights up, its source tube in the 43-tube rack glows, and a label says what goes in ("Standard · 1:600 · 1 of 94").
- Release the pipette tip within 4.5 mm of the lit well's centre and it counts. Release over another well and nothing is counted. The label says "That's B6. Next is C1."
- Look away and back, and the next well pulses twice.
- Done marks the lit well as dispensed (a backup to the pipette).

## Architecture

TypeScript components in `Assets/Scripts`:

- `WellLitState.ts`: fill order, step, hits, wrong count.
- `WellLitPlateLayout.ts`: the FINAL.TPL map.
- `WellLitPlateGeometry.ts`: grid fit and the 4.5 mm hit rule.
- `WellLitPlateView.ts`, `WellLitRackView.ts`, `WellLitMeshKit.ts`: plate, rack and meshes.
- `WellLitPreviewPipette.ts`, `WellLitTipSource.ts`: pipette and tip source.
- `WellLitVisibility.ts`: look-away detection and pulse.
- `*UI.ts`: label, status line, controls and stand-in tags.
- `WellLitMain.ts`: wiring.

LEAF scenarios for each done criterion live in `Assets/Tests`.

How it was built:
1. Planned with the Devpost Learn skill pack (`plan-lens`). The brief is in `devpost/design-brief.md`.
2. Built in Lens Studio by Claude Code with the CLAD plugin through the Lens Studio MCP.
3. Tested with LEAF in the preview.

## What is real, stand-in or simulated

- **Real:** the plate map. It is the sample template FINAL.TPL from CDC's *Program ELISA for Windows User's Manual*, v2 (Plikaytis & Carlone, CDC 2005, Appendix B), https://stacks.cdc.gov/view/cdc/78720:
  - standards from 1:600, in triplicate, in columns 1-3
  - four unknowns from 1:300 in columns 4-11
  - three QCs in column 12
- **Real:** plate geometry at the ANSI/SLAS footprint.
- **Stand-in:** the bench, plate, tube rack and pipette are virtual and labelled "preview stand-in" in the scene.
- **Simulated:** in the preview the pipette is moved with the mouse. In the video the whole-plate fill is the Done button pressed by a script, shown 3x faster and labelled.

## Limits

- It has not run on SPECS hardware. Everything shown is the Lens Studio 5.25.1 preview.
- On SPECS the grid would be fitted to a real plate and the tip found by hand tracking. That part is not built.
- QC labels show no dilution. The template gives QC1 1:1200, QC2 1:1800 and QC3 1:19200.
- The LEAF simulated-hand pipette drag (`c2b-pipette-drag`) fails.
- The plate on the live page is a JavaScript replay of the fill order, not the Lens.

Built by Touko Ursin with AI agents (Claude).

## Licence

MIT, see [LICENSE](LICENSE).
