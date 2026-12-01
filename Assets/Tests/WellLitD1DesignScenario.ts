// D1 Design checks (round-2 design notes, not a brief done criterion):
//  - aim outline: while the pipette is held, the well nearest the tip (within the 4.5 mm rule) is
//    outlined; nothing shows when the tip is between wells or off the plate; it clears on release.
//  - label size: step label and wrong-well message both render at >= 0.8 cm text after fitting the gap.
//  - tube glow: the glowing tube has the cyan glow colour and its halo sits on that tube.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {getMain, snap, fmt, log, fitViaApi, aboveWell, colAxis, sleep, nextFrame} from "./WellLitTestKit"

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

    // ---- Aim outline ----
    main.holdTipAt(aboveWell(main, "A1"))
    await nextFrame()
    let s = snap(main)
    const aimOnLit = main.plateView.isAimVisible()
    log(`D1 hold over A1: aimWell=${s.aimWell} tipHeld=${s.tipHeld} aimVisible=${aimOnLit}`)
    expect(s.tipHeld).toBe(true)
    expect(s.aimWell).toBe("A1")
    expect(aimOnLit).toBe(true)

    // 0.4 cm off C5 along the row -> still within 4.5 mm of C5.
    main.holdTipAt(aboveWell(main, "C5").add(colAxis(main).uniformScale(0.4)))
    await nextFrame()
    s = snap(main)
    log(`D1 hold 0.4cm off C5: aimWell=${s.aimWell}`)
    expect(s.aimWell).toBe("C5")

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

    main.releaseTipAt(aboveWell(main, "H11")) // wrong well -> widest message
    await sleep(200)
    const wrongCm = size * main.stepLabelUI.getFitScale() * CM_PER_FONT_UNIT
    log(`D1 wrong label "${main.stepLabelUI.getText()}" fit=${main.stepLabelUI.getFitScale().toFixed(3)} ~${wrongCm.toFixed(2)} cm`)
    expect(main.stepLabelUI.getText()).toBe("That's H11. Next is A2.")
    expect(wrongCm >= 0.8).toBe(true)

    // ---- Tube glow ----
    const st = snap(main)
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
    log("D1 final " + fmt(st))
  }
}
