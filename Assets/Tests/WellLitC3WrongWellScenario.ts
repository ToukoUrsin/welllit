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
    const r = main.releaseTipAt(aboveWell(main, "D7"))
    await nextFrame()
    const s1 = snap(main)
    const wrongRing = (main.plateView as any).wrongRing as SceneObject
    const flashOn = wrongRing ? wrongRing.enabled : null
    log(`C3 release@D7 -> ${r} ${fmt(s1)} labelUI="${main.stepLabelUI.getText()}" wrongRingEnabled=${flashOn} dots=${main.plateView.getDoneDotCount()}`)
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
    log(`C3 after 1s wrongRingEnabled=${wrongRing ? wrongRing.enabled : null}`)
    expect(wrongRing.enabled).toBe(false)
  }
}
