---
status: approved
---

# Design brief: WellLit

<!-- Filled in by plan-lens from the learner's interview. Use the learner's words. Mark any value they didn't choose as (default). -->

## The one spatial moment
A lab researcher is loading an ELISA plate, gloves on, pipette in one hand. They have just dispensed Sample 2 at 1:1200 into C6. The moment the tip leaves C6, that well dims to a small filled dot (done), the next well, D6, lights with a soft ring, the matching tube in the rack beside the plate glows, and a tiny label sits just past the plate's edge, low, next to D6's row: "Sample 2 · 1:1200 · 46 of 94". Nothing floats in their face; everything is on the bench.

## Why it belongs on glasses
- Uses: draws in the world (the guide sits on the plate and the tube itself), leaves your body free (both hands stay on pipette and tube, eyes stay on the plate), shares your view (the plate is in view, so the Lens shows the next well when it comes back after an interruption).
- Why it's better than the phone or laptop version: today they follow a printed plate map and keep their place with a fingertip or a marker. Look away once (a colleague asks something, a timer goes off) and they lose their place; a wrong or doubled well can mean redoing the whole plate. A screen beside the bench is another thing to look away to and has to be mapped back onto a grid of 96 identical holes. On glasses, the next well is lit on the plate itself.

## Product or overlay
- Type: overlay. It responds to a real plate, a real tube rack and a real pipette.
- What the real version would sense: the plate's position (to fit the grid) and the pipette tip's position over the plate (from hand tracking of the pipette hand). The pipette-tip logic must stay separate from how the tip position is found, so the preview stand-in can later be swapped for hand tracking.
- Stand-in for the preview (keep it obvious in the scene, and label it as the preview stand-in):
  - **Bench, plate and tube rack:** virtual, at real size.
  - **Pipette:** a virtual pipette lying on the bench, about 25 cm long. The user grabs it (pinch-grab; mouse in the preview) and moves its tip over a well. **Releasing** it with the tip over a well counts as "dispensed here". Passing over wells while dragging does nothing. Releasing with the tip off the plate does nothing. After release the pipette stays where it was let go, hovering just above the plate, so the next grab starts right there.
  - **Well hit rule:** a release counts for whichever well centre is nearest to the tip, if that centre is within 4.5 mm of the tip (half the well spacing).
  - **Done button:** backup for anyone who doesn't want to drag. Pinching it counts as dispensing into the lit well.
  - **Plate fitting:** "Tap A1, then H12 to fit the plate" stands in for fitting the grid to a real plate.

## The plate layout (data)
The exact layout from CDC's "ELISA for Windows" manual (public domain, template FINAL.TPL). 94 filled wells; G12 and H12 are blanks.
- Standards, columns 1–3: 8 twofold dilutions from 1:600 (row A = 1:600, B = 1:1200, … H = 1:76800), in triplicate across (columns 1, 2, 3).
- Unknown samples, columns 4–11: Sample 1 in rows A–B, Sample 2 in C–D, Sample 3 in E–F, Sample 4 in G–H. Column 4 = 1:300, doubling each column to column 11 = 1:38400. Duplicates down (both rows of the pair).
- QC, column 12: three QC samples, QC 1 in A12–B12, QC 2 in C12–D12, QC 3 in E12–F12 (duplicates down, matching the sample layout).
- Blanks: G12, H12 stay empty.

**Fill order:** one tube at a time, so each tube's wells are filled in a row.
1. Standards, row by row: A1, A2, A3 (Standard 1:600), then B1, B2, B3 (1:1200), … H1, H2, H3. Transfers 1–24.
2. Sample 1, column by column: A4, B4 (1:300), A5, B5 (1:600), … A11, B11. Transfers 25–40.
3. Sample 2: C4, D4, C5, D5, … C11, D11. Transfers 41–56. (C6 = transfer 45, D6 = 46.)
4. Sample 3: rows E–F, transfers 57–72. Sample 4: rows G–H, transfers 73–88.
5. QC 1: A12, B12; QC 2: C12, D12; QC 3: E12, F12. Transfers 89–94.

Label format: "<Sample> · <dilution> · <n> of 94", e.g. "Standard · 1:600 · 1 of 94", "Sample 2 · 1:1200 · 46 of 94", "QC 1 · 89 of 94" (QC labels have no dilution).

