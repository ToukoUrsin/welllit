// C7 Hands-free done by voice. The Lens listens (VoiceSource) only while running; a final transcript that is just
// "done" or "next" runs the Done path and, for 1.5 s, the label gets a last line 'Heard "done"' below the normal
// step label. This test swaps in a VoiceSource that feeds transcripts (no speech is faked inside the Lens: the
// production source is the ASR Module) and checks step, dots, counts, label and heard text after each:
//   before the fit: "done" -> nothing (not listening)
//   "Done." -> +1, "next" -> +1, "I'm done with this" -> nothing, "done" as a partial -> nothing, "DONE!" -> +1
//   after the plate is loaded: "done" -> nothing (listening stopped)
// Parameter paced=true (default false): starts from the brief's start view, does the fit itself and waits 2.5 s
// around each transcript so a person watching the preview can see each one land (and the heard line go away).
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {VoiceSource} from "../Scripts/WellLitVoice"
import {TRANSFERS, formatStepLabel} from "../Scripts/WellLitPlateLayout"
import {WellLitStepLabelUI} from "../Scripts/WellLitStepLabelUI"
import {getMain, log, fitViaApi, sleep, nextFrame} from "./WellLitTestKit"

const PACE_MS = 2500
const HEARD_MS = 1500
/** Font units -> cm, as measured for d1-design-checks (1.04 cm at size 90, fit 1). */
const CM_PER_FONT_UNIT = 1.04 / 90

/** Test voice source: delivers fed transcripts only while the Lens has it started. */
class FeedVoiceSource implements VoiceSource {
  private cb: ((text: string, isFinal: boolean) => void) | null = null
  starts = 0
  stops = 0
  start(onTranscript: (text: string, isFinal: boolean) => void): void {
    this.cb = onTranscript
    this.starts++
  }
  stop(): void {
    if (this.cb) this.stops++
    this.cb = null
  }
  isListening(): boolean {
    return this.cb !== null
  }
  /** Returns whether the transcript was delivered (i.e. the Lens was listening). */
  feed(text: string, isFinal: boolean): boolean {
    if (!this.cb) return false
    this.cb(text, isFinal)
    return true
  }
}

const stripHeard = (label: string) => label.replace(/ · Heard "[^"]*"$/, "")

