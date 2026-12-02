// C7 Hands-free done by voice. The Lens listens (VoiceSource) only while running; a final transcript that is just
// "done" or "next" runs the Done path. This test swaps in a VoiceSource that feeds transcripts (no speech is faked
// inside the Lens: the production source is the ASR Module) and checks step, dots, counts and label after each:
//   before the fit: "done" -> nothing (not listening)
//   "Done." -> +1, "next" -> +1, "I'm done with this" -> nothing, "done" as a partial -> nothing, "DONE!" -> +1
//   after the plate is loaded: "done" -> nothing (listening stopped)
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {VoiceSource} from "../Scripts/WellLitVoice"
import {TRANSFERS} from "../Scripts/WellLitPlateLayout"
import {getMain, log, fitViaApi, sleep, nextFrame} from "./WellLitTestKit"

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

@component
export class WellLitC7VoiceDoneScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const voice = new FeedVoiceSource()
    main.newPlate()
    await nextFrame()
    main.setVoiceSourceForTest(voice)

    const look = () => {
      const s = main.getState()
      return {phase: s.phase, step: s.stepIndex, next: s.nextWell, done: s.doneWells.length,
        dots: main.plateView.getDoneDotCount(), wrong: s.wrongCount, label: s.labelText,
        listening: s.voiceListening, voiceDone: s.voiceDoneCount}
    }
    const rows: any[] = []
    const say = async (text: string, isFinal: boolean, expectAdvance: boolean) => {
      const b = look()
      const delivered = voice.feed(text, isFinal)
      await nextFrame()
      const a = look()
      const row = {say: text, final: isFinal, delivered: delivered, phase: a.phase, step: a.step, done: a.done,
        dots: a.dots, wrong: a.wrong, label: a.label, advanced: a.step - b.step}
      rows.push(row)
      log("C7 " + JSON.stringify(row))
      expect(a.step).toBe(b.step + (expectAdvance ? 1 : 0))
      expect(a.done).toBe(b.done + (expectAdvance ? 1 : 0))
      expect(a.dots).toBe(b.dots + (expectAdvance ? 1 : 0))
      expect(a.wrong).toBe(b.wrong)
      if (expectAdvance && a.phase === "running") {
        const t = TRANSFERS[a.step]
        expect(a.next).toBe(t.wellId)
        expect(a.label.indexOf(t.wellId + " · ") === 0).toBe(true)
        expect(a.label.indexOf(`${a.step + 1} of 94`) > 0).toBe(true)
      }
      if (!expectAdvance) expect(a.label).toBe(b.label)
      return a
    }

    // Before the fit: not listening, "done" does nothing.
    const pre = look()
    log("C7 before fit " + JSON.stringify(pre))
    expect(pre.phase).toBe("fitting")
    expect(pre.listening).toBe(false)
    await say("done", true, false)

    // Fit -> running -> listening.
    await fitViaApi(main)
    await nextFrame()
    const s0 = look()
    log("C7 after fit " + JSON.stringify(s0))
    expect(s0.listening).toBe(true)
    expect(s0.next).toBe("A1")

    await say("Done.", true, true)                 // -> A2
    await say("next", true, true)                  // -> A3
    await say("I'm done with this", true, false)   // sentence containing "done": nothing
    await say("done", false, false)                // partial, not final: nothing
    const s5 = await say("DONE!", true, true)      // -> B1
    expect(s5.next).toBe("B1")
    expect(s5.label).toBe("B1 · Standard · 1:1200 · 4 of 94")
    expect(s5.voiceDone).toBe(3)

    // Load the plate (Done path for the rest), then "done" must do nothing: listening stopped.
    let guard = 0
    while (main.getState().phase === "running" && guard++ < 200) main.pressDone()
    await nextFrame()
    const end = look()
    log("C7 loaded " + JSON.stringify(end))
    expect(end.phase).toBe("complete")
    expect(end.listening).toBe(false)
    const endSay = await say("done", true, false)
    expect(endSay.phase).toBe("complete")
    expect(endSay.done).toBe(94)

    log("C7 RESULT " + JSON.stringify({
      beforeFit: {listening: pre.listening, delivered: rows[0].delivered, step: rows[0].step},
      steps: rows.slice(1, 6).map((r) => `${r.say}${r.final ? "" : "(partial)"}=>${r.advanced > 0 ? "+1" : "0"} step${r.step} dots${r.dots} done${r.done}`),
      afterLoaded: {phase: end.phase, listening: end.listening, delivered: rows[6].delivered, done: endSay.done, dots: endSay.dots},
      voiceStarts: voice.starts, voiceStops: voice.stops, wrong: endSay.wrong,
    }))
  }
}
