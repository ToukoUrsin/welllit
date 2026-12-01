// C4b Look away and back, driven by REALLY turning the Preview camera (MovePreviewCamera on the
// panel LEAF runs in, operated externally once this scenario logs "C4CAM ready"). No visibility
// override is used: WellLitMain's own per-frame frustum test must see the plate leave and return.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {getMain, snap, fmt, log, fitViaApi, aboveWell, sleep, waitUntil} from "./WellLitTestKit"

@component
export class WellLitC4bCameraTurnScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    main.setPlateVisibleOverride(null)
    await fitViaApi(main)
    expect(main.releaseTipAt(aboveWell(main, "A1"))).toBe("correct")
    await sleep(300)
    const s0 = snap(main)
    expect(s0.plateVisible).toBe(true)
    log("C4CAM ready " + fmt(s0))

    await waitUntil(() => !main.getState().plateVisible, 120000, () => "plate never left view: " + fmt(main.getState()))
    const sAway = snap(main)
    const camRot = main.camera.getSceneObject().getTransform().getWorldRotation()
    log(`C4CAM away ${fmt(sAway)} camRot=${camRot} labelUIVisible=${main.stepLabelUI.getSceneObject().enabled}`)
    expect(sAway.pulseCount).toBe(s0.pulseCount)
    expect(sAway.stepIndex).toBe(s0.stepIndex)

    await waitUntil(() => main.getState().plateVisible, 120000, () => "plate never came back: " + fmt(main.getState()))
    await sleep(100)
    const s1 = snap(main)
    log(`C4CAM back ${fmt(s1)} labelUI="${main.stepLabelUI.getText()}"`)
    expect(s1.pulseCount).toBe(s0.pulseCount + 2)
    expect(s1.labelText).toBe("A2 · Standard · 1:600 · 2 of 94")
    expect(main.stepLabelUI.getText()).toBe("A2 · Standard · 1:600 · 2 of 94")
    expect(s1.stepIndex).toBe(s0.stepIndex)
    expect(s1.nextWell).toBe("A2")
    expect(s1.doneWells.length).toBe(s0.doneWells.length)
  }
}
