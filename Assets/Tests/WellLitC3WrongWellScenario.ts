// C3 Wrong well: release the tip over a non-lit well (D7) -> 'wrong', red flash, "That's D7. Next is <next>."
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {getMain, snap, fmt, log, fitViaApi, aboveWell, sameList, sleep, nextFrame} from "./WellLitTestKit"

@component
export class WellLitC3WrongWellScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await fitViaApi(main)
    // Advance one step so "next" is not the initial well.
    expect(main.releaseTipAt(aboveWell(main, "A1"))).toBe("correct")
    await nextFrame()

    const s0 = snap(main)
    const dots0 = main.plateView.getDoneDotCount()
    expect(s0.nextWell).toBe("A2")
    const tIdle = getTime()
    await nextFrame()
    await nextFrame()
    log(`C3 two idle frames took ${(getTime() - tIdle).toFixed(3)}s`)
    const tRel = getTime()
    const r = main.releaseTipAt(aboveWell(main, "D7"))
    const flashAtRelease = main.plateView.isWrongFlashing()
    await nextFrame()
    log(`C3 frame after release took ${(getTime() - tRel).toFixed(3)}s; flashing at release=${flashAtRelease}`)
    const s1 = snap(main)
    const wrongRing = (main.plateView as any).wrongRing as SceneObject
    // Assert the flash started at the release (synchronous). Sampling a frame later depends on frame time:
    // the preview can run at ~3 fps, and one slow frame then outlasts the 0.6 s flash.
    const flashOn = flashAtRelease
    log(`C3 release@D7 -> ${r} ${fmt(s1)} labelUI="${main.stepLabelUI.getText()}" flashing=${flashOn} dots=${main.plateView.getDoneDotCount()}`)
    expect(r).toBe("wrong")
    expect(s1.labelText).toBe("That's D7. Next is A2.")
    expect(main.stepLabelUI.getText()).toBe("That's D7. Next is A2.")
    expect(s1.stepIndex).toBe(s0.stepIndex)
    expect(s1.nextWell).toBe("A2")
    expect(sameList(s1.doneWells, s0.doneWells)).toBe(true)
    expect(main.plateView.getDoneDotCount()).toBe(dots0)
    expect(s1.wrongCount).toBe(s0.wrongCount + 1)
    expect(s1.lastWrongWell).toBe("D7")
    expect(flashOn).toBe(true)
    expect(s1.tubeGlowIndex).toBe(s0.tubeGlowIndex)

    // The flash is transient (wrongFlashSeconds = 0.6).
    await sleep(1000)
    log(`C3 after 1s flashing=${main.plateView.isWrongFlashing()} wrongRingEnabled=${wrongRing ? wrongRing.enabled : null}`)
    expect(main.plateView.isWrongFlashing()).toBe(false)
    expect(wrongRing.enabled).toBe(false)
  }
}
