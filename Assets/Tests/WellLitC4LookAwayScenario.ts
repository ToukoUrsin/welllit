// C4 Look away and back: turn the world camera so the plate leaves the frustum, then turn back.
// Driven by really rotating the world camera 180 deg (DeviceTracking is paused for the turn, otherwise
// it rewrites the camera pose every frame) so WellLitMain's own per-frame frustum test sees the plate
// leave and return. Falls back to setPlateVisibleOverride only if the camera cannot be moved; the
// method used is logged and asserted as "camera".
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {getMain, snap, fmt, log, fitViaApi, aboveWell, sleep, nextFrame} from "./WellLitTestKit"

@component
export class WellLitC4LookAwayScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await fitViaApi(main)
    expect(main.releaseTipAt(aboveWell(main, "A1"))).toBe("correct")
    await sleep(300)

    const s0 = snap(main)
    log("C4 start " + fmt(s0))
    expect(s0.plateVisible).toBe(true)
    expect(s0.nextWell).toBe("A2")

    let method = "camera"
    const cam = main.camera
    if (!cam) throw new Error("WellLitMain.camera not wired")
    const tr = cam.getSceneObject().getTransform()
    const tracking = cam.getSceneObject().getComponent("Component.DeviceTracking")
    const trackingWasEnabled = tracking ? tracking.enabled : false
    if (tracking) tracking.enabled = false
    await nextFrame()
    const rot0 = tr.getWorldRotation()
    const away = quat.angleAxis(Math.PI, vec3.up()).multiply(rot0)

    // Turn away: hold the rotation for up to 90 frames until the Lens reports the plate out of view.
    let left = false
    for (let i = 0; i < 90 && !left; i++) {
      tr.setWorldRotation(away)
      await nextFrame()
      left = !main.getState().plateVisible
    }
    const sAway = snap(main)
    log(`C4 camera turned 180deg: plateVisible=${sAway.plateVisible} label="${sAway.labelText}" labelUIVisible?`)
    if (!left) {
      method = "override"
      log("C4 camera turn did not hide the plate; falling back to setPlateVisibleOverride(false)")
      main.setPlateVisibleOverride(false)
      await nextFrame()
    }
    // Stay away a bit, as a user would.
    for (let i = 0; i < 20; i++) {
      if (method === "camera") tr.setWorldRotation(away)
      await nextFrame()
    }
    const sMid = snap(main)
    expect(sMid.plateVisible).toBe(false)
    expect(sMid.pulseCount).toBe(s0.pulseCount)

    // Turn back.
    let back = false
    if (method === "camera") {
      for (let i = 0; i < 90 && !back; i++) {
        tr.setWorldRotation(rot0)
        await nextFrame()
        back = main.getState().plateVisible
      }
    } else {
      main.setPlateVisibleOverride(null)
      await nextFrame()
      back = main.getState().plateVisible
      if (!back) {
        main.setPlateVisibleOverride(true)
        await nextFrame()
        back = main.getState().plateVisible
      }
    }
    if (tracking) tracking.enabled = trackingWasEnabled
    const s1 = snap(main)
    log(`C4 method=${method} back=${back} ${fmt(s1)} labelUI="${main.stepLabelUI.getText()}"`)
    expect(back).toBe(true)
    expect(method).toBe("camera")
    expect(s1.pulseCount).toBe(s0.pulseCount + 2)
    expect(s1.labelPulseCount).toBe(s0.labelPulseCount + 1)
    expect(s1.labelText).toBe("A2 · Standard · 1:600 · 2 of 94")
    expect(main.stepLabelUI.getText()).toBe("A2 · Standard · 1:600 · 2 of 94")
    expect(s1.stepIndex).toBe(s0.stepIndex)
    expect(s1.nextWell).toBe(s0.nextWell)
    expect(s1.doneWells.length).toBe(s0.doneWells.length)
    main.setPlateVisibleOverride(null)
  }
}
