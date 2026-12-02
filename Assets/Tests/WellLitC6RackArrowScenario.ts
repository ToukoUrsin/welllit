// C6 Arrow to the rack: the small arrow on the bench at the plate's left edge, on the lit row, pointing toward the
// rack, shows only while the glowing tube is out of the camera's view (brief: "Arrow to the rack" and
// "Glowing tube out of view").
// Driven by really moving the world camera (DeviceTracking paused so it does not rewrite the pose; restored at the
// end). Nothing in WellLitMain's visibility logic is overridden: the arrow state comes from its own per-frame
// frustum test (WellLitVisibility.isPointInFrustum on the glowing tube, the same helper the plate test uses).
// Steps: start at the brief's start view (tube in view -> no arrow); turn right until the tube leaves the view while
// the plate's lit row stays in view (-> arrow at the plate's left edge on row A, pointing at the rack); press Done
// three times to reach B1 (-> arrow moves one row); turn back (-> arrow hides).
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {WellLitVisibility} from "../Scripts/WellLitVisibility"
import {PLATE_SIZE_CM} from "../Scripts/WellLitSceneContracts"
import {getMain, log, fitViaApi, sleep, nextFrame, findSceneObjectByName, colAxis, rowAxis} from "./WellLitTestKit"

const ARROW_HALF_LEN = 0.75 // WellLitRackView builds a 1.5 cm arrow
const r2 = (n: number) => Math.round(n * 100) / 100
const v3 = (p: vec3) => [r2(p.x), r2(p.y), r2(p.z)]

