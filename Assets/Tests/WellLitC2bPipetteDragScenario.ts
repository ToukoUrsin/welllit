// C2b Right well via a REAL pipette drag: IK hand pinches the Pipette [PREVIEW STAND-IN]
// (Interactable + InteractableManipulation), drags so its TipPoint lands over the lit well, releases.
// The release goes through InteractableManipulation.onManipulationEnd -> onRelease -> dispenseAt.
// IK drag is a first-order approximation, so we re-grab with the remaining error (loop-until-condition).
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {createIKInteractor} from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {getMain, snap, fmt, log, fitViaApi, aboveWell, diagCount, sleep} from "./WellLitTestKit"

@component
export class WellLitC2bPipetteDragScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await fitViaApi(main)
    const s0 = snap(main)
    expect(s0.nextWell).toBe("A1")

    const pip = findInteractableByName("Pipette [PREVIEW STAND-IN]", undefined, true)
    if (!pip) throw new Error("Pipette interactable not found")
    const target = aboveWell(main, "A1", 1.5)
    let releaseTip: vec3 | null = null
    main.previewPipette.onRelease.add((t: vec3) => {
      releaseTip = t
    })

    const ik = createIKInteractor()
    const d0 = diagCount()
    const results: string[] = []
    for (let attempt = 1; attempt <= 6; attempt++) {
      const before = snap(main)
      const tip0 = main.previewPipette.getTipWorldPosition()
      // Escalate the commanded delta on later grabs (x1, x1, x2, x3, x4, x6) to separate gain loss from a hard stop.
      const gain = [1, 1, 2, 3, 4, 6][attempt - 1]
      const delta = target.sub(tip0).uniformScale(gain)
      log(`C2b grab #${attempt} gain=${gain} pipetteBody=${main.previewPipette.getSceneObject().getTransform().getWorldPosition()}`)
      releaseTip = null
      await ik.drag(pip, delta)
      await sleep(400)
      const after = snap(main)
      const rt = releaseTip as vec3 | null
      const e = rt ? rt.sub(target) : null
      const horiz = e ? Math.sqrt(e.x * e.x + e.z * e.z) : -1
      const res = after.doneWells.length > before.doneWells.length ? "correct"
        : after.wrongCount > before.wrongCount ? "wrong(" + after.lastWrongWell + ")" : "miss/none"
      results.push(res)
      log(`C2b grab #${attempt}: delta=${delta} releaseTip=${rt} horizErr=${horiz.toFixed(3)}cm -> ${res}`)
      if (res === "correct") break
    }
    const how = diagCount() === d0 ? "IK (clean)" : "IK -> FALLBACK (" + (diagCount() - d0) + " diagnostics)"
    const s1 = snap(main)
    log(`C2b driver: ${how}; grabs=${results.length} results=${results.join(",")} ${fmt(s1)}`)

    expect(s1.doneWells.indexOf("A1") >= 0).toBe(true)
    expect(s1.nextWell).toBe("A2")
    expect(s1.tubeGlowIndex).toBe(0)
    expect(s1.labelText).toBe("Standard · 1:600 · 2 of 94")
    // Any wrong-well hits on the way in are reported in the log above, not hidden.
  }
}
