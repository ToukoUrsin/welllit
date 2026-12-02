// F2 Mouse drag from the rest pose: InteractionKit's real MouseInteractor (cursor + pressed state set the way
// its touch handlers set them) presses on the pipette BODY where it lies on the bench after reset/newPlate,
// drags the tip toward A1 and releases. Asserts: tip points down while held (tip well below the body),
// the release over A1 counts, and the pipette is in view after release. Then a second drag to A2.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {MouseInteractor} from "InteractionKit.lspkg/Core/MouseInteractor/MouseInteractor"
import {FAR_HOVER_CM} from "../Scripts/WellLitPreviewPipette"
import {getMain, snap, log, fitViaApi, aboveWell, sleep, nextFrame, findSceneObjectByName} from "./WellLitTestKit"

const FRAMES = 3

@component
export class WellLitF2MouseDragFromRestScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const mi = findSceneObjectByName("MouseInteractor").getComponent(MouseInteractor.getTypeName()) as any
    const ray = mi.touchRayProvider
    const cam = main.camera
    const pipTr = main.previewPipette.getSceneObject().getTransform()
    const frames = async (n: number) => {
      for (let i = 0; i < n; i++) await nextFrame()
    }
    const inView = (p: vec3): boolean => {
      const s = cam.worldSpaceToScreenSpace(p)
      const local = cam.getTransform().getInvertedWorldTransform().multiplyPoint(p)
      return local.z < 0 && s.x >= 0 && s.x <= 1 && s.y >= 0 && s.y <= 1
    }
    const cursorAt = (w: vec3) => {
      const s = cam.worldSpaceToScreenSpace(w)
      ray.cursorPosition = new vec2(s.x, s.y)
    }
    const tipDownMargin = (): number => pipTr.getWorldPosition().y - main.previewPipette.getTipWorldPosition().y

    // One mouse drag: press at `press` (a point on the pipette), move the cursor in steps to `to`, release.
    const drag = async (label: string, press: vec3, to: vec3): Promise<{res: string; minDown: number; vis: boolean}> => {
      cursorAt(press)
      await frames(FRAMES)
      mi.isDown = true
      await frames(FRAMES)
      const held = main.getState().tipHeld
      let minDown = 999
      const steps = 6
      for (let k = 1; k <= steps; k++) {
        const f = k / steps
        cursorAt(press.add(to.sub(press).uniformScale(f)))
        await frames(FRAMES)
        minDown = Math.min(minDown, tipDownMargin())
      }
      const aim = main.getState().aimWell
      const tipHeldAt = main.previewPipette.getTipWorldPosition()
      const before = snap(main)
      mi.isDown = false
      await frames(FRAMES + 3)
      const after = snap(main)
      const res = after.doneWells.length > before.doneWells.length ? "correct"
        : after.wrongCount > before.wrongCount ? "wrong(" + after.lastWrongWell + ")" : "miss/none"
      const root = pipTr.getWorldPosition()
      const tip = main.previewPipette.getTipWorldPosition()
      const vis = inView(root) || inView(tip)
      log(`F2 ${label}: held=${held} minTipBelowRoot=${minDown.toFixed(2)}cm aimWell=${aim} tipAtRelease=${tipHeldAt} -> ${res}; ` +
        `after release root=${root} tip=${tip} inView=${vis}`)
      return {res, minDown, vis}
    }

    main.newPlate() // rest pose on the bench
    await nextFrame()
    await fitViaApi(main)
    const rest = pipTr.getWorldPosition()
    // A point on the pipette body as it lies on the bench (top face, 4 cm from its centre toward the tip).
    const bodyPoint = pipTr.getWorldTransform().multiplyPoint(new vec3(0, 3.0, -4))
    log(`F2 rest root=${rest} press on body at ${bodyPoint}`)
    const a1 = await drag("from REST to A1", bodyPoint, aboveWell(main, "A1", FAR_HOVER_CM))
    // Second drag from where it was released: press on the body ~6 cm above the tip.
    const tip1 = main.previewPipette.getTipWorldPosition()
    const a2 = await drag("from release to A2", tip1.add(new vec3(0, 6, 0)), aboveWell(main, "A2", FAR_HOVER_CM))
    const s = snap(main)
    log(`F2 RESULT A1=${a1.res} tipDown=${a1.minDown.toFixed(2)} vis=${a1.vis} | A2=${a2.res} tipDown=${a2.minDown.toFixed(2)} vis=${a2.vis} | next=${s.nextWell}`)

    expect(a1.minDown > 5).toBe(true)
    expect(a1.res).toBe("correct")
    expect(a1.vis).toBe(true)
    expect(a2.minDown > 5).toBe(true)
    expect(a2.res).toBe("correct")
    expect(a2.vis).toBe(true)
    expect(s.nextWell).toBe("A3")
  }
}
