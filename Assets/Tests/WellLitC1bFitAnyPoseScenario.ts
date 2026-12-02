// C1b Fit at any plate pose. For three stand-in plate poses (yaw / X / Z: 0/0/0, 8/0/+2, -15/-3/+2), Interaction Kit's
// real MouseInteractor clicks the plate top at the plate's TRUE A1 and H12 well centres (from the brief's start view).
// Checks the fitted grid: worst well-centre error over the 94 filled wells < 0.3 mm, and releases at the TRUE centres of
// A1 (lit after the fit), D6 and H11 (lit with jumpToStepForTest) count as correct.
// Then one more fit per pose with the two clicks 1.5 mm off in opposite directions (A1 +1.5 mm and H12 -1.5 mm,
// perpendicular to the A1->H12 diagonal, which turns the fitted grid): reports the worst well error and those releases.
// Needs __leaf__disable_user_input=false (real mouse input), like the F scenarios.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {TRANSFERS} from "../Scripts/WellLitPlateLayout"
import {getMain, log, fmt, sleep, nextFrame, waitUntil, startView, mouseClickAt} from "./WellLitTestKit"

const POSES = [
  {yaw: 0, x: 0, z: 0},
  {yaw: 8, x: 0, z: 2},
  {yaw: -15, x: -3, z: 2},
]
const OFF_CM = 0.15

@component
export class WellLitC1bFitAnyPoseScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const pv = main.plateView
    const restoreCam = startView(main)
    const pose0 = {yaw: pv.standInYawDeg, x: pv.standInOffsetXCm, z: pv.standInOffsetZCm}
    const confirm0 = main.fitConfirmSeconds
    main.fitConfirmSeconds = 0.2
    const fillIds = TRANSFERS.map((t) => t.wellId)
    const trueW = (id: string) => pv.getDefaultWellWorldPosition(id)
    let taps = 0
    pv.onPlateTapped.add(() => taps++)

    const fit = async (a1Click: vec3, h12Click: vec3): Promise<number> => {
      main.newPlate()
      await nextFrame()
      const t0 = taps
      await mouseClickAt(main, a1Click)
      await waitUntil(() => taps > t0, 2000, () => "A1 click never reached the plate; " + fmt(main.getState()))
      await mouseClickAt(main, h12Click)
      await waitUntil(() => main.getState().phase === "running", 4000, () => "fit never landed; " + fmt(main.getState()))
      let worst = 0
      for (const id of fillIds) {
        const f = main.getWellWorldPosition(id)
        const t = trueW(id)
        worst = Math.max(worst, 10 * Math.sqrt((f.x - t.x) * (f.x - t.x) + (f.z - t.z) * (f.z - t.z)))
      }
      return Math.round(worst * 1000) / 1000
    }
    const releases = (): string[] => {
      const out: string[] = []
      for (const id of ["A1", "D6", "H11"]) {
        main.jumpToStepForTest(fillIds.indexOf(id))
        const lit = main.getState().nextWell
        const r = main.releaseTipAt(trueW(id).add(new vec3(0, 1, 0)))
        out.push(`${id}:${lit === id ? "" : "lit=" + lit + ","}${r}`)
      }
      return out
    }

    const rows: any[] = []
    try {
      for (const p of POSES) {
        pv.setStandInPose(p.yaw, p.x, p.z)
        await nextFrame()
        const a1 = trueW("A1")
        const h12 = trueW("H12")
        // Exact clicks at the true corners.
        const worst = await fit(a1, h12)
        expect(main.getState().nextWell).toBe("A1")
        const rel = releases()
        // Clicks 1.5 mm off in opposite directions, perpendicular to the A1->H12 diagonal (in the bench plane).
        const d = h12.sub(a1)
        const n = new vec3(-d.z, 0, d.x).normalize().uniformScale(OFF_CM)
        const worstOff = await fit(a1.add(n), h12.sub(n))
        const relOff = releases()
        const row = {pose: `yaw ${p.yaw} / x ${p.x} / z ${p.z}`, worstMm: worst, releases: rel,
          off1_5mm: {worstMm: worstOff, releases: relOff}}
        rows.push(row)
        log("C1b " + JSON.stringify(row))
        expect(worst < 0.3).toBe(true)
        for (const r of rel) expect(r.indexOf(":correct") > 0).toBe(true)
      }
    } finally {
      main.fitConfirmSeconds = confirm0
      pv.setStandInPose(pose0.yaw, pose0.x, pose0.z)
      restoreCam()
    }
    log("C1b RESULT " + JSON.stringify(rows))
  }
}
