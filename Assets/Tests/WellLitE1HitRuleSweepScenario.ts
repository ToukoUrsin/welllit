// E1 Hit-rule sweep: for every one of the 94 wells in fill order, make it the lit well
// (WellLitMain.jumpToStepForTest) and release the tip at the centre, 2 mm and 4 mm off in 8 directions,
// and 6 mm off in the 4 diagonals. Driver: WellLitMain.releaseTipAt = PreviewPipette.moveTipTo +
// simulateRelease (the TipSource release path), not the IK hand.
// Expect: every centre / 2 mm / 4 mm release counts correct (4.5 mm rule); no 6 mm diagonal counts correct.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {TRANSFERS} from "../Scripts/WellLitPlateLayout"
import {getMain, log, fitViaApi, aboveWell, colAxis, rowAxis, sleep, nextFrame} from "./WellLitTestKit"

type Ring = "centre" | "r2" | "r4" | "d6"

@component
export class WellLitE1HitRuleSweepScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await fitViaApi(main)
    log("E1 driver: releaseTipAt (moveTipTo + simulateRelease); lit well set by jumpToStepForTest")

    const cx = colAxis(main)
    const rz = rowAxis(main)
    const dir = (deg: number): vec3 => {
      const a = (deg * Math.PI) / 180
      return cx.uniformScale(Math.cos(a)).add(rz.uniformScale(Math.sin(a)))
    }
    const all8 = [0, 45, 90, 135, 180, 225, 270, 315]
    const diag4 = [45, 135, 225, 315]
    const shots: {ring: Ring; offset: vec3}[] = [{ring: "centre", offset: vec3.zero()}]
    for (const d of all8) shots.push({ring: "r2", offset: dir(d).uniformScale(0.2)})
    for (const d of all8) shots.push({ring: "r4", offset: dir(d).uniformScale(0.4)})
    for (const d of diag4) shots.push({ring: "d6", offset: dir(d).uniformScale(0.6)})

    const counts: {[k: string]: number[]} = {centre: [0, 0, 0], r2: [0, 0, 0], r4: [0, 0, 0], d6: [0, 0, 0]}
    const wrongNames: {[k: string]: string[]} = {centre: [], r2: [], r4: [], d6: []}
    const failures: string[] = []
    // Plate state: jumpToStepForTest(i) resets the plate to "transfers 1..i done" before every release,
    // so the done dots, the done set and the label counter agree (dots == counter - 1) at every well.
    let stateMatches = 0
    const stateMismatches: string[] = []

    for (let i = 0; i < TRANSFERS.length; i++) {
      const well = TRANSFERS[i].wellId
      for (const shot of shots) {
        main.jumpToStepForTest(i)
        const lit = main.getState().nextWell
        if (lit !== well) throw new Error(`jumpToStepForTest(${i}) lit ${lit}, expected ${well}`)
        const r = main.releaseTipAt(aboveWell(main, well).add(shot.offset))
        const c = counts[shot.ring]
        if (r === "correct") c[0]++
        else if (r === "wrong") {
          c[1]++
          const n = main.getState().lastWrongWell
          if (n && wrongNames[shot.ring].length < 12) wrongNames[shot.ring].push(well + "->" + n)
        } else c[2]++
        const shouldCount = shot.ring !== "d6"
        if ((r === "correct") !== shouldCount && failures.length < 10) failures.push(`${well} ${shot.ring} ${shot.offset} -> ${r}`)
      }
      // After the well's last shot (a 6 mm miss): dots == done wells == steps taken == counter - 1.
      const st = main.getState()
      const dots = main.plateView.getDoneDotCount()
      const counterN = parseInt((st.labelText.match(/(\d+) of 94/) || ["", "-1"])[1], 10)
      if (dots === st.doneWells.length && st.stepIndex === dots && counterN === dots + 1) stateMatches++
      else if (stateMismatches.length < 5) stateMismatches.push(`${well}: dots=${dots} done=${st.doneWells.length} step=${st.stepIndex} counter=${counterN}`)
      if (i % 8 === 7) await nextFrame()
    }
    for (const k of ["r2", "r4", "d6"]) {
      if (wrongNames[k].length > 0) log(`E1 ${k} wrong neighbours (first ${wrongNames[k].length}): ${wrongNames[k].join(", ")}`)
    }
    if (failures.length > 0) log("E1 unexpected: " + failures.join("; "))
    if (stateMismatches.length > 0) log("E1 plate/counter mismatches: " + stateMismatches.join("; "))
    log("E1 RESULT " + JSON.stringify({centre: counts.centre, r2: counts.r2, r4: counts.r4, d6: counts.d6}) +
      ` plateState=reset-per-well (transfers 1..i marked done before each release; dots == counter-1) dotsMatchCounter=${stateMatches}/94`)

    expect(counts.centre[0]).toBe(94)
    expect(counts.r2[0]).toBe(94 * 8)
    expect(counts.r4[0]).toBe(94 * 8)
    expect(counts.d6[0]).toBe(0)
    expect(stateMatches).toBe(94)
  }
}
