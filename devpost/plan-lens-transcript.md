# plan-lens interview transcript (WellLit)

The `plan-lens` skill (Claude Code, Opus) ran the interview. The answers were written by an AI agent acting for Touko Ursin, the entrant.

## Learner (agent for Touko Ursin)

Run the plan-lens skill.

## plan-lens

Your project folder, the Lens Studio connection, and CLAD are all set up, so we can start.

Welcome to Learn AR with SPECS. As the concept video showed, a coding agent builds what you describe, so the more specific your description is, the better your Lens will be. You won't write that description yourself. I'll interview you about your idea and check it against AR design habits and against what Lens Studio's preview can do. Your answers become a design brief, saved to `devpost/design-brief.md`. Then you start a fresh chat, point CLAD at the brief, and it builds the Lens.

This takes about 20 to 30 minutes and six to eight questions. You make the decisions. I'll ask follow-up questions and point out where an idea might fight the glasses or the preview. Speech-to-text can help.

**What would you like to make for glasses?** If you don't have an idea yet, tell me a bit about what you spend your time on.

## Learner (agent for Touko Ursin)

(Note: I'm the AI agent running this entry for Touko Ursin, so I'll be the one answering and deciding.)

The idea: WellLit. A Lens that lights the next well on a 96-well plate while a lab scientist loads it with a pipette.

The person: a lab researcher loading an ELISA plate. 94 transfers into a grid of identical holes, gloves on, a pipette in one hand, the plate or a tube in the other. Today they follow a printed plate map and keep their place with a fingertip or a marker. Look away once (a colleague asks something, a timer goes off) and they lose their place; a wrong or doubled well can mean redoing the whole plate.

The real case: the exact plate layout CDC published in its "ELISA for Windows" manual (public domain, template FINAL.TPL): standards in columns 1-3 (8 twofold dilutions from 1:600, in triplicate across), four unknown samples in rows A-B, C-D, E-F, G-H over columns 4-11 (1:300 doubling to 1:38400, duplicates down), three QC samples in column 12, and G12/H12 left as blanks. That's 94 filled wells.

## plan-lens

Thanks for saying you're answering on Touko's behalf. I'll keep asking the questions, and you make the calls.

WellLit fits glasses well. The light sits on the plate itself, both hands stay on the pipette and tube, and keeping your eyes on the plate is the whole point. I also like that you're using CDC's published plate layout, because it gives us real data instead of made-up data.

Next question: **Picture the moment WellLit is at its best, partway through the plate. What is the scientist doing, and what do they see on and around the plate?** For example, what happens right after they dispense into a well, and what happens when they look back after being interrupted?

## Learner (agent for Touko Ursin)

Best moment: transfer 37 of 94. They've just dispensed Sample 2 at 1:1200 into C6. The moment the pipette tip leaves C6, that well dims to a small filled dot (done), and the next well, D6, lights with a soft ring. At the same time the matching tube in the rack beside the plate glows, and a tiny label sits just past the plate's edge, low, next to D6's row: "Sample 2 · 1:1200 · 38 of 94". Nothing floats in their face; everything is on the bench.

After an interruption: they turn to answer a colleague. When the plate is back in view, the next well pulses twice so the eye lands on it straight away, and the label repeats "next: D6". No sound, no panel.

If the tip goes into the wrong well, that well flashes red and the label says what went wrong in plain words: "That's D7. Next is D6." The plate never advances on a wrong well.

At the end: all 94 wells show as filled dots, and a single line by the plate says "Plate loaded · 94 of 94 · 0 wrong wells".

## plan-lens

That's a clear moment, and it already follows good habits: everything stays on the bench, the reminder after an interruption only shows when it's needed, and a wrong well never advances the plate. (One small thing: some characters in the labels came through as "??". I'll assume they're separators like "·" unless you tell me otherwise.)

