// WellLitTestKit.ts — shared helpers for the WellLit LEAF scenarios (test-only, read-only use of the Lens).
// Every line printed with the "[WLTEST]" prefix is the evidence trail for how a step was driven
// (IK = real inverse-kinematics hand interaction, API = WellLitMain public test API).

import {findSceneObjectByName, sleep, nextFrame, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {DiagnosticRecorder} from "Leaf.lspkg/Diagnostic/DiagnosticRecorder"
import {IKBodyInteractor} from "Leaf.lspkg/Interactors/interactor/ik/IKBodyInteractor"
import {WellLitMain, WellLitSnapshot} from "../Scripts/WellLitMain"
import {VoiceSource} from "../Scripts/WellLitVoice"
import {MouseInteractor} from "InteractionKit.lspkg/Core/MouseInteractor/MouseInteractor"

export const SEP = " · "
export const FIT_STATUS = "Plate fitted" + SEP + "94 wells" + SEP + "CDC FINAL.TPL"

export function log(msg: string): void {
  print("[WLTEST] " + msg)
}

/**
 * Voice source used under test: it keeps the listening state but never hears anything, and it never starts the real
 * ASR Module. Starting real ASR in the preview without a signed-in Lens Studio pops a "Login is required for testing
 * of the VoiceML API" dialog over the preview, so no scenario lets it start. (c7 installs its own feeding source.)
 */
export class SilentVoiceSource implements VoiceSource {
  private listening = false
  start(_onTranscript: (text: string, isFinal: boolean) => void): void {
    this.listening = true
  }
  stop(): void {
    this.listening = false
  }
  isListening(): boolean {
    return this.listening
  }
}

/** Test voice source: delivers fed transcripts only while the Lens has it started. */
export class FeedVoiceSource implements VoiceSource {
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

/** WellLitMain of this run, with the silent voice source installed (once per run) so the real ASR never starts. */
export function getMain(): WellLitMain {
  const root = findSceneObjectByName("WellLitRoot")
  if (!root) throw new Error("WellLitRoot not found")
  const main = root.getComponent(WellLitMain.getTypeName()) as WellLitMain
  if (!main) throw new Error("WellLitMain component not found on WellLitRoot")
  if (installedFor !== main) {
    main.setVoiceSourceForTest(new SilentVoiceSource())
    installedFor = main
  }
  return main
}
let installedFor: WellLitMain | null = null

export function snap(main: WellLitMain): WellLitSnapshot {
  return main.getState()
}

export function fmt(s: WellLitSnapshot): string {
  return JSON.stringify({
    phase: s.phase,
    stepIndex: s.stepIndex,
    nextWell: s.nextWell,
    done: s.doneWells.length,
    wrongCount: s.wrongCount,
    labelText: s.labelText,
    statusText: s.statusText,
    tubeGlowIndex: s.tubeGlowIndex,
    pulseCount: s.pulseCount,
    plateVisible: s.plateVisible,
    lastWrongWell: s.lastWrongWell,
  })
}

/** Number of IK diagnostics recorded so far in this scenario (non-zero => IK routed to the fallback interactor). */
export function diagCount(): number {
  return DiagnosticRecorder.getInstance().getAll().length
}

export function diagReport(): string {
  return DiagnosticRecorder.getInstance().toReport()
}

/** IK-trigger an interactable by scene-object name and report whether the real IK path ran clean. */
export async function ikTrigger(ik: IKBodyInteractor, name: string): Promise<string> {
  const it = findInteractableByName(name, undefined, true)
  if (!it) throw new Error(`Interactable "${name}" not found or not enabled`)
  const before = diagCount()
  await ik.trigger(it)
  const after = diagCount()
  const how = after === before ? "IK (clean)" : "IK -> FALLBACK (" + (after - before) + " diagnostics)"
  log(`trigger ${name}: ${how}; indirect=${ik.right.isIndirect(it)}`)
  return how
}

/** Fit by the public API (same path as FitTarget pinches: plateView.onCornerTapped -> tapWell). */
export async function fitViaApi(main: WellLitMain): Promise<void> {
  main.newPlate()
  await nextFrame()
  main.tapWell("A1")
  main.tapWell("H12")
  await waitUntil(() => main.getState().phase === "running", 4000, () => fmt(main.getState()))
  log("fitted via API tapWell(A1,H12)")
}

/** World position 1 cm above a well centre (a realistic tip height; nearestWell accepts -1..6 cm). */
export function aboveWell(main: WellLitMain, id: string, lift: number = 1): vec3 {
  return main.getWellWorldPosition(id).add(new vec3(0, lift, 0))
}

export function colAxis(main: WellLitMain): vec3 {
  return main.getWellWorldPosition("A2").sub(main.getWellWorldPosition("A1")).normalize()
}

export function rowAxis(main: WellLitMain): vec3 {
  return main.getWellWorldPosition("B1").sub(main.getWellWorldPosition("A1")).normalize()
}

export function sameList(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

export {sleep, nextFrame, waitUntil, findSceneObjectByName}

/**
 * Puts the world camera at the brief's start view (the pose Preview 1 is left at), with DeviceTracking paused so it
 * does not rewrite the pose. Returns a function that restores the camera and tracking.
 */
export function startView(main: WellLitMain): () => void {
  const so = main.camera ? main.camera.getSceneObject() : null
  if (!so) return () => {}
  const tr = so.getTransform()
  const tracking = so.getComponent("Component.DeviceTracking")
  const was = tracking ? tracking.enabled : false
  const p0 = tr.getWorldPosition()
  const r0 = tr.getWorldRotation()
  if (tracking) tracking.enabled = false
  const eye = new vec3(-0.6, 6, 10)
  const target = new vec3(-0.6, -38.6, -53)
  tr.setWorldPosition(eye)
  tr.setWorldRotation(quat.lookAt(eye.sub(target).normalize(), vec3.up()))
  return () => {
    tr.setWorldPosition(p0)
    tr.setWorldRotation(r0)
    if (tracking) tracking.enabled = was
  }
}

/**
 * Clicks a world point with Interaction Kit's real MouseInteractor (the preview mouse): moves its cursor to the
 * point's screen position, presses and releases, so IK itself raycasts and triggers whatever is under the cursor.
 * Needs real user input left on (__leaf__disable_user_input=false), like the F scenarios.
 */
export async function mouseClickAt(main: WellLitMain, world: vec3, framesPerStep: number = 3): Promise<void> {
  const so = findSceneObjectByName("MouseInteractor")
  if (!so) throw new Error("MouseInteractor not found")
  const mi = so.getComponent(MouseInteractor.getTypeName()) as any
  const sc = main.camera.worldSpaceToScreenSpace(world)
  mi.touchRayProvider.cursorPosition = new vec2(sc.x, sc.y)
  for (let i = 0; i < framesPerStep; i++) await nextFrame()
  mi.isDown = true
  for (let i = 0; i < framesPerStep; i++) await nextFrame()
  mi.isDown = false
  for (let i = 0; i < framesPerStep; i++) await nextFrame()
}
