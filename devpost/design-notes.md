# WellLit design notes

## Round 3 design pass

Reviewers said the shots never looked like wearing SPECS at a bench, the label was a big upright block
instead of the brief's flat bench label, the Lens drew outlines of all 96 wells, and the hit-rule sweep's
counter disagreed with the dots. Changes:

**1. Eye-height bench view**
- Before: the preview camera hovered about 68 cm above the bench looking almost straight down, over a
  plain grey 60 x 40 cm slab in an outdoor scene. It read as a flat top-down diagram.
- Now: Preview 1 uses the "Sunlit Room" interactive scene (an indoor room). The camera stands where a
  person at the bench would: eyes about 42 cm above the bench top, the plate about 49 cm ahead, looking
  down about 40 degrees. The stand-in bench is a wider 140 x 70 cm lab bench with a front edge and a
  splashback wall behind it. The rack, plate and label fit inside the glasses' display, with the room
  visible around it. Every stand-in still carries a "preview stand-in" tag.
- Why: the brief's user stands at a bench with the bench top about 40 cm below eye level. Judging
  readability and clutter only makes sense from that viewpoint.
- Trade-off: the brief says about 45 cm. The plate sits about 4 cm further away than that, because the
  glasses' display is narrow (about 34 cm wide at the plate). Any closer and the rack or the label falls
  outside it.

**2. The label lies on the bench**
- Before: a four-line block ("A1" / "Standard" / "1:600" / "1 of 94") floating 2.4 cm above the bench.
  Top-down it looked like an upright sign.
- Now: three short lines ("A1 · Standard" / "1:600" / "1 of 94"), lying flat on the bench, tilted 18
  degrees toward the eyes. It starts just past the plate's right edge and is centred on the lit row. Text
  is about 0.9 cm tall for the longest line and about 1 cm for shorter ones, light-coloured, and it moves
  with the lit row. The text itself is unchanged ("A1 · Standard · 1:600 · 1 of 94").
- Why: this is the brief's label. The three-line wrap keeps it narrow enough to sit beside the plate.
- To make room, the pipette's resting spot moved in front of the plate on the right. It lies sideways
  with its tip pointing at the plate, so it no longer crosses the label's lane.

**3. The Lens does not draw future wells**
- Before: the Lens drew faint rims for all 96 wells, plus a full well grid for 2 seconds after the fit.
- Now: the stand-in plate has its own 96 moulded wells (rim, floor and row/column ticks), built as part
  of the stand-in, like a real plate. The Lens draws only the done dots, the lit ring and halo, the aim
  outline and the red wrong-well flash. The pre-fit outline and corner targets still show during fitting.
- Why: the brief says future wells are not drawn, because the real plate already shows them. A real
  bench gets the overlay only.

**4. Hit-rule sweep: dots and counter agree**
- Before: the sweep jumped the lit well around without resetting the plate. Dots piled up on early wells
  while the counter said "24 of 94", "40 of 94", and so on.
- Now: before each release the test resets the plate to "transfers 1 to i done". The dots, the done set
  and the counter always agree (dots = counter − 1), and the sweep checks this at all 94 wells. Its
  result line says so: `plateState=reset-per-well ... dotsMatchCounter=94/94`.
- Why: a test that shows an impossible plate state undermines trust in what it checks.

**Round 3 follow-up (after looking at Preview 1)**
- Bench looked see-through and pale:
  - Before: a pale grey top in the bright "Sunlit Room". The SPECS preview simulates the additive
    display, where every pixel adds light and nothing can block the room behind it. The round table
    showed through the bench, and light overlays washed out wherever a bright sofa sat behind them.
  - Now: the stand-in bench has a dark-grey resin top and a light front edge (still tagged "preview
    stand-in"), and Preview 1 uses the dim "Evening Room". The bench reads as a dark solid lab bench and
    the light overlays keep their contrast.
  - Why: on an additive display a dark surface can never be truly opaque, and in a bright room it
    vanishes. A dim room behind is the honest way to make the bench read as a bench in the preview.
    On real glasses the real bench is seen directly, so this only affects the preview.
  - Fixed along the way: the resin top first used a runtime material clone that painted over the plate
    standing on it. It now tints the bench's own material.
- Label touched the display edge:
  - Before: the label's right end touched the edge of the display.
  - Now: the eye stands a little further back and higher (about 46 cm above the bench, plate about
    55 cm ahead, looking down about 35 degrees). The rack, plate and the whole label sit inside the
    display with about 1.5 to 2 cm to spare on each side.
  - Trade-off: this is further back and shallower than the brief's 45 cm and 40 to 50 degrees. It's
    needed because the SPECS display is only about 34 cm wide at that distance.
- Resting pipette read as a thin white line:
  - Before: it lay sideways at the front right, so only its tip and shaft poked into view.
  - Now: it rests upright, tip down, in a simple stand-in pipette stand (base and post) behind the label
    lane, so its tip, shaft, body and plunger are all visible. A mouse grab and a release keep that same
    upright pose, so it never flips or re-orients.
- Small fixes: the label sits about 0.5 cm above the bench and the stand-in tags 0.45 cm above it, so
  their lower lines no longer sink into the bench top. The stand-in wells and the Lens overlays were
  lifted slightly off the plate top so they don't flicker (z-fight) at the new viewing distance.
- Arrow to the rack (brief item, added last): a small light-cyan arrow (1.5 cm) lies flat on the bench just past the plate's left edge, on the lit row, pointing at the rack. It shows only while the glowing tube is outside the camera's view, using the same frustum test as the plate, and hides as soon as the tube is back in view. In the start view the tube is near the display's left edge, so a turn of about 3 degrees to the right brings the arrow up.
- Hands-free done by voice: both hands hold the pipette and the tube, so the Done pinch isn't a real fallback. After the fit the Lens listens with Spectacles' ASR Module. A final transcript of just "done" or "next" runs the Done path; anything else, including sentences with "done" in them, does nothing. Listening stops when the plate is loaded or reset. When a voice command counts, the label shows an extra last line, Heard "done" (or "next"), for 1.5 s (last, so it stays clear of the pipette stand's tag behind the label); an ASR error only goes to the log. The Done button caption is unchanged ("Done (or say done)" does not fit the 4 cm button). Unproven: in this preview ASR fails with Unauthenticated (Lens Studio not signed in), and the ASR docs warn that short command words are often misrecognized, so it needs a real-device test in a lab.

**What the preview cannot tell us (feel unproven)**
- Whether an 18-degree label about 1 cm tall reads comfortably on the real SPECS display at arm's length,
  with gloves and a pipette in the way, and over a real (not grey) bench.
- How bright the cyan lit ring, halo and amber aim outline look on an additive display in a lit lab.
  The preview draws everything opaque.
- Whether rack, plate and label really stay inside the field of view while someone moves their head
  naturally. The preview camera is fixed.
- Real plate fitting, real pipette-tip tracking from the hand, and the feel of pipetting with the overlay.
  The preview uses stand-ins and a mouse or simulated hand.