@component
export class WellLitC6RackArrowScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const cam = main.camera
    if (!cam) throw new Error("WellLitMain.camera not wired")
    const camSo = cam.getSceneObject()
    const camTr = camSo.getTransform()
    const tracking = camSo.getComponent("Component.DeviceTracking")
    const trackingWas = tracking ? tracking.enabled : false
    const pos0 = camTr.getWorldPosition()
    const rotSaved = camTr.getWorldRotation()
    if (tracking) tracking.enabled = false

    const arrowSo = findSceneObjectByName("RackArrow")
    const rackSo = findSceneObjectByName("TubeRack [PREVIEW STAND-IN]")
    if (!arrowSo || !rackSo) throw new Error("RackArrow / TubeRack not found")

    try {
      await fitViaApi(main)
      // The brief's start view (same pose Preview 1 is left at): eye above and in front of the bench.
      const eye = new vec3(-0.6, 6, 10)
      const target = new vec3(-0.6, -38.6, -53)
      const rot0 = quat.lookAt(eye.sub(target).normalize(), vec3.up())
      camTr.setWorldPosition(eye)
      camTr.setWorldRotation(rot0)
      for (let i = 0; i < 5; i++) await nextFrame()

      const tubeAt = (): vec3 => main.getTubeWorldPosition(main.getState().tubeGlowIndex)
      const inView = (p: vec3) => WellLitVisibility.isPointInFrustum(cam, p, 0)
      const s0 = main.getState()
      const start = {nextWell: s0.nextWell, tube: s0.tubeGlowIndex, tubeInView: inView(tubeAt()), arrow: s0.arrowVisible,
        arrowEnabled: arrowSo.isEnabledInHierarchy}
      log("C6 start " + JSON.stringify(start))
      expect(s0.nextWell).toBe("A1")
      expect(start.tubeInView).toBe(true)
      expect(s0.arrowVisible).toBe(false)
      expect(arrowSo.isEnabledInHierarchy).toBe(false)

      // Turn right (about world up) in 0.5 deg steps until the Lens shows the arrow, then 3 deg more for margin.
      let yawDeg = 0
      const turnTo = async (deg: number) => {
        camTr.setWorldRotation(quat.angleAxis(-deg * Math.PI / 180, vec3.up()).multiply(rot0))
        await nextFrame()
        await nextFrame()
      }
      while (yawDeg < 40 && !main.getState().arrowVisible) {
        yawDeg += 0.5
        await turnTo(yawDeg)
      }
      const thresholdDeg = yawDeg
      yawDeg += 3
      await turnTo(yawDeg)
      for (let i = 0; i < 5; i++) await nextFrame()

      const measure = (well: string) => {
        const st = main.getState()
        const tr = arrowSo.getTransform()
        const p = tr.getWorldPosition()
        const dir = tr.getWorldRotation().multiplyVec3(new vec3(-1, 0, 0))
        const rack = rackSo.getTransform().getWorldPosition()
        const toRack = new vec3(rack.x - p.x, 0, rack.z - p.z).normalize()
        const tail = p.sub(dir.uniformScale(ARROW_HALF_LEN))
        // Plate frame (the plate can sit at any yaw): u = cm along the columns from A1, v = cm along the rows from A1.
        // The plate's left edge is 1.45 cm before column 1 (u = -1.45).
        const a1w = main.getWellWorldPosition("A1")
        const cA = colAxis(main)
        const rA = rowAxis(main)
        const col1 = main.getWellWorldPosition(well.charAt(0) + "1")
        const benchTop = main.getWellWorldPosition("A1").y - PLATE_SIZE_CM.y
        return {
          well: st.nextWell, tube: st.tubeGlowIndex, tubeInView: inView(tubeAt()), plateVisible: st.plateVisible,
          rowInView: inView(col1) && inView(main.getWellWorldPosition(well.charAt(0) + "12")) && inView(p),
          arrow: st.arrowVisible, arrowEnabled: arrowSo.isEnabledInHierarchy,
          pos: v3(p), tailU: r2(tail.sub(a1w).dot(cA)), plateLeftU: -1.45, posV: r2(p.sub(a1w).dot(rA)),
          rowV: r2(col1.sub(a1w).dot(rA)), aboveBench: r2(p.y - benchTop),
          dirToRack: Math.round(dir.dot(toRack) * 1000) / 1000, dirX: r2(dir.x),
        }
      }
      const away = measure("A1")
      log(`C6 turned ${yawDeg} deg (arrow appeared at ${thresholdDeg} deg) ` + JSON.stringify(away))
      expect(away.tubeInView).toBe(false)
      expect(away.plateVisible).toBe(true)
      expect(away.rowInView).toBe(true)
      expect(away.arrow).toBe(true)
      expect(away.arrowEnabled).toBe(true)
      // At the plate's left edge: tail just outside the plate (within 1 cm), centre on the lit row, flat on the bench.
      expect(away.tailU <= away.plateLeftU && away.tailU >= away.plateLeftU - 1.0).toBe(true)
      expect(Math.abs(away.posV - away.rowV) < 0.02).toBe(true)
      expect(away.aboveBench >= 0 && away.aboveBench <= 0.15).toBe(true)
      expect(away.dirToRack > 0.999).toBe(true)
      expect(away.dirX < 0).toBe(true)

      // Advance to another row with the real Done path: A1, A2, A3 -> B1.
      for (let i = 0; i < 3; i++) {
        main.pressDone()
        await nextFrame()
      }
      for (let i = 0; i < 5; i++) await nextFrame()
      const moved = measure("B1")
      log("C6 after 3 x Done " + JSON.stringify(moved))
      expect(moved.well).toBe("B1")
      expect(moved.tubeInView).toBe(false)
      expect(moved.arrow).toBe(true)
      expect(moved.arrowEnabled).toBe(true)
      expect(Math.abs(moved.posV - moved.rowV) < 0.02).toBe(true)
      expect(Math.abs((moved.posV - away.posV) - 0.9) < 0.02).toBe(true)
      expect(moved.tailU <= moved.plateLeftU && moved.tailU >= moved.plateLeftU - 1.0).toBe(true)
      expect(moved.dirToRack > 0.999).toBe(true)

      // Turn back to the start view: the tube comes back into view and the arrow goes away.
      let frames = 0
      camTr.setWorldRotation(rot0)
      while (frames < 60 && main.getState().arrowVisible) {
        await nextFrame()
        frames++
      }
      const back = {well: main.getState().nextWell, tubeInView: inView(tubeAt()), arrow: main.getState().arrowVisible,
        arrowEnabled: arrowSo.isEnabledInHierarchy, frames: frames}
      log("C6 turned back " + JSON.stringify(back))
      expect(back.tubeInView).toBe(true)
      expect(back.arrow).toBe(false)
      expect(back.arrowEnabled).toBe(false)

      log("C6 RESULT " + JSON.stringify({start: start, thresholdDeg: thresholdDeg, yawDeg: yawDeg, away: away, moved: moved, back: back}))
    } finally {
      camTr.setWorldPosition(pos0)
      camTr.setWorldRotation(rotSaved)
      if (tracking) tracking.enabled = trackingWas
    }
  }
}
