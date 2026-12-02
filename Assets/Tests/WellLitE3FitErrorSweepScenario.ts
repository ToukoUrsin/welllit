// E3 Fit-error sweep: how much error in the two fit taps (A1, H12) does WellLit tolerate?
// For each tap-error level sigma (mm) in 0.5, 1, 1.5, 2, 3: 40 fits. Each fit taps A1 and H12 at their TRUE well
// centres on the stand-in plate plus independent 2D Gaussian noise (std dev sigma per axis on the bench plane), through
// the real fit code: WellLitMain.tapWell(id, tapPos) -> WellLitState.tapCorner -> WellLitPlateGeometry.fitFromCorners.
// Then the tip is released at the TRUE centre of each of the 94 wells in fill order (the physical plate's wells, not
// the fitted grid), 1 cm above it, through releaseTipAt (the same release path and hit rule as e1/e2), with the lit
// well set per step by jumpToStepForTest. Counts correct / wrong well / miss, and per fit the fitted grid's worst
// well-centre error (mm) over the 94 wells. One combined row: fit sigma 1 mm plus tip sigma 1.5 mm on each release.
// Noise: Box-Muller over mulberry32, fixed seed 11, one stream in a fixed order:
//   level -> fit -> (A1: u1,u2) (H12: u1,u2) [-> combined row only: per release (u1,u2)].
// The plate is axis-aligned (column axis = world +X, row axis = world +Z), so noise is applied in world X/Z.
// A measurement, not a target: pass = every level sums to 40 x 94 = 3,760 and sigma 0.5 mm is >= 99% correct.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {TRANSFERS} from "../Scripts/WellLitPlateLayout"
import {getMain, log, sleep, nextFrame, waitUntil, fmt} from "./WellLitTestKit"

const SEED = 11
const FIT_SIGMAS_MM = [0.5, 1, 1.5, 2, 3]
const FITS = 40
const COMBINED = {fitMm: 1, tipMm: 1.5}

/** mulberry32: small, well-known 32-bit PRNG; returns floats in [0, 1). Same as e2. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

@component
export class WellLitE3FitErrorSweepScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const rand = mulberry32(SEED)
    const gauss2 = (): number[] => {
      const u1 = 1 - rand()
      const u2 = rand()
      const r = Math.sqrt(-2 * Math.log(u1))
      return [r * Math.cos(2 * Math.PI * u2), r * Math.sin(2 * Math.PI * u2)]
    }
    // True (physical stand-in plate) well centres -- independent of any fit.
    const trueWell = (id: string) => main.plateView.getDefaultWellWorldPosition(id)
    const fillIds = TRANSFERS.map((t) => t.wellId)
    log(`E3 driver: tapWell(id, tapPos) fit; releaseTipAt at TRUE well centres; lit well by jumpToStepForTest; seed=${SEED}`)

    // Skip the 2 s "Plate fitted" confirmation between the 240 fits (restored at the end).
    const confirm0 = main.fitConfirmSeconds
    main.fitConfirmSeconds = 0.01

    const fitOnce = async (sigmaMm: number): Promise<number> => {
      const sc = sigmaMm / 10
      const ga = gauss2()
      const gh = gauss2()
      main.newPlate()
      const a1 = trueWell("A1")
      const h12 = trueWell("H12")
      main.tapWell("A1", new vec3(a1.x + ga[0] * sc, a1.y, a1.z + ga[1] * sc))
      main.tapWell("H12", new vec3(h12.x + gh[0] * sc, h12.y, h12.z + gh[1] * sc))
      await waitUntil(() => main.getState().phase === "running", 3000, () => fmt(main.getState()))
      // Worst fitted-grid well-centre error over the 94 filled wells (horizontal), mm.
      let worst = 0
      for (const id of fillIds) {
        const f = main.getWellWorldPosition(id)
        const t = trueWell(id)
        worst = Math.max(worst, 10 * Math.sqrt((f.x - t.x) * (f.x - t.x) + (f.z - t.z) * (f.z - t.z)))
      }
      return worst
    }

    const runLevel = async (key: string, fitMm: number, tipMm: number) => {
      const c = [0, 0, 0]
      const worsts: number[] = []
      const tc = tipMm / 10
      for (let f = 0; f < FITS; f++) {
        worsts.push(await fitOnce(fitMm))
        for (let i = 0; i < fillIds.length; i++) {
          const id = fillIds[i]
          main.jumpToStepForTest(i)
          if (main.getState().nextWell !== id) throw new Error(`jumpToStepForTest(${i}) did not light ${id}`)
          const t = trueWell(id)
          let x = t.x
          let z = t.z
          if (tipMm > 0) {
            const g = gauss2()
            x += g[0] * tc
            z += g[1] * tc
          }
          const r = main.releaseTipAt(new vec3(x, t.y + 1, z))
          if (r === "correct") c[0]++
          else if (r === "wrong") c[1]++
          else c[2]++
        }
        if (f % 4 === 3) await nextFrame()
      }
      const mean = worsts.reduce((a, b) => a + b, 0) / worsts.length
      const max = Math.max(...worsts)
      const row = {counts: c, gridWorstMm: {mean: Math.round(mean * 100) / 100, max: Math.round(max * 100) / 100}}
      log(`E3 ${key}: correct=${c[0]} wrong=${c[1]} miss=${c[2]} (${(100 * c[0] / 3760).toFixed(1)}% / ` +
        `${(100 * c[1] / 3760).toFixed(2)}% / ${(100 * c[2] / 3760).toFixed(1)}%) grid worst-well error mean ` +
        `${row.gridWorstMm.mean} mm, max ${row.gridWorstMm.max} mm`)
      return row
    }

    const perLevel: {[k: string]: any} = {}
    try {
      for (const s of FIT_SIGMAS_MM) perLevel["fit" + s] = await runLevel(`fit sigma=${s}mm`, s, 0)
      perLevel[`fit${COMBINED.fitMm}+tip${COMBINED.tipMm}`] =
        await runLevel(`fit sigma=${COMBINED.fitMm}mm + tip sigma=${COMBINED.tipMm}mm`, COMBINED.fitMm, COMBINED.tipMm)
    } finally {
      main.fitConfirmSeconds = confirm0
    }
    log("E3 RESULT " + JSON.stringify({seed: SEED, fits: FITS, releasesPerLevel: FITS * fillIds.length, perLevel: perLevel}))

    for (const k of Object.keys(perLevel)) {
      const c = perLevel[k].counts
      expect(c[0] + c[1] + c[2]).toBe(FITS * fillIds.length)
    }
    expect(perLevel["fit0.5"].counts[0] >= 0.99 * 3760).toBe(true)
  }
}