@component
export class WellLitC7VoiceDoneScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const paced = !!config && config.get("paced") === "true"
    await sleep(1500)
    const main = getMain()
    const voice = new FeedVoiceSource()
    log(`C7 paced=${paced}`)

    // Paced (screen-recorded) run: the brief's start view, the same pose Preview 1 is left at.
    const camSo = main.camera ? main.camera.getSceneObject() : null
    const camTr = camSo ? camSo.getTransform() : null
    const tracking = camSo ? camSo.getComponent("Component.DeviceTracking") : null
    const trackingWas = tracking ? tracking.enabled : false
    const camPos0 = camTr ? camTr.getWorldPosition() : null
    const camRot0 = camTr ? camTr.getWorldRotation() : null
    if (paced && camTr) {
      if (tracking) tracking.enabled = false
      const eye = new vec3(-0.6, 6, 10)
      const target = new vec3(-0.6, -38.6, -53)
      camTr.setWorldPosition(eye)
      camTr.setWorldRotation(quat.lookAt(eye.sub(target).normalize(), vec3.up()))
    }
    const pause = async (ms: number) => {
      if (paced) await sleep(ms)
    }

    try {
      main.newPlate()
      await nextFrame()
      main.setVoiceSourceForTest(voice)

      const look = () => {
        const s = main.getState()
        return {phase: s.phase, step: s.stepIndex, next: s.nextWell, done: s.doneWells.length,
          dots: main.plateView.getDoneDotCount(), wrong: s.wrongCount, label: s.labelText,
          ui: main.stepLabelUI.getText(), listening: s.voiceListening, voiceDone: s.voiceDoneCount}
      }
      const rows: any[] = []
      let firstRevertChecked = false
      const say = async (text: string, isFinal: boolean, expectWord: string | null) => {
        const expectAdvance = expectWord !== null
        await pause(PACE_MS)
        const b = look()
        const delivered = voice.feed(text, isFinal)
        await nextFrame()
        const a = look()
        const lines = WellLitStepLabelUI.formatForDisplay(a.ui).split("\n")
        const lastLine = lines[lines.length - 1]
        const row: any = {say: text, final: isFinal, delivered: delivered, phase: a.phase, step: a.step, done: a.done,
          dots: a.dots, wrong: a.wrong, label: a.label, lastLine: a.label ? lastLine : "", lines: a.label ? lines.length : 0,
          advanced: a.step - b.step}
        expect(a.step).toBe(b.step + (expectAdvance ? 1 : 0))
        expect(a.done).toBe(b.done + (expectAdvance ? 1 : 0))
        expect(a.dots).toBe(b.dots + (expectAdvance ? 1 : 0))
        expect(a.wrong).toBe(b.wrong)
        if (expectAdvance && a.phase === "running") {
          const t = TRANSFERS[a.step]
          const stepLabel = formatStepLabel(t)
          expect(a.next).toBe(t.wellId)
          // Heard feedback: label = '<step label> · Heard "<word>"', shown as an extra LAST line under the step label
          // (the step label's own lines stay first, unchanged).
          expect(a.label).toBe(`${stepLabel} · Heard "${expectWord}"`)
          expect(a.ui).toBe(a.label)
          expect(lastLine).toBe(`Heard "${expectWord}"`)
          const stepLines = WellLitStepLabelUI.formatForDisplay(stepLabel).split("\n")
          expect(lines.length).toBe(stepLines.length + 1)
          expect(lines.slice(0, stepLines.length).join("\n")).toBe(stepLines.join("\n"))
          // The extra line must not shrink the label below the 0.8 cm text rule (same measure as d1).
          await nextFrame()
          const heardCm = main.stepLabelUI.textSize * main.stepLabelUI.getFitScale() * CM_PER_FONT_UNIT
          row.heardCm = Math.round(heardCm * 100) / 100
          expect(heardCm >= 0.8).toBe(true)
          expect(stepLabel.indexOf(`${a.step + 1} of 94`) > 0).toBe(true)
          // After 1.5 s the extra line goes away and the normal step label stays (every time when paced; once otherwise).
          if (paced || !firstRevertChecked) {
            await sleep(HEARD_MS + 300)
            const c = look()
            row.after1_8s = c.label
            expect(c.label).toBe(stepLabel)
            expect(c.ui).toBe(stepLabel)
            firstRevertChecked = true
          }
        }
        if (!expectAdvance) expect(stripHeard(a.label)).toBe(stripHeard(b.label))
        rows.push(row)
        log("C7 " + JSON.stringify(row))
        return a
      }

      // Before the fit: not listening, "done" does nothing.
      const pre = look()
      log("C7 before fit " + JSON.stringify(pre))
      expect(pre.phase).toBe("fitting")
      expect(pre.listening).toBe(false)
      await say("done", true, null)

      // Fit -> running -> listening.
      await pause(PACE_MS)
      await fitViaApi(main)
      await nextFrame()
      const s0 = look()
      log("C7 after fit " + JSON.stringify(s0))
      expect(s0.listening).toBe(true)
      expect(s0.next).toBe("A1")

      await say("Done.", true, "done")                // -> A2
      await say("next", true, "next")                 // -> A3
      await say("I'm done with this", true, null)     // sentence containing "done": nothing
      await say("done", false, null)                  // partial, not final: nothing
      const s5 = await say("DONE!", true, "done")     // -> B1
      expect(s5.next).toBe("B1")
      expect(s5.voiceDone).toBe(3)
      await sleep(HEARD_MS + 300)
      expect(look().label).toBe("B1 · Standard · 1:1200 · 4 of 94")

      // Load the plate (Done path for the rest), then "done" must do nothing: listening stopped.
      await pause(PACE_MS)
      let guard = 0
      while (main.getState().phase === "running" && guard++ < 200) main.pressDone()
      await nextFrame()
      const end = look()
      log("C7 loaded " + JSON.stringify(end))
      expect(end.phase).toBe("complete")
      expect(end.listening).toBe(false)
      const endSay = await say("done", true, null)
      expect(endSay.phase).toBe("complete")
      expect(endSay.done).toBe(94)
      await pause(PACE_MS)

      log("C7 RESULT " + JSON.stringify({
        paced: paced,
        beforeFit: {listening: pre.listening, delivered: rows[0].delivered, step: rows[0].step},
        steps: rows.slice(1, 6).map((r) => `${r.say}${r.final ? "" : "(partial)"}=>${r.advanced > 0 ? "+1" : "0"} step${r.step} dots${r.dots}` +
          (r.advanced > 0 ? ` last line '${r.lastLine}' (${r.lines} lines, ${r.heardCm} cm)` : "")),
        heardRevertsTo: rows[1].after1_8s,
        afterLoaded: {phase: end.phase, listening: end.listening, delivered: rows[6].delivered, done: endSay.done, dots: endSay.dots},
        voiceStarts: voice.starts, voiceStops: voice.stops, wrong: endSay.wrong,
      }))
    } finally {
      if (paced && camTr && camPos0 && camRot0) {
        camTr.setWorldPosition(camPos0)
        camTr.setWorldRotation(camRot0)
      }
      if (tracking) tracking.enabled = trackingWas
    }
  }
}