## Where things live
- The user stands at a bench, looking down at the plate during the main task. Rack, plate and pipette together fit in about 32 cm across so they stay inside the glasses' view when looking at the plate.
- **Bench top:** about 40 cm below eye level.
- **Plate:** real size, about 12.8 × 8.5 cm, wells 9 mm apart. Lies flat on the bench about 45 cm in front of the user, centred. Standard orientation: A1 at the back left, letters down the left side, numbers across the top.
- **Tube rack:** compact, about 9 cm wide, flat on the bench 3 cm to the left of the plate. Holds 43 tubes at real size, about 1 cm apart: 8 standard tubes, 4 sample rows of 8 dilution tubes, 3 QC tubes. Arranged as rows of 8 (default): Standards row, Sample 1–4 rows, QC row (3 tubes), with tube order matching dilution order left to right (default).
- **Pipette:** about 25 cm long, resting on the bench 3 cm to the right of the plate, lying pointing away from the user (default) so it takes about 3 cm of width.
- **Label:** lies on the bench just past the plate's right edge, level with the row of the lit well, flat and tilted a little toward the eyes. Text about 1 cm tall, light-coloured.
- **Done button:** about 4 cm wide, on the bench just in front of the plate's near edge (toward the user), centred.
- **Arrow to the rack:** small, on the plate's left edge at the lit well's row, pointing toward the rack.
- **Preview camera start:** about 35 cm above the plate, so the plate fills a good part of the view.

## Hands and input
- Fit the plate: pinch A1, then pinch H12.
- Dispense: grab the pipette, drag its tip over a well, release. Release over the lit well = correct; over any other well = wrong well.
- Dispense (backup): pinch the Done button.
- Start a new plate: pinch the "Start a new plate" button.
- Targets are big and highlight when aimed at. Wells themselves stay true size; the 4.5 mm nearest-well rule makes them forgiving.
- Voice: none.

## When things show
- **Start:** before the run, the plate shows only its outline and one line: "Tap A1, then H12 to fit the plate." Releasing the pipette and the Done button do nothing until the plate is fitted (default). Once both corners are tapped, the 96-well grid snaps onto the plate and the line changes to "Plate fitted · 94 wells · CDC FINAL.TPL" for two seconds; then the first well (A1, Standard 1:600) lights, its tube glows, and the label shows "Standard · 1:600 · 1 of 94".
- **Future wells:** not drawn at all (the real plate already shows them).
- **Done wells:** a small filled dot.
- **Next well:** the only well with a soft ring. Its matching tube glows.
- **Label:** changes only when the step changes.
- **Wrong well:** that well flashes red and the label says "That's D7. Next is D6." The plate never advances on a wrong well, no well is marked, and the count doesn't change. The wrong-well count goes up by one.
- **Plate out of view:** nothing is shown. When it comes back into view, the next well pulses twice so the eye lands on it straight away, and the label repeats "next: D6". No sound, no panel.
- **Glowing tube out of view:** the small arrow on the plate's left edge at the lit well's row points toward the rack, and goes away as soon as the tube comes into view.
- **End:** all 94 wells show as filled dots, G12 and H12 stay empty, and a single line by the plate says "Plate loaded · 94 of 94 · 0 wrong wells" (or the true count of wrong-well releases). A small "Start a new plate" button replaces the Done button.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. **Fit:** pinching A1 then H12 shows "Plate fitted · 94 wells · CDC FINAL.TPL", and then A1 lights with the label "Standard · 1:600 · 1 of 94" and the first standard tube glows.
2. **Right well:** dragging the pipette and releasing its tip over the lit well marks it done (small dot), lights the next well in the fill order, makes the matching tube glow, and updates the label count by one. Pinching Done does the same.
3. **Wrong well:** releasing the tip over any other well flashes it red and shows "That's <well>. Next is <well>."; the count does not change and no well is marked.
4. **Look away and back:** turning the camera so the plate leaves the view and then turning back makes the next well pulse twice, with the label still on the same step.
5. **Whole plate:** after 94 correct dispenses (a LEAF test can run all of them), every filled well shows a dot, G12 and H12 stay empty, and the line reads "Plate loaded · 94 of 94 · 0 wrong wells" (or the true count of wrong-well releases if there were any).

## Out of scope
- Recognizing a real plate, rack or pipette tip (the preview uses the stand-ins above).
- Real hand tracking of the pipette hand (the tip-position source stays swappable).
- Other plate layouts or loading templates from files; only CDC FINAL.TPL.
- Saving progress between sessions.
- Voice and sound.
- Recording, identifying, or following people.

## Risks and open questions
- **Fill order:** CDC's template defines where samples go, not the pipetting order. The tube-at-a-time order above was confirmed by the learner (it replaces "transfer 37" from the interview; C6 is transfer 45).
- **True scale with a mouse:** 9 mm wells at about 60 cm are small targets in the preview. The 4.5 mm nearest-well rule and the closer starting camera help, but aiming may still feel fiddly.
- **Narrow view:** the compact layout is meant to fit in about 32 cm across. Whether rack, plate and pipette really stay in view together is feel unproven until it's tried on glasses.
- **Real use:** detecting a real pipette tip in a 9 mm well from hand tracking, with gloves on, is unproven and is the hardest part of the real version.
- **Plate fitting:** in the preview the plate is virtual, so the two-corner fit only shows the flow; aligning a grid to a real plate is unproven.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
