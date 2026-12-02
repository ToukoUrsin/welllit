// F1 Mouse drag: drives InteractionKit's real MouseInteractor (the preview mouse) by setting its cursor
// (TouchRayProvider.cursorPosition, normally fed by TouchStart/Move events) and its pressed state, so IK
// itself targets, triggers and manipulates the pipette with an Indirect (pointer-ray) interactor.
// The pipette slides on the bench plane under the pointer (farFieldPlaneDrag, the Lens's default): drag the tip to A1,
// release (dispense), then a second drag from where it was let go to A2. Every step is asserted. (An earlier version also
// re-ran the old pre-fix path -- InteractableManipulation's indirect translation -- for comparison without asserting it;
// that path is not used by the Lens, so it was removed.)
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {MouseInteractor} from "InteractionKit.lspkg/Core/MouseInteractor/MouseInteractor"
import {FAR_HOVER_CM} from "../Scripts/WellLitPreviewPipette"
import {getMain, snap, log, fitViaApi, aboveWell, sleep, nextFrame, findSceneObjectByName} from "./WellLitTestKit"

const FRAMES_PER_STEP = 3
let lastAim: string | null = null

@component
export class WellLitF1MouseDragScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const miSo = findSceneObjectByName("MouseInteractor")
    if (!miSo) throw new Error("MouseInteractor not found")
    const mi = miSo.getComponent(MouseInteractor.getTypeName()) as any
    const ray = mi.touchRayProvider
    const cam = main.camera
    const pip = main.previewPipette as any
    const pipTr = main.previewPipette.getSceneObject().getTransform()
    const inView = (p: vec3): boolean => {
      const s = cam.worldSpaceToScreenSpace(p)
      return s.x >= 0 && s.x <= 1 && s.y >= 0 && s.y <= 1 && cam.getTransform().getInvertedWorldTransform().multiplyPoint(p).z < 0
    }
    const setCursorAt = (world: vec3): void => {
      const sc = cam.worldSpaceToScreenSpace(world)
      ray.cursorPosition = new vec2(sc.x, sc.y)
    }
    const frames = async (n: number): Promise<void> => {
      for (let i = 0; i < n; i++) await nextFrame()
    }
    // Press on the body top, move the cursor so the tip travels to `tipTarget` (in steps), optionally release.
    const mouseDrag = async (label: string, tipTarget: vec3, release: boolean): Promise<string> => {
      const root0 = pipTr.getWorldPosition()
      const tip0 = main.previewPipette.getTipWorldPosition()
      // A visible point on the pipette (top face of its collider, 4 cm toward the tip), in its own frame.
      const grip = pipTr.getWorldTransform().multiplyPoint(new vec3(0, 3.2, -4))
      setCursorAt(grip)
      await frames(FRAMES_PER_STEP)
      mi.isDown = true
      await frames(FRAMES_PER_STEP)
      const grabbed = main.getState().tipHeld
      const d = tipTarget.sub(tip0)
      const steps = 6
      let worst = ""
      for (let k = 1; k <= steps; k++) {
        const f = k / steps
        // Plane drag The tip goes under the pointer, so steer the cursor straight to the tip target.
        setCursorAt(grip.add(tipTarget.sub(grip).uniformScale(f)))
        await frames(FRAMES_PER_STEP)
        const r = pipTr.getWorldPosition()
        const t = main.previewPipette.getTipWorldPosition()
        const vis = inView(r) || inView(t)
        if (k === 3 || k === steps || !vis) worst += ` step${k}: root=${r} tip=${t} inView=${vis};`
      }
      const tipHeldEnd = main.getState().tipHeld
      const aim = main.getState().aimWell
      lastAim = aim
      let res = "held"
      if (release) {
        const before = snap(main)
        mi.isDown = false
        await frames(FRAMES_PER_STEP + 2)
        const after = snap(main)
        res = after.doneWells.length > before.doneWells.length ? "correct"
          : after.wrongCount > before.wrongCount ? "wrong(" + after.lastWrongWell + ")" : "miss/none"
      }
      const rEnd = pipTr.getWorldPosition()
      const tEnd = main.previewPipette.getTipWorldPosition()
      log(`F1 ${label}: grabbed=${grabbed} heldAtEnd=${tipHeldEnd} aimWell=${aim} -> ${res}; ` +
        `end root=${rEnd} tip=${tEnd} inView=${inView(rEnd) || inView(tEnd)};${worst}`)
      return res
    }

    // The Lens's far-field (mouse) grab: the pipette slides on the hover plane with the tip under the pointer.
    pip.farFieldPlaneDrag = true
    main.newPlate() // resets the pipette to its bench spot
    await nextFrame()
    await fitViaApi(main)
    const a1 = await mouseDrag("A1", aboveWell(main, "A1", FAR_HOVER_CM), true)
    const v1 = inView(pipTr.getWorldPosition()) || inView(main.previewPipette.getTipWorldPosition())
    const aim1 = lastAim
    const a2 = await mouseDrag("A2 (from where it was released)", aboveWell(main, "A2", FAR_HOVER_CM), true)
    const v2 = inView(pipTr.getWorldPosition()) || inView(main.previewPipette.getTipWorldPosition())
    const aim2 = lastAim
    const s = snap(main)
    log(`F1 RESULT A1=${a1} aim=${aim1} visible=${v1} A2=${a2} aim=${aim2} visible=${v2} next=${s.nextWell} done=${s.doneWells.length}`)

    expect(aim1).toBe("A1")
    expect(aim2).toBe("A2")
    expect(a1).toBe("correct")
    expect(v1).toBe(true)
    expect(a2).toBe("correct")
    expect(v2).toBe(true)
    expect(s.nextWell).toBe("A3")
  }
}