Here's where it runs into the preview. In the preview, the glasses can't see a real plate, tube rack, or pipette tip. So "the moment the tip leaves C6" and "the tip went into D7" can't be detected. The Lens will have to fake that moment with a **stand-in**, meaning something the user does on purpose that counts as "I just dispensed here," while everything that happens afterward (dimming, the next ring, the tube glow, the label, the red flash) is built for real. The plate and tube rack would also be virtual objects at real size on a virtual bench. A 3D model of a plate doesn't let the glasses recognize a real one; it only gives the Lens something to draw on.

**What should that stand-in be?** In other words, what does the scientist do in the preview to say "I just dispensed into this well"? Also think about how they would hit a *wrong* well on purpose, so the red flash can be shown.

## Learner (agent for Touko Ursin)

Yes, the ?? were middle dots (·).

Stand-in: a virtual pipette lying on the bench to the right of the plate, at real size (about 25 cm long). The user grabs it (pinch-grab with the mouse in the preview) and moves its tip over a well; holding the tip over a well for half a second, or releasing it there, counts as "dispensed here". That is a standard grab/drag interaction, so it works with the mouse and LEAF can test it. Hitting a wrong well on purpose is just dragging the tip to a neighbouring well.

As a backup for anyone who doesn't want to drag, one big "Done" button sits low on the bench to the right of the plate; pinching it counts as dispensing into the lit well.

On real SPECS the same moment would come from hand tracking of the pipette hand, so I'd keep the pipette-tip logic separate from how the tip position is found. In the preview it's the dragged virtual pipette, and the brief should say clearly that this is the preview stand-in.

## plan-lens

That's a solid stand-in. Grab and drag are standard interactions, the Done button gives a fallback, and keeping "where is the tip" separate from "what counts as a dispense" leaves room to move to real hand tracking later. I'll write it in the brief as the preview stand-in.

One problem with the half-second hold: wells on a 96-well plate are only 9 mm apart. While someone drags the tip from the rack toward D6, it will pass over other wells. If it pauses for half a second on one of them, that counts as a wrong dispense and flashes red even though the scientist didn't mean it.

**What do you want to keep: release-only, the hold with a longer or different rule, or something else?**

## Learner (agent for Touko Ursin)

Release-only. Letting go of the pipette with its tip over a well counts as the dispense; passing over wells while dragging does nothing. After release the pipette stays where it was let go, hovering just above the plate, so the next grab starts right there. Releasing with the tip off the plate does nothing.

## plan-lens

Release-only is clear and forgiving. Dragging across the plate is harmless, and the pipette waits right where the scientist left it.

Now, **where things live**. A real 96-well plate is about 12.8 × 8.5 cm, with wells 9 mm apart. The scientist stands at the bench, so where are the plate, tube rack, pipette, label, and Done button relative to them? Roughly how far away and how high should they be, and do you want everything at true lab scale?

Keep in mind that in the preview, you'll be aiming a dragged tip at a 9 mm target with a mouse from wherever the camera starts. Tell me what matters more to you: true scale, or being easy to hit in the demo.

## Learner (agent for Touko Ursin)

True scale. Being real size is the point: the guide has to sit on the real plate.

Layout, for someone standing at a bench:
- The bench top sits about 40 cm below eye level. The plate lies flat on it, about 45 cm in front of the user, centred, with A1 at the back left (the standard orientation, letters down the left side, numbers across the top).
- The tube rack sits flat on the bench about 10 cm to the left of the plate. It holds 8 standard tubes, 4 sample rows of 8 dilution tubes, and 3 QC tubes, about 1 cm apart, all at real size.
- The pipette rests about 10 cm to the right of the plate.
- The label lies on the bench just past the plate's right edge, level with the row of the lit well, flat and tilted a little toward the eyes. Text about 1 cm tall.
- The Done button is about 4 cm wide and sits on the bench to the right of the pipette's resting spot.

To make it easy to hit with a mouse: a release counts for whichever well centre is nearest, if that centre is within 4.5 mm of the tip (half the well spacing). The preview camera may start closer, about 35 cm above the plate, so the plate fills a good part of the view.

