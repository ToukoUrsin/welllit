// F1 Mouse drag: drives InteractionKit's real MouseInteractor (the preview mouse) by setting its cursor
// (TouchRayProvider.cursorPosition, normally fed by TouchStart/Move events) and its pressed state, so IK
// itself targets, triggers and manipulates the pipette with an Indirect (pointer-ray) interactor.
// Part 1 (repro): farFieldPlaneDrag off -> InteractableManipulation's indirect translation moves the pipette.
// Part 2 (fix):   farFieldPlaneDrag on  -> the pipette slides on the bench plane under the pointer;
//                 drag tip to A1, release (dispense), then a second drag from there to A2.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {MouseInteractor} from "InteractionKit.lspkg/Core/MouseInteractor/MouseInteractor"
import {FAR_HOVER_CM} from "../Scripts/WellLitPreviewPipette"
import {getMain, snap, log, fitViaApi, aboveWell, sleep, nextFrame, findSceneObjectByName} from "./WellLitTestKit"

const FRAMES_PER_STEP = 3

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
        // Plane drag (fix): the tip goes under the pointer, so steer the cursor straight to the tip target.
        // Indirect manipulation (repro): same cursor path.
        setCursorAt(grip.add(tipTarget.sub(grip).uniformScale(f)))
        await frames(FRAMES_PER_STEP)
        const r = pipTr.getWorldPosition()
        const t = main.previewPipette.getTipWorldPosition()
        const vis = inView(r) || inView(t)
        if (k === 3 || k === steps || !vis) worst += ` step${k}: root=${r} tip=${t} inView=${vis};`
      }
      const tipHeldEnd = main.getState().tipHeld
      const aim = main.getState().aimWell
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

    // ---- Part 1: reproduce with the plane drag off (InteractableManipulation indirect translation),
    //      once with its one-euro filter on (the pre-PipetteGrip setting) and once with it off. ----
    pip.farFieldPlaneDrag = false
    for (const filt of [true, false]) {
      main.newPlate()
      await nextFrame()
      pip.manip.useFilter = filt
      await fitViaApi(main)
      const r1 = await mouseDrag(`REPRO plane-drag OFF useFilter=${filt}, A1`, aboveWell(main, "A1", FAR_HOVER_CM), true)
      const r1Visible = inView(pipTr.getWorldPosition()) || inView(main.previewPipette.getTipWorldPosition())
      log(`F1 REPRO useFilter=${filt} result=${r1} visibleAfterRelease=${r1Visible}`)
    }
    pip.manip.useFilter = false

    // ---- Part 2: the fix ----
    pip.farFieldPlaneDrag = true
    main.newPlate() // resets the pipette to its bench spot
    await nextFrame()
    await fitViaApi(main)
    const a1 = await mouseDrag("FIX A1", aboveWell(main, "A1", FAR_HOVER_CM), true)
    const v1 = inView(pipTr.getWorldPosition()) || inView(main.previewPipette.getTipWorldPosition())
    const a2 = await mouseDrag("FIX A2 (from where it was released)", aboveWell(main, "A2", FAR_HOVER_CM), true)
    const v2 = inView(pipTr.getWorldPosition()) || inView(main.previewPipette.getTipWorldPosition())
    const s = snap(main)
    log(`F1 FIX A1=${a1} visible=${v1} A2=${a2} visible=${v2} next=${s.nextWell} done=${s.doneWells.length}`)

    expect(a1).toBe("correct")
    expect(v1).toBe(true)
    expect(a2).toBe("correct")
    expect(v2).toBe(true)
    expect(s.nextWell).toBe("A3")
  }
}
