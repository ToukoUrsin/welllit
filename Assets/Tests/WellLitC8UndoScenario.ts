// C8 Undo: count A1, A2, A3 (Done path), then undo twice by pinching the real Undo button (IK) and once by a fed voice
// "undo" (through the Lens's VoiceSource, as in c7). After each: step, done dots, done count and the label
// ('Undid A3. Next is A3.', then back to the step label after 1.5 s). Undo at step 0 does nothing and the label says
// 'Nothing to undo. Next is A1.' briefly. The wrong-well count is never touched.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {createIKInteractor} from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar"
import {TRANSFERS, formatStepLabel} from "../Scripts/WellLitPlateLayout"
import {getMain, log, fitViaApi, ikTrigger, sleep, nextFrame, waitUntil, FeedVoiceSource} from "./WellLitTestKit"

const LABEL_MS = 1500

@component
export class WellLitC8UndoScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    const voice = new FeedVoiceSource()
    main.newPlate()
    await nextFrame()
    main.setVoiceSourceForTest(voice)
    await fitViaApi(main)

    const look = () => {
      const s = main.getState()
      return {step: s.stepIndex, next: s.nextWell, done: s.doneWells.length, dots: main.plateView.getDoneDotCount(),
        wrong: s.wrongCount, label: s.labelText, ui: main.stepLabelUI.getText()}
    }
    const rows: any[] = []

    // Count A1, A2, A3 through the Done path.
    for (let i = 0; i < 3; i++) main.pressDone()
    await nextFrame()
    const s3 = look()
    log("C8 after A1,A2,A3 " + JSON.stringify(s3))
    expect(s3.step).toBe(3)
    expect(s3.next).toBe("B1")
    expect(s3.dots).toBe(3)

    const ik = createIKInteractor()
    const undoBy = async (how: string, expectWell: string | null) => {
      const b = look()
      let driver = how
      if (how === "button") driver = await ikTrigger(ik, "UndoButtonHost")
      else voice.feed("undo", true)
      await waitUntil(() => look().label !== b.label, 3000, () => "undo did not change the label; " + JSON.stringify(look()))
      await nextFrame()
      const a = look()
      const expectStep = expectWell ? b.step - 1 : b.step
      const row: any = {how: how, driver: driver, step: a.step, next: a.next, done: a.done, dots: a.dots, wrong: a.wrong, label: a.label}
      expect(a.step).toBe(expectStep)
      expect(a.done).toBe(expectStep)
      expect(a.dots).toBe(expectStep)
      expect(a.wrong).toBe(b.wrong)
      expect(a.next).toBe(TRANSFERS[expectStep].wellId)
      if (expectWell) {
        expect(a.next).toBe(expectWell)
        expect(a.label).toBe(`Undid ${expectWell}. Next is ${expectWell}.`)
      } else {
        expect(a.label).toBe(`Nothing to undo. Next is ${a.next}.`)
      }
      expect(a.ui).toBe(a.label)
      // After 1.5 s the step label (with the counter for that step) is back.
      await sleep(LABEL_MS + 300)
      const c = look()
      row.after = c.label
      expect(c.label).toBe(formatStepLabel(TRANSFERS[expectStep]))
      rows.push(row)
      log("C8 " + JSON.stringify(row))
    }

    await undoBy("button", "A3")   // step 3 -> 2
    await undoBy("button", "A2")   // step 2 -> 1
    await undoBy("voice", "A1")    // step 1 -> 0
    await undoBy("button", null)   // step 0: nothing to undo

    log("C8 RESULT " + JSON.stringify(rows.map((r) => `${r.how}${r.how === "button" ? "(" + r.driver + ")" : ""} -> step ${r.step}, next ${r.next}, dots ${r.dots}, label '${r.label}', then '${r.after}'`)))
  }
}
