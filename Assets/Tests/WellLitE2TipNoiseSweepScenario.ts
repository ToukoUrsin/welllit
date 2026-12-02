// E2 Tip-noise sweep: how accurate must tip tracking be for the 4.5 mm hit rule at a 9 mm well pitch?
// For each tracking-error level sigma (mm) and each of the 94 fill steps (lit well set by
// WellLitMain.jumpToStepForTest, which resets the plate state per well exactly as e1 does), 20 releases are
// aimed at the lit well's centre plus 2D Gaussian noise on the bench plane (std dev sigma per axis, along
// the plate's column and row axes). Noise: Box-Muller over a mulberry32 PRNG with fixed seed 7, one stream
// in a fixed order (sigma -> step -> release -> (u1, u2)), so the run is reproducible.
// Driver: WellLitMain.releaseTipAt = PreviewPipette.moveTipTo + simulateRelease -- the same release path,
// hit rule (WellLitPlateGeometry.nearestWell) and state code as e1; nothing is re-implemented here.
// It is a measurement, not a target: pass = every sigma sums to 1,880 releases and sigma 1 mm >= 99% correct.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {TRANSFERS} from "../Scripts/WellLitPlateLayout"
import {getMain, log, fitViaApi, aboveWell, colAxis, rowAxis, sleep, nextFrame} from "./WellLitTestKit"

const SEED = 7
const SIGMAS_MM = [1, 1.5, 2, 2.5, 3, 4]
const RELEASES_PER_STEP = 20

/** mulberry32: small, well-known 32-bit PRNG; returns floats in [0, 1). */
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
export class WellLitE2TipNoiseSweepScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await fitViaApi(main)
    log(`E2 driver: releaseTipAt (moveTipTo + simulateRelease); lit well set by jumpToStepForTest; seed=${SEED}`)

    const cx = colAxis(main)
    const rz = rowAxis(main)
    const rand = mulberry32(SEED)
    // Box-Muller: two independent standard normals from two uniforms (u1 in (0,1]).
    const gauss2 = (): number[] => {
      const u1 = 1 - rand()
      const u2 = rand()
      const r = Math.sqrt(-2 * Math.log(u1))
      return [r * Math.cos(2 * Math.PI * u2), r * Math.sin(2 * Math.PI * u2)]
    }

    const perSigma: {[k: string]: number[]} = {}
    for (const sigmaMm of SIGMAS_MM) {
      const sigmaCm = sigmaMm / 10
      const c = [0, 0, 0]
      for (let i = 0; i < TRANSFERS.length; i++) {
        const well = TRANSFERS[i].wellId
        for (let k = 0; k < RELEASES_PER_STEP; k++) {
          const g = gauss2()
          main.jumpToStepForTest(i)
          if (main.getState().nextWell !== well) throw new Error(`jumpToStepForTest(${i}) did not light ${well}`)
          const offset = cx.uniformScale(g[0] * sigmaCm).add(rz.uniformScale(g[1] * sigmaCm))
          const r = main.releaseTipAt(aboveWell(main, well).add(offset))
          if (r === "correct") c[0]++
          else if (r === "wrong") c[1]++
          else c[2]++
        }
        if (i % 8 === 7) await nextFrame()
      }
      perSigma[String(sigmaMm)] = c
      log(`E2 sigma=${sigmaMm}mm correct=${c[0]} wrong=${c[1]} miss=${c[2]} ` +
        `(${(100 * c[0] / 1880).toFixed(1)}% / ${(100 * c[1] / 1880).toFixed(2)}% / ${(100 * c[2] / 1880).toFixed(1)}%)`)
    }
    // Keys written in sigma order (JSON.stringify would put integer-like keys "1","2",... before "1.5").
    const ordered = SIGMAS_MM.map((s) => `"${s}":${JSON.stringify(perSigma[String(s)])}`).join(",")
    log(`E2 RESULT {"seed":${SEED},"perSigma":{${ordered}}}`)

    for (const s of SIGMAS_MM) {
      const c = perSigma[String(s)]
      expect(c[0] + c[1] + c[2]).toBe(TRANSFERS.length * RELEASES_PER_STEP)
    }
    expect(perSigma["1"][0] >= 0.99 * 1880).toBe(true)
  }
}
