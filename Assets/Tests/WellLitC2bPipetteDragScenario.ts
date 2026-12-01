// C2b Right well via REAL pipette drags: the LEAF IK hand pinches the pipette's grab handle
// (PipetteGrip: Interactable + InteractableManipulation moving the pipette root), drags by the commanded
// world delta (tip -> 1.5 cm above the lit well) and releases. The release goes through
// InteractableManipulation.onManipulationEnd -> TipSource.onRelease -> WellLitMain.dispenseAt.
// Two transfers in a row: A1 from the resting spot, then A2 from wherever the pipette was let go.
// At most 2 grabs per transfer: the second grab corrects what the first left (IK registers the pinch a
// few frames into the hand motion, so a long first drag lands ~1-2 cm short; a short correction does not).
// Head pose: the drags run with the head where the brief's user stands -- eyes 40 cm above the bench and
// 45 cm behind the plate centre (the Lens origin) -- not at the elevated preview framing camera. LEAF's
// arm model keeps the hand >= 15 cm in front of the head (WRIST_INSET_CM), so from the framing camera
// (21 cm in front of the plate) the hand cannot bring the pipette close enough to put its tip over row A.
// Approach: before each pinch the IK hand is aimed at the grip and allowed to settle (approach, then pinch).
// LEAF's drag otherwise pinches as soon as the hand is within PINCH_CONVERGENCE_CM = 1.5 cm of the grip,
// and InteractableManipulation keeps that hand-to-pipette offset, so each release would carry a random
// 0-1.5 cm error -- 3x the 4.5 mm hit rule. The pinch, drag and release themselves are LEAF's IK drag.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {createIKInteractor} from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {getMain, snap, fmt, log, fitViaApi, aboveWell, diagCount, sleep} from "./WellLitTestKit"

const MAX_GRABS = 2

@component
export class WellLitC2bPipetteDragScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await fitViaApi(main)
    // Stand the user at the bench (DeviceTracking paused so it does not overwrite the pose; restored below).
    const camSo = main.camera.getSceneObject()
    const camTr = camSo.getTransform()
    const tracking = camSo.getComponent("Component.DeviceTracking")
    const trackingWas = tracking ? tracking.enabled : false
    const camPos0 = camTr.getWorldPosition()
    const camRot0 = camTr.getWorldRotation()
    if (tracking) tracking.enabled = false
    const eye = new vec3(0, 0, 0)
    const plateCentre = main.getWellWorldPosition("D6").add(main.getWellWorldPosition("E7")).uniformScale(0.5)
    camTr.setWorldPosition(eye)
    camTr.setWorldRotation(quat.lookAt(eye.sub(plateCentre).normalize(), vec3.up()))
    await sleep(300)
    log(`C2b head at standing pose eye=${eye} lookAt=${plateCentre}`)
    const pip = findInteractableByName("PipetteGrip", undefined, true)
    if (!pip) throw new Error("PipetteGrip interactable not found")
    const ik = createIKInteractor()
    let releaseTip: vec3 | null = null
    main.previewPipette.onRelease.add((t: vec3) => {
      releaseTip = t
    })
    const d0 = diagCount()
    const handIk = ik.right as any
    let manipStarted = false
    const manip = (main.previewPipette as any).manip
    manip.onManipulationStart.add(() => {
      manipStarted = true
    })
    // LEAF hook between the pinch and the hand motion: hold still until IK has actually started the grab,
    // so no hand motion is lost before InteractableManipulation captures the hand-to-pipette offset.
    let waitedFor = ""
    const holdUntilGrabbed = async (): Promise<void> => {
      const t0 = getTime()
      while (!manipStarted && getTime() - t0 < 0.6) await sleep(16)
      waitedFor = (manipStarted ? "grabbed" : "timeout") + " after " + (getTime() - t0).toFixed(2) + "s"
    }
    // Aim the IK hand's pinch point at the grip and wait until it settles there (< 1 mm, or 3 s).
    const approach = async (): Promise<number> => {
      const grip = pip.getSceneObject().getTransform().getWorldPosition()
      handIk._directInteraction._currentAimPoint = grip
      const t0 = getTime()
      let d = 999
      while (getTime() - t0 < 3) {
        await sleep(16)
        d = handIk._hand.pinchEndpointWorld.distance(grip)
        if (d < 0.1) break
      }
      return d
    }

    const transfer = async (well: string): Promise<number> => {
      const target = aboveWell(main, well, 1.5)
      for (let grab = 1; grab <= MAX_GRABS; grab++) {
        const before = snap(main)
        const tip0 = main.previewPipette.getTipWorldPosition()
        const delta = target.sub(tip0)
        releaseTip = null
        const slack = await approach()
        manipStarted = false
        const ok = await handIk.drag(pip, delta, holdUntilGrabbed)
        await sleep(400)
        const after = snap(main)
        const rt = releaseTip as vec3 | null
        const e = rt ? rt.sub(target) : null
        const horiz = e ? Math.sqrt(e.x * e.x + e.z * e.z) : -1
        const res = after.doneWells.length > before.doneWells.length ? "correct"
          : after.wrongCount > before.wrongCount ? "wrong(" + after.lastWrongWell + ")" : "miss/none"
        log(`C2b ${well} grab #${grab}: approach slack=${slack.toFixed(3)}cm hold=${waitedFor} ok=${ok} indirect=${ik.right.isIndirect(pip)} delta=${delta} releaseTip=${rt} ` +
          `horizErr=${horiz.toFixed(3)}cm -> ${res}`)
        if (res === "correct") return grab
        if (res.indexOf("wrong") === 0) return -grab
      }
      return 0
    }

    const g1 = await transfer("A1")
    const s1 = snap(main)
    const g2 = await transfer("A2")
    const s2 = snap(main)
    camTr.setWorldPosition(camPos0)
    camTr.setWorldRotation(camRot0)
    if (tracking) tracking.enabled = trackingWas
    const how = diagCount() === d0 ? "IK (clean)" : "IK -> FALLBACK (" + (diagCount() - d0) + " diagnostics)"
    log(`C2b driver: ${how}; A1 grabs=${g1} A2 grabs=${g2} ${fmt(s2)}`)

    expect(how).toBe("IK (clean)")
    expect(g1 >= 1 && g1 <= MAX_GRABS).toBe(true)
    expect(s1.doneWells.indexOf("A1") >= 0).toBe(true)
    expect(s1.nextWell).toBe("A2")
    expect(g2 >= 1 && g2 <= MAX_GRABS).toBe(true)
    expect(s2.doneWells.indexOf("A2") >= 0).toBe(true)
    expect(s2.nextWell).toBe("A3")
    expect(s2.wrongCount).toBe(0)
    expect(s2.tubeGlowIndex).toBe(0)
  }
}
