// D1 Design checks (round-2 design notes, not a brief done criterion):
//  - aim outline: while the pipette is held, the well nearest the tip (within the 4.5 mm rule) is
//    outlined; nothing shows when the tip is between wells or off the plate; it clears on release.
//  - label size: step label and wrong-well message both render at >= 0.8 cm text after fitting the gap.
//  - tube glow: the glowing tube has the cyan glow colour and its halo sits on that tube.
//  - drawn after the fit: only the lit ring on the plate, plus the rack arrow only while the glowing tube is out of view.
//  - overlay surface: aim outline (A1, C5 0.4 cm off) and wrong-well flash (H11, C5 0.4 cm off) sit at the lit ring's
//    world Y (within 0.05 cm) and on the picked well's centre in X/Z (within 0.05 cm).
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {WellLitVisibility} from "../Scripts/WellLitVisibility"
import {getMain, snap, fmt, log, fitViaApi, aboveWell, colAxis, rowAxis, sleep, nextFrame, findSceneObjectByName} from "./WellLitTestKit"

// Font units -> cm cap height, measured in the preview: at size 90 and fit scale 1 the "N" of the
// step label spans 0.95 cm in an orthographic top view; the label is tilted so its text-up axis is
// 65 deg from vertical (projection factor sin 65 = 0.906), giving 1.04 cm real -> 0.0116 cm per unit.
const CM_PER_FONT_UNIT = 1.04 / 90