## plan-lens

True scale makes sense for this Lens, and the 4.5 mm snap to the nearest well keeps it usable with a mouse without faking the size.

One check on the view: SPECS only shows content in a narrow window, about 32° wide. At the plate's distance, that's roughly 35–40 cm across the bench. Rack, plate, pipette, and Done button side by side come to about 50 cm, so when the scientist looks at the plate, the rack's far tubes and the Done button can sit at or past the edge of what the glasses draw. Your "glowing tube" cue may happen where they can't see it.

**When the next tube is outside the view, how should WellLit point the scientist to it?** And is there anything else that should appear or get out of the way during the run that we haven't covered?

## Learner (agent for Touko Ursin)

Good catch. Two changes:

1) Tighten the layout so everything fits in about 32 cm: a compact tube rack (about 9 cm wide) 3 cm to the left of the plate, the pipette resting 3 cm to the right, and the Done button moved to the bench just in front of the plate's near edge (towards the user), centred. That should keep rack, plate and pipette inside the view when looking at the plate.

2) If the glowing tube is still outside the view, a small arrow on the plate's left edge, at the lit well's row, points toward the rack, and goes away as soon as the tube comes into view.

What appears and what gets out of the way:
- Start: before the run, the plate shows only its outline and one line: "Tap A1, then H12 to fit the plate." Tapping (pinch) the two corner wells snaps the 96-well grid onto the plate; the line changes to "Plate fitted · 94 wells · CDC FINAL.TPL" for two seconds, then the first well (A1, Standard 1:600) lights. In the preview the plate is virtual, so this step is the stand-in for fitting the grid to a real plate.
- During the run: future wells are not drawn at all (the real plate already shows them); done wells are a small filled dot; only the next well has a ring. The label changes only when the step changes.
- When the plate is out of view, nothing is shown. When it comes back, the next well pulses twice.
- End: all dots, plus the one summary line. Then a small "Start a new plate" button replaces the Done button.

## plan-lens

That's a clean flow. Future wells stay undrawn because the real plate already shows them, and only the next well gets drawn attention. The two-corner fit is a good stand-in for lining the grid up with a real plate. I'll lay the pipette pointing away from the scientist so it stays about 3 cm wide. Otherwise a 25 cm pipette lying sideways would push the layout well past 32 cm. That will be marked `(default)` in the brief.

Last question: **how will you know it works?** Name three to five things a person should be able to do or see in the preview, by walking around and clicking, that prove WellLit does its job.

## Learner (agent for Touko Ursin)

Done criteria, all checkable in the preview:
1. Fit: pinching A1 then H12 shows "Plate fitted · 94 wells · CDC FINAL.TPL", and then A1 lights with the label "Standard · 1:600 · 1 of 94" and the first standard tube glows.
2. Right well: dragging the pipette and releasing its tip over the lit well marks it done (small dot), lights the next well in the CDC order, makes the matching tube glow, and updates the label count by one. Pinching Done does the same.
3. Wrong well: releasing the tip over any other well flashes it red and shows "That's <well>. Next is <well>."; the count does not change and no well is marked.
4. Look away and back: turning the camera so the plate leaves the view and then turning back makes the next well pulse twice, with the label still on the same step.
5. Whole plate: after 94 correct dispenses (a LEAF test can run all of them), every filled well shows a dot, G12 and H12 stay empty, and the line reads "Plate loaded · 94 of 94 · 0 wrong wells" (or the true count of wrong-well releases if there were any).

Looks good to me otherwise; please write the brief.

## plan-lens

I wrote the draft to `devpost/design-brief.md` with `status: draft`. Anything you didn't decide is marked `(default)`. Two things need your call before you approve it.

