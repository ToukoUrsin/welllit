// C5 Whole plate: 94 pipette releases at the lit well (WellLitMain.releaseTipAt) with exactly one
// wrong release mid-run, fill-order spot checks, completion line, and controls swap.
// Parameter paced=true (default false): from the brief's start view, one release every 0.12-0.15 s (the whole plate in about
// 15-20 s) and about 1 s on the one wrong release, so a screen recording can follow it in real time.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {getMain, snap, fmt, log, fitViaApi, aboveWell, sleep, nextFrame, findSceneObjectByName, SEP, startView} from "./WellLitTestKit"

/** Paced: one release every PACE_S seconds at most (frame time included), so 94 wells take about 15 s. */
const PACE_S = 0.12
const WRONG_PAUSE_MS = 1000

@component
export class WellLitC5WholePlateScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const paced = !!config && config.get("paced") === "true"
    await sleep(1500)
    const main = getMain()
    const restore = paced ? startView(main) : () => {}
    try {
      await this.fill(main, paced)
    } finally {
      restore()
    }
  }

  private async fill(main: any, paced: boolean): Promise<void> {
    const t0 = getTime()
    await fitViaApi(main)
    if (paced) await sleep(600)
    const s0 = snap(main)
    expect(s0.stepIndex).toBe(0)
    expect(s0.wrongCount).toBe(0)

    let lastT = getTime()
    let dispenses = 0
    let wrongs = 0
    while (main.getState().phase === "running") {
      const s = snap(main)
      // Fill-order spot checks (by number of correct dispenses so far).
      if (dispenses === 44) {
        log("C5 after 44: " + fmt(s))
        expect(s.nextWell).toBe("C6")
        expect(s.labelText).toBe("C6" + SEP + "Sample 2" + SEP + "1:1200" + SEP + "45 of 94")
      }
      if (dispenses === 45) {
        expect(s.nextWell).toBe("D6")
        expect(s.labelText).toBe("D6" + SEP + "Sample 2" + SEP + "1:1200" + SEP + "46 of 94")
      }
      if (dispenses === 88) {
        log("C5 after 88: " + fmt(s))
        expect(s.nextWell).toBe("A12")
        expect(s.labelText).toBe("A12" + SEP + "QC 1" + SEP + "89 of 94")
      }
      if (dispenses === 50 && wrongs === 0) {
        const rw = main.releaseTipAt(aboveWell(main, "H12"))
        await nextFrame()
        log("C5 mid-run wrong release at H12 -> " + rw)
        expect(rw).toBe("wrong")
        wrongs++
        if (paced) {
          await sleep(WRONG_PAUSE_MS)
          lastT = getTime()
        }
        continue
      }
      const r = main.releaseTipAt(aboveWell(main, s.nextWell as string))
      if (r !== "correct") throw new Error(`dispense #${dispenses + 1} at ${s.nextWell} returned ${r}: ${fmt(main.getState())}`)
      dispenses++
      await nextFrame()
      if (paced) {
        while (getTime() - lastT < PACE_S) await nextFrame()
        lastT = getTime()
      }
      if (dispenses > 200) throw new Error("runaway loop")
    }
    await sleep(300)

    const sEnd = snap(main)
    const doneHost = findSceneObjectByName("DoneButtonHost")
    const newHost = findSceneObjectByName("NewPlateButtonHost")
    log(`C5 paced=${paced} fill took ${(getTime() - t0).toFixed(1)} s incl. fit`)
    log(`C5 end dispenses=${dispenses} wrongs=${wrongs} ${fmt(sEnd)} statusUI="${main.statusLineUI.getText()}" dots=${main.plateView.getDoneDotCount()} done.enabled=${doneHost.enabled} newPlate.enabled=${newHost.enabled}`)
    expect(dispenses).toBe(94)
    expect(sEnd.phase).toBe("complete")
    expect(sEnd.doneWells.length).toBe(94)
    expect(sEnd.doneWells.indexOf("G12")).toBe(-1)
    expect(sEnd.doneWells.indexOf("H12")).toBe(-1)
    expect(main.plateView.getDoneDotCount()).toBe(94)
    expect(sEnd.wrongCount).toBe(1)
    expect(sEnd.statusText).toBe("Plate loaded" + SEP + "94 of 94" + SEP + "1 wrong well")
    expect(main.statusLineUI.getText()).toBe("Plate loaded" + SEP + "94 of 94" + SEP + "1 wrong well")
    expect(sEnd.nextWell).toBeNull()
    expect(newHost.enabled).toBe(true)
    expect(doneHost.enabled).toBe(false)

    // Every one of the 94 dot-filled wells is unique and on the plate (A1..H12 minus G12/H12).
    const uniq: {[k: string]: boolean} = {}
    for (const w of sEnd.doneWells) uniq[w] = true
    expect(Object.keys(uniq).length).toBe(94)
  }
}
