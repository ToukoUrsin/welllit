// C1 Fit: tap the plate top at A1, then at H12, with Interaction Kit's real MouseInteractor (the fit uses where the
// taps land). From the brief's start view, the mouse clicks the stand-in plate's true A1 and H12 well centres; IK
// raycasts the plate's tap surface and WellLitMain fits from the two hit points. Checks the fit line for 2 s, then
// A1 lit with the first label and the first tube glowing, and that the fitted A1/H12 sit on the true wells.
// (The IK hand can't be aimed at a chosen point on one large surface -- LEAF's IK trigger aims at an interactable's
// own position -- so this uses the mouse, Interaction Kit's other real input path. Needs __leaf__disable_user_input=false.)
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {getMain, snap, fmt, log, FIT_STATUS, sleep, nextFrame, waitUntil, startView, mouseClickAt} from "./WellLitTestKit"

@component
export class WellLitC1FitScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const restore = startView(main)
    try {
      main.newPlate()
      await nextFrame()
      await nextFrame()
      const s0 = snap(main)
      log("C1 start " + fmt(s0))
      expect(s0.phase).toBe("fitting")
      expect(main.plateView.isTapSurfaceActive()).toBe(true)

      // Capture the state at the exact moment the fit lands (our listener runs after WellLitMain's).
      let atFit: string | null = null
      let atFitPhase: string | null = null
      let atFitUi: string | null = null
      let fitTime = -1
      const hits: string[] = []
      main.plateView.onPlateTapped.add((p: vec3) => {
        hits.push(p.toString())
        const s = main.getState()
        if (s.phase === "fitted" && atFit === null) {
          atFit = s.statusText
          atFitPhase = s.phase
          atFitUi = main.statusLineUI.getText()
          fitTime = getTime()
        }
      })

      const trueA1 = main.plateView.getDefaultWellWorldPosition("A1")
      const trueH12 = main.plateView.getDefaultWellWorldPosition("H12")
      await mouseClickAt(main, trueA1)
      await waitUntil(() => hits.length >= 1, 3000, () => "A1 click never reached the plate tap surface; " + fmt(main.getState()))
      await mouseClickAt(main, trueH12)
      await waitUntil(() => atFit !== null, 3000, () => "H12 click never fitted the plate; " + fmt(main.getState()))
      log(`C1 fit driver: IK MouseInteractor clicks on the plate top; hits=[${hits.join(" | ")}]`)
      log(`C1 at fit: phase=${atFitPhase} status="${atFit}" ui="${atFitUi}"`)
      expect(atFitPhase).toBe("fitted")
      expect(atFit).toBe(FIT_STATUS)
      expect(atFitUi).toBe(FIT_STATUS)
      expect(main.plateView.isTapSurfaceActive()).toBe(false)

      // The fitted corners sit on the true wells (the clicks were at the true centres).
      const errMm = (id: string) => {
        const f = main.getWellWorldPosition(id)
        const t = main.plateView.getDefaultWellWorldPosition(id)
        return 10 * Math.sqrt((f.x - t.x) * (f.x - t.x) + (f.z - t.z) * (f.z - t.z))
      }
      const eA1 = errMm("A1")
      const eH12 = errMm("H12")
      log(`C1 fitted A1 off true by ${eA1.toFixed(3)} mm, H12 by ${eH12.toFixed(3)} mm`)
      expect(eA1 < 0.3).toBe(true)
      expect(eH12 < 0.3).toBe(true)

      // Status stays up for fitConfirmSeconds (2 s) then the run starts.
      await waitUntil(() => main.getState().phase === "running", 4000, () => fmt(main.getState()))
      const elapsed = getTime() - fitTime
      log("C1 fitted->running after " + elapsed.toFixed(2) + " s")
      expect(elapsed).toBeGreaterThan(1.8)
      await sleep(200)
      const s = snap(main)
      log("C1 running " + fmt(s) + " labelUI=" + main.stepLabelUI.getText())
      expect(s.nextWell).toBe("A1")
      expect(s.labelText).toBe("A1 · Standard · 1:600 · 1 of 94")
      expect(main.stepLabelUI.getText()).toBe("A1 · Standard · 1:600 · 1 of 94")
      expect(s.tubeGlowIndex).toBe(0)
      expect(s.stepIndex).toBe(0)
      expect(s.doneWells.length).toBe(0)
    } finally {
      restore()
    }
  }
}