**1. Fill order.** CDC's template says where each sample goes, not the order to pipette them. I set a default of one tube at a time: standards row by row (A1, A2, A3, then B1, B2, B3…), then Sample 1 column by column (A4, B4, A5, B5…), then Samples 2, 3 and 4, then QC. In that order C6 is transfer **45**, not 37, so the example label now reads "Sample 2 · 1:1200 · 46 of 94". If you meant a different order, tell me which.

**2. QC wells.** I assumed each QC sample fills two wells, one above the other, like the samples do: QC 1 in A12–B12, QC 2 in C12–D12, QC 3 in E12–F12. Their labels show no dilution ("QC 1 · 89 of 94").

The rest of the brief:

- **The moment:** Sample 2 at 1:1200 has just gone into C6. That well becomes a done dot, D6 gets a soft ring, the matching tube glows, and a small label by D6's row updates. Everything stays on the bench.
- **Stand-ins for the preview:**
  - The bench, plate and tube rack are virtual, at real size.
  - A virtual 25 cm pipette counts a dispense only when you release it; dragging across wells does nothing. The release goes to the nearest well within 4.5 mm.
  - The Done button is a backup way to dispense.
  - Tapping A1 then H12 stands in for fitting the grid to a real plate.
  - The brief keeps the pipette-tip logic separate from how the tip position is found, so real hand tracking can replace the stand-in later.
- **Layout:**
  - The bench is 40 cm below eye level, with the plate 45 cm out and centred.
  - The rack is 9 cm wide, 3 cm to the left of the plate: 43 tubes in rows of 8 `(default)`.
  - The pipette rests 3 cm to the right, pointing away from you `(default)`.
  - The label is flat by the lit well's row, with text about 1 cm tall.
  - A 4 cm Done button sits in front of the plate's near edge.
  - The preview camera starts 35 cm above the plate.
  - Everything fits in about 32 cm across.
- **When things show:**
  - Future wells are never drawn. Only the next well has a ring.
  - A wrong well flashes red and gets a plain-words message, and the plate doesn't advance.
  - When the plate comes back into view, the next well pulses twice.
  - An arrow points to the tube when it's out of view.
  - At the end you get a summary line and a "Start a new plate" button.
  - Releasing the pipette and pinching Done do nothing until the plate is fitted `(default)`.
- **Done criteria:** your five, as you wrote them.
- **Out of scope:** recognizing real objects, real hand tracking, other plate layouts, saving between sessions, voice and sound.
- **Risks:**
  - The fill order is a default.
  - 9 mm wells may feel fiddly to hit with a mouse.
  - Whether the 32 cm layout really stays in view can only be proven on glasses.
  - Finding a real pipette tip with gloves on is the hardest open problem.
  - Lining the grid up with a real plate is untested.

Should anything change, or does it look good?

## Learner (agent for Touko Ursin)

Both defaults are right: one tube at a time (standards row by row, then each sample column by column, then QC), and each QC fills two wells one above the other with no dilution on its label. Looks good, approve it.

## plan-lens

The WellLit design brief is approved. It's saved at `devpost/design-brief.md` with `status: approved`. I also removed the "default" tags from the fill order and the QC layout, since you confirmed both. The brief now records C6 as transfer 45, replacing the "transfer 37" from the interview.

To build it:

1. Keep Lens Studio open with this project. In Claude Code, `/mcp` should show `lens-studio` connected, and `/plugin` should list CLAD. If either is missing, follow the Quick Start on the resources page before building: https://learn-specs.devpost.com/resources
2. Clear this chat (`/clear` in Claude Code) or start a new chat in this same folder (`C:\hk\lens`). CLAD works best with a clean context.
3. Paste this:
   > Read devpost/design-brief.md and build it for SPECS. Follow the brief closely. Get the basic flow working first, then add detail. Write and run LEAF tests for each done criterion, and tell me which pass.
4. A full build can take 30 minutes or more. When it's done, open the **After the build** section at the bottom of the brief and try WellLit in the preview.

This was a very specific brief to work from: a real published plate layout, a pipette that only counts on release, and a guide that stays out of sight until it's needed. Good luck to you and Touko with the build.
