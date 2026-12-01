// C2 Right well: release the tip over the lit well (pipette release path), pinch Done (real IK),
// hit-radius edges (0.4 cm counts, 0.6 cm does not), tube glow advance to tube 1 at B1.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {createIKInteractor} from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar"
import {
  getMain, snap, fmt, log, ikTrigger, fitViaApi, aboveWell, colAxis, rowAxis, sameList,
  sleep, nextFrame,
} from "./WellLitTestKit"

@component
export class WellLitC2RightWellScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await fitViaApi(main)

    // --- 1. Release over the lit well A1 (WellLitMain.releaseTipAt -> PreviewPipette.simulateRelease -> onRelease -> dispenseAt)
    const s0 = snap(main)
    const dots0 = main.plateView.getDoneDotCount()
    expect(s0.nextWell).toBe("A1")
    const r1 = main.releaseTipAt(aboveWell(main, "A1"))
    await nextFrame()
    const s1 = snap(main)
    log(`C2 release@A1 -> ${r1} ${fmt(s1)} dots=${main.plateView.getDoneDotCount()}`)
    expect(r1).toBe("correct")
    expect(s1.doneWells.indexOf("A1") >= 0).toBe(true)
    expect(s1.doneWells.length).toBe(s0.doneWells.length + 1)
    expect(main.plateView.getDoneDotCount()).toBe(dots0 + 1)
    expect(s1.stepIndex).toBe(s0.stepIndex + 1)
    expect(s1.nextWell).toBe("A2")
    expect(s1.tubeGlowIndex).toBe(0)
    expect(s1.labelText).toBe("A2 · Standard · 1:600 · 2 of 94")
    expect(main.stepLabelUI.getText()).toBe("A2 · Standard · 1:600 · 2 of 94")

    // --- 2. Pinch the real Done button with the IK hand.
    const ik = createIKInteractor()
    const howDone = await ikTrigger(ik, "DoneButtonHost")
    await sleep(300)
    const s2 = snap(main)
    log(`C2 Done (${howDone}) ${fmt(s2)} dots=${main.plateView.getDoneDotCount()}`)
    expect(s2.doneWells.indexOf("A2") >= 0).toBe(true)
    expect(s2.doneWells.length).toBe(s1.doneWells.length + 1)
    expect(main.plateView.getDoneDotCount()).toBe(dots0 + 2)
    expect(s2.nextWell).toBe("A3")
    expect(s2.tubeGlowIndex).toBe(0)
    expect(s2.labelText).toBe("A3 · Standard · 1:600 · 3 of 94")
    expect(s2.wrongCount).toBe(s0.wrongCount)

    // --- 3. 0.4 cm off-centre of the lit well (A3) still counts -> next is B1 (1:1200, tube 1).
    const off04 = aboveWell(main, "A3").add(colAxis(main).uniformScale(0.4))
    const r3 = main.releaseTipAt(off04)
    await nextFrame()
    const s3 = snap(main)
    log(`C2 release 0.4cm off A3 -> ${r3} ${fmt(s3)}`)
    expect(r3).toBe("correct")
    expect(s3.doneWells.indexOf("A3") >= 0).toBe(true)
    expect(s3.nextWell).toBe("B1")
    expect(s3.tubeGlowIndex).toBe(1)
    expect(s3.labelText).toBe("B1 · Standard · 1:1200 · 4 of 94")

    // --- 4a. 0.6 cm off B1 diagonally: outside the 0.45 cm radius of every well -> not counted.
    const diag = colAxis(main).add(rowAxis(main)).normalize()
    const r4a = main.releaseTipAt(aboveWell(main, "B1").add(diag.uniformScale(0.6)))
    await nextFrame()
    const s4a = snap(main)
    log(`C2 release 0.6cm diag off B1 -> ${r4a} ${fmt(s4a)}`)
    expect(r4a === "correct").toBe(false)
    expect(sameList(s4a.doneWells, s3.doneWells)).toBe(true)
    expect(s4a.stepIndex).toBe(s3.stepIndex)
    expect(s4a.nextWell).toBe("B1")

    // --- 4b. 0.6 cm off B1 along the column axis: closer to B2 (0.3 cm) -> not counted as B1.
    const r4b = main.releaseTipAt(aboveWell(main, "B1").add(colAxis(main).uniformScale(0.6)))
    await nextFrame()
    const s4b = snap(main)
    log(`C2 release 0.6cm col-axis off B1 -> ${r4b} ${fmt(s4b)}`)
    expect(r4b === "correct").toBe(false)
    expect(sameList(s4b.doneWells, s3.doneWells)).toBe(true)
    expect(s4b.stepIndex).toBe(s3.stepIndex)
    expect(s4b.nextWell).toBe("B1")
    expect(s4b.tubeGlowIndex).toBe(1)
  }
}