@component
export class WellLitD1DesignScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await fitViaApi(main)
    await nextFrame()

    // ---- No future wells drawn by the Lens ----
    // Right after the fit, the only Lens overlay is the lit ring; the plate's 96 wells are the stand-in
    // plate's own mesh (StandInWells under Plate [PREVIEW STAND-IN]), not a Lens overlay.
    const drawn0 = main.plateView.getDrawnOverlayNames()
    const standInWells = findSceneObjectByName("StandInWells")
    const wellsParent = standInWells ? standInWells.getParent().name : "none"
    const fitGrid = findSceneObjectByName("FitGrid")
    log(`D1 overlays after fit: [${drawn0.join(", ")}] standInWells parent=${wellsParent} fitGrid=${fitGrid ? "present" : "absent"}`)
    expect(drawn0.length).toBe(1)
    expect(drawn0[0]).toBe("NextWellRing")
    expect(wellsParent).toBe("Plate [PREVIEW STAND-IN]")
    expect(fitGrid === null || fitGrid === undefined || !fitGrid.enabled).toBe(true)
    // The one other thing the Lens may draw after the fit is the rack arrow, and only while the glowing tube is out
    // of the camera's view (c6-rack-arrow checks it appearing and hiding; here: drawn <=> tube out of view).
    const arrowSo = findSceneObjectByName("RackArrow")
    const arrowDrawn = arrowSo ? arrowSo.isEnabledInHierarchy : false
    const tubeInView = WellLitVisibility.isPointInFrustum(main.camera, main.getTubeWorldPosition(snap(main).tubeGlowIndex), 0)
    log(`D1 rack arrow after fit: drawn=${arrowDrawn} tubeInView=${tubeInView} (allowed only when the tube is out of view)`)
    expect(arrowDrawn).toBe(!tubeInView)
    expect(snap(main).arrowVisible).toBe(arrowDrawn)

    // Stand-in tags: ONE note in the frame ("Preview stand-ins: bench, plate, rack, pipette"), no per-object tags.
    const note = main.standInTagsUI ? main.standInTagsUI.getNoteText() : ""
    const perObjectTag = findSceneObjectByName("StandInTagContent")
    log(`D1 stand-in note: "${note.replace("\n", " ")}" perObjectTags=${perObjectTag ? "present" : "none"}`)
    expect(note.replace("\n", " ")).toBe("Preview stand-ins: bench, plate, rack, pipette")
    expect(perObjectTag === null || perObjectTag === undefined).toBe(true)


    // Overlay height check: an overlay must sit on the same surface as the lit ring (world Y within 0.05 cm) and be
    // centred on the well the hit rule picked (X/Z within 0.05 cm), so at eye height it shows on that well.
    const surface = (objName: string, well: string) => {
      const ring = findSceneObjectByName("NextWellRing")
      const o = findSceneObjectByName(objName)
      if (!ring || !o) throw new Error(objName + " or NextWellRing not found")
      const p = o.getTransform().getWorldPosition()
      const c = main.getWellWorldPosition(well)
      const dy = p.y - ring.getTransform().getWorldPosition().y
      const dxz = Math.sqrt((p.x - c.x) * (p.x - c.x) + (p.z - c.z) * (p.z - c.z))
      return {obj: objName, well: well, dy: Math.round(dy * 1000) / 1000, dxz: Math.round(dxz * 1000) / 1000}
    }
    const surfaces: any[] = []
    const checkSurface = (objName: string, well: string) => {
      const m = surface(objName, well)
      surfaces.push(m)
      log(`D1 surface ${objName} on ${well}: dY vs lit ring = ${m.dy.toFixed(3)} cm, XZ off well centre = ${m.dxz.toFixed(3)} cm`)
      expect(Math.abs(m.dy) <= 0.05).toBe(true)
      expect(m.dxz <= 0.05).toBe(true)
    }

    // ---- Aim outline ----
    main.holdTipAt(aboveWell(main, "A1"))
    await nextFrame()
    let s = snap(main)
    const aimOnLit = main.plateView.isAimVisible()
    log(`D1 hold over A1: aimWell=${s.aimWell} tipHeld=${s.tipHeld} aimVisible=${aimOnLit}`)
    expect(s.tipHeld).toBe(true)
    expect(s.aimWell).toBe("A1")
    expect(aimOnLit).toBe(true)
    checkSurface("AimWellOutline", "A1")

    // 0.4 cm off C5 along the row -> still within 4.5 mm of C5.
    main.holdTipAt(aboveWell(main, "C5").add(colAxis(main).uniformScale(0.4)))
    await nextFrame()
    s = snap(main)
    log(`D1 hold 0.4cm off C5: aimWell=${s.aimWell}`)
    expect(s.aimWell).toBe("C5")
    checkSurface("AimWellOutline", "C5")

    // Diagonally between wells (0.64 cm from every centre) -> nothing.
    const between = aboveWell(main, "C5").add(main.getWellWorldPosition("D6").sub(main.getWellWorldPosition("C5")).uniformScale(0.5))
    main.holdTipAt(between)
    await nextFrame()
    s = snap(main)
    log(`D1 hold between C5/D6: aimWell=${s.aimWell} aimVisible=${main.plateView.isAimVisible()}`)
    expect(s.aimWell).toBe(null)
    expect(main.plateView.isAimVisible()).toBe(false)

    // Off the plate (over the bench, right of the plate) -> nothing.
    main.holdTipAt(main.getWellWorldPosition("D12").add(new vec3(4, 1, 0)))
    await nextFrame()
    s = snap(main)
    log(`D1 hold off plate: aimWell=${s.aimWell} aimVisible=${main.plateView.isAimVisible()}`)
    expect(s.aimWell).toBe(null)
    expect(main.plateView.isAimVisible()).toBe(false)

    // Release over A1 through the real release path -> dispenses and clears the outline.
    const r = main.releaseTipAt(aboveWell(main, "A1"))
    await nextFrame()
    s = snap(main)
    log(`D1 release over A1 -> ${r}; aimWell=${s.aimWell} tipHeld=${s.tipHeld} aimVisible=${main.plateView.isAimVisible()}`)
    expect(r).toBe("correct")
    expect(s.tipHeld).toBe(false)
    expect(main.plateView.isAimVisible()).toBe(false)

    // ---- Label size (>= 0.8 cm) ----
    await sleep(200)
    const size = main.stepLabelUI.textSize
    const stepCm = size * main.stepLabelUI.getFitScale() * CM_PER_FONT_UNIT
    log(`D1 step label "${main.stepLabelUI.getText()}" size=${size} fit=${main.stepLabelUI.getFitScale().toFixed(3)} ~${stepCm.toFixed(2)} cm`)
    expect(stepCm >= 0.8).toBe(true)
    expect(stepCm <= 1.2).toBe(true)

    // ---- Label lies on the bench, past the plate's right edge, on the lit row (A2 is lit now) ----
    const lt = main.stepLabelUI.getSceneObject().getTransform()
    const up = lt.getWorldRotation().multiplyVec3(vec3.up())      // text "up" direction
    const tiltDeg = Math.asin(Math.min(1, Math.abs(up.y))) * 180 / Math.PI // angle of the label above the bench
    const lp = lt.getWorldPosition()
    // In the fitted plate's own frame (the plate can sit at any yaw): u = cm along the columns from A1, v = cm along
    // the rows from A1. The plate's right edge is 1.45 cm past column 12; the lit row (A) is v = 0.
    const a1w = main.getWellWorldPosition("A1")
    const rel = lp.sub(a1w)
    const u = rel.dot(colAxis(main))
    const v = rel.dot(rowAxis(main))
    const plateRightU = main.getWellWorldPosition("A12").sub(a1w).dot(colAxis(main)) + 1.45
    const rowV = main.getWellWorldPosition("A2").sub(a1w).dot(rowAxis(main))
    const benchTopY = -40
    log(`D1 label pose (plate frame): tilt=${tiltDeg.toFixed(1)}deg above bench, starts ${u.toFixed(2)} cm along the columns ` +
      `(plate edge ${plateRightU.toFixed(2)}), ${v.toFixed(2)} cm along the rows (lit row ${rowV.toFixed(2)}), y=${lp.y.toFixed(2)} (bench ${benchTopY})`)
    expect(tiltDeg <= 30).toBe(true)
    expect(u >= plateRightU).toBe(true)
    expect(Math.abs(v - rowV) <= 0.5).toBe(true)
    expect(lp.y - benchTopY <= 1.5).toBe(true)

    main.releaseTipAt(aboveWell(main, "H11")) // wrong well -> widest message
    expect(main.plateView.isWrongFlashing()).toBe(true)
    checkSurface("WrongFlash", "H11")
    await sleep(200)
    const wrongCm = size * main.stepLabelUI.getFitScale() * CM_PER_FONT_UNIT
    log(`D1 wrong label "${main.stepLabelUI.getText()}" fit=${main.stepLabelUI.getFitScale().toFixed(3)} ~${wrongCm.toFixed(2)} cm`)
    expect(main.stepLabelUI.getText()).toBe("That's H11. Next is A2.")
    expect(wrongCm >= 0.8).toBe(true)

    // ---- Tube glow ----
    let st = snap(main)
    const rack = main.rackView as any
    const halo = rack.haloObj as SceneObject
    const tube = rack.tubes[st.tubeGlowIndex] as SceneObject
    const hp = halo.getTransform().getWorldPosition()
    const tp = tube.getTransform().getWorldPosition()
    const horiz = Math.sqrt((hp.x - tp.x) * (hp.x - tp.x) + (hp.z - tp.z) * (hp.z - tp.z))
    const c = (rack.glowColor as vec4)
    log(`D1 tube glow index=${st.tubeGlowIndex} haloEnabled=${halo.enabled} haloOffset=${horiz.toFixed(3)}cm glowColor=${c}`)
    expect(halo.enabled).toBe(true)
    expect(horiz < 0.01).toBe(true)
    expect(c.g > 0.8 && c.b > 0.8 && c.r < 0.3).toBe(true)
    // Wrong release 0.4 cm off C5: the hit rule picks C5, so the flash must sit on C5's centre (not under the tip).
    main.releaseTipAt(aboveWell(main, "C5").add(colAxis(main).uniformScale(0.4)))
    expect(main.plateView.isWrongFlashing()).toBe(true)
    checkSurface("WrongFlash", "C5")
    log("D1 SURFACE " + JSON.stringify(surfaces))
    st = snap(main)
    log("D1 final " + fmt(st))
  }
}
