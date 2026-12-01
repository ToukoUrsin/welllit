// C1 Fit: pinch FitTargetA1 then FitTargetH12 with the real IK hand.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {createIKInteractor} from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar"
import {getMain, snap, fmt, log, ikTrigger, FIT_STATUS, sleep, nextFrame, waitUntil, findSceneObjectByName} from "./WellLitTestKit"

@component
export class WellLitC1FitScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    main.newPlate()
    await nextFrame()
    const s0 = snap(main)
    log("C1 start " + fmt(s0))
    expect(s0.phase).toBe("fitting")

    // Capture the state at the exact moment the fit lands (our listener runs after WellLitMain's).
    let atFit: string | null = null
    let atFitPhase: string | null = null
    let atFitUi: string | null = null
    let fitTime = -1
    main.plateView.onCornerTapped.add((id: string) => {
      if (id === "H12" && atFit === null) {
        const s = main.getState()
        atFit = s.statusText
        atFitPhase = s.phase
        atFitUi = main.statusLineUI.getText()
        fitTime = getTime()
      }
    })

    const ik = createIKInteractor()
    const howA1 = await ikTrigger(ik, "FitTargetA1")
    await waitUntil(() => findSceneObjectByName("FitTargetH12").enabled, 3000, () => "FitTargetH12 never enabled after A1 pinch")
    const howH12 = await ikTrigger(ik, "FitTargetH12")
    await waitUntil(() => atFit !== null, 3000, () => "H12 pinch never reached onCornerTapped; " + fmt(main.getState()))
    log(`C1 fit drivers: A1=${howA1}, H12=${howH12}`)
    log(`C1 at fit: phase=${atFitPhase} status="${atFit}" ui="${atFitUi}"`)
    expect(atFitPhase).toBe("fitted")
    expect(atFit).toBe(FIT_STATUS)
    expect(atFitUi).toBe(FIT_STATUS)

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
  }
}
