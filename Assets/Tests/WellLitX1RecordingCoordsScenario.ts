// X1 Recording coordinates (helper, not a done-criterion test): from the brief's start view (the pose Preview 1 is left
// at), computes where to point the preview mouse for a screen recording, as fractions of the preview render
// (x right, y down -- the same space as Interaction Kit's MouseInteractor cursor and the panel capture), and checks each
// one through the real MouseInteractor path:
//   fit: click the plate top at the true A1, then H12 (default plate pose)
//   rest: press on the pipette body in its stand, drag to A1 (pointer at drop A1), release -> correct
//   regrab A1 -> drop A2 -> correct; regrab A2 -> drop C3 -> wrong (C3); regrab C3 -> hover A3, B1, D7 (aim outline
//   on each), release at A3 -> correct; then click Undo (A3 un-counted) and Done (A3 counted again).
// Drop = where the pointer must be for the tip to end over that well (the tip slides under the pointer, 0.2 cm above
// the plate). Regrab = a point on the body of the pipette standing where it was let go. Needs real user input on.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {MouseInteractor} from "InteractionKit.lspkg/Core/MouseInteractor/MouseInteractor"
import {FAR_HOVER_CM} from "../Scripts/WellLitPreviewPipette"
import {getMain, log, fmt, sleep, nextFrame, waitUntil, startView, findSceneObjectByName} from "./WellLitTestKit"

const FRAMES = 3
const r4 = (n: number) => Math.round(n * 10000) / 10000

@component
export class WellLitX1RecordingCoordsScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const restore = startView(main)
    const mi = findSceneObjectByName("MouseInteractor").getComponent(MouseInteractor.getTypeName()) as any
    const cam = main.camera
    const pipTr = main.previewPipette.getSceneObject().getTransform()
    const scr = (p: vec3): number[] => {
      const s = cam.worldSpaceToScreenSpace(p)
      return [r4(s.x), r4(s.y)]
    }
    const frames = async (n: number) => {
      for (let i = 0; i < n; i++) await nextFrame()
    }
    const cursor = (f: number[]) => {
      mi.touchRayProvider.cursorPosition = new vec2(f[0], f[1])
    }
    const click = async (f: number[]) => {
      cursor(f)
      await frames(FRAMES)
      mi.isDown = true
      await frames(FRAMES)
      mi.isDown = false
      await frames(FRAMES)
    }
    // Press at `from`, move the pointer in 6 screen-space steps to `to` (render fractions), optionally release.
    const drag = async (from: number[], to: number[], release: boolean) => {
      cursor(from)
      await frames(FRAMES)
      mi.isDown = true
      await frames(FRAMES)
      const held = main.getState().tipHeld
      for (let k = 1; k <= 6; k++) {
        cursor([from[0] + (to[0] - from[0]) * k / 6, from[1] + (to[1] - from[1]) * k / 6])
        await frames(FRAMES)
      }
      const aim = main.getState().aimWell
      if (release) {
        mi.isDown = false
        await frames(FRAMES + 3)
      }
      return {held, aim}
    }
    const body = (): vec3 => pipTr.getWorldTransform().multiplyPoint(new vec3(0, 3.0, -4))
    const well = (id: string) => main.getWellWorldPosition(id)
    const out: any = {space: "render fraction (x right, y down) of Preview 1 at the start view", drop: {}, regrab: {}, checks: []}
    const check = (what: string, ok: boolean, detail: string) => {
      out.checks.push(`${ok ? "OK" : "FAIL"} ${what}: ${detail}`)
      expect(ok).toBe(true)
    }

    try {
      main.newPlate()
      await frames(2)
      // ---- Fit ----
      const pv = main.plateView
      out.A1 = scr(pv.getDefaultWellWorldPosition("A1"))
      out.H12 = scr(pv.getDefaultWellWorldPosition("H12"))
      out.rest = scr(body())
      await click(out.A1)
      await click(out.H12)
      await waitUntil(() => main.getState().phase === "running", 4000, () => "fit never landed; " + fmt(main.getState()))
      const fitErr = 10 * well("A1").distance(pv.getDefaultWellWorldPosition("A1"))
      check("fit by clicks at A1, H12", fitErr < 0.3, `running, fitted A1 ${fitErr.toFixed(3)} mm off`)

      for (const id of ["A1", "A2", "A3", "B1", "C3", "D7"]) out.drop[id] = scr(well(id).add(new vec3(0, FAR_HOVER_CM, 0)))
      out.done = scr(findSceneObjectByName("DoneButtonHost").getTransform().getWorldPosition())
      out.undo = scr(findSceneObjectByName("UndoButtonHost").getTransform().getWorldPosition())

      // ---- Grab from rest, drop on A1 ----
      let r = await drag(out.rest, out.drop.A1, true)
      check("rest -> drop A1", r.held && r.aim === "A1" && main.getState().doneWells.length === 1, `held=${r.held} aim=${r.aim} next=${main.getState().nextWell}`)
      out.regrab.A1 = scr(body())
      // ---- Regrab A1 -> A2 ----
      r = await drag(out.regrab.A1, out.drop.A2, true)
      check("regrab A1 -> drop A2", r.held && r.aim === "A2" && main.getState().doneWells.length === 2, `held=${r.held} aim=${r.aim} next=${main.getState().nextWell}`)
      out.regrab.A2 = scr(body())
      // ---- Regrab A2 -> C3 (a wrong well) ----
      r = await drag(out.regrab.A2, out.drop.C3, true)
      check("regrab A2 -> drop C3", r.held && r.aim === "C3" && main.getState().lastWrongWell === "C3", `held=${r.held} aim=${r.aim} label="${main.getState().labelText}"`)
      out.regrab.C3 = scr(body())
      // ---- Regrab C3, hover B1 and D7 (aim outline), release at A3 ----
      r = await drag(out.regrab.C3, out.drop.B1, false)
      check("regrab C3, hover B1", r.held && r.aim === "B1", `aim=${r.aim}`)
      const fromB1 = out.drop.B1
      r = await drag(fromB1, out.drop.D7, false).catch(() => ({held: false, aim: null}))
      // (drag() presses again while already held; harmless -- the pipette stays held)
      check("hover D7", main.getState().aimWell === "D7", `aim=${main.getState().aimWell}`)
      r = await drag(out.drop.D7, out.drop.A3, true)
      check("drop A3", main.getState().doneWells.length === 3, `next=${main.getState().nextWell} done=${main.getState().doneWells.length}`)
      out.regrab.A3 = scr(body())
      // ---- Undo and Done buttons ----
      await click(out.undo)
      await frames(2)
      check("click Undo", main.getState().doneWells.length === 2 && main.getState().nextWell === "A3", `label="${main.getState().labelText}"`)
      await click(out.done)
      await frames(2)
      check("click Done", main.getState().doneWells.length === 3 && main.getState().nextWell === "B1", `next=${main.getState().nextWell}`)
    } finally {
      restore()
    }
    log("X1 COORDS " + JSON.stringify(out))
  }
}
