import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {ElementContent, TextAlignment} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {createChildSceneObjectWithParentLayer} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"

/**
 * WellLitStandInTagsUI — passive view.
 * Shows ONE small, faint note near the bench's front-left corner: "Preview stand-ins: bench, plate, rack, pipette".
 * The scene-authored tag hosts (BenchTag, PlateTag, RackTag, PipetteTag) are kept but stay empty and hidden.
 * Hosts are wired by the bootstrap as an array (PipetteTag lives under the Pipette
 * stand-in, not under StandInTagsRoot, so it moves with it).
 * Each label sits on a runtime child of its host that lies on the bench tilted toward
 * the eye (world X tilt, re-applied each LateUpdate so a moving pipette cannot skew it).
 * Public API: setTagsVisible(visible) / getTagsVisible().
 */
@component
export class WellLitStandInTagsUI extends BaseScriptComponent {
  @input
  @hint("Tag host SceneObjects (BenchTag, PlateTag, RackTag, PipetteTag)")
  tagHosts: SceneObject[] = []

  @input
  @hint("Label shown on every tag")
  tagText: string = "preview stand-in"

  @input
  @hint("Whether tags are visible at start")
  startVisible: boolean = true

  @input
  @hint("Typography size (font units, not cm). Measured ~100 units per 1 cm cap height: 50 ~= 0.5 cm")
  tagTextSize: number = 50

  @input
  @hint("Label opacity (additive display: lower = subtler)")
  tagOpacity: number = 0.8

  @input
  @hint("World X tilt in degrees so each tag lies on the bench tilted toward the eye")
  tagTiltDeg: number = -65

  private static readonly TAG_RECT = new vec2(5, 1.6)
  // The one stand-ins note: two short lines, ~0.7 cm text (100 font units ~ 1 cm), grey and faint, flat on the bench
  // at its front-left in view (rect centre; left-aligned text starts ~13 cm left of the plate centre line).
  private static readonly NOTE_TEXT = "Preview stand-ins:\nbench, plate, rack, pipette"
  private static readonly NOTE_SIZE = 70
  private static readonly NOTE_RECT = new vec2(12, 2.2)
  private static readonly NOTE_WORLD = new vec3(-7.2, -39.5, -31.5)
  private static readonly NOTE_COLOR = new vec4(0.78, 0.81, 0.85, 1)
  private static readonly NOTE_OPACITY = 0.4
  private noteHost: SceneObject | null = null
  private static readonly TEXT_COLOR = new vec4(0.94, 0.97, 1.0, 1)
  // Lift so the tilted rect's lower half clears the bench surface.
  private static readonly LIFT_CM = 0.45
  // Legacy serialized size from the first build (unreadable); treat as "use default".
  private static readonly LEGACY_SIZE = 16

  private contents: ElementContent[] = []
  private contentHosts: SceneObject[] = []
  private validHosts: SceneObject[] = []
  private visible: boolean = true
  private visibilityRequested: boolean = false
  private tagWorldRotation: quat = quat.quatIdentity()

  onAwake(): void {
    if (!this.visibilityRequested) {
      this.visible = this.startVisible !== false
    }

    const hosts = this.tagHosts || []
    if (hosts.length === 0) {
      print("[WellLitStandInTagsUI] tagHosts empty - nothing to tag")
      return
    }

    // ONE small, low-contrast note near the front-left corner of the bench replaces the per-object tags (judges:
    // too many tags in the frame). The scene-authored tag hosts (incl. the pipette's) stay empty and hidden.
    for (let i = 0; i < hosts.length; i++) if (hosts[i]) this.validHosts.push(hosts[i])
    const tilt = typeof this.tagTiltDeg === "number" && this.tagTiltDeg !== 0 ? this.tagTiltDeg : -65
    this.tagWorldRotation = quat.fromEulerAngles(tilt * MathUtils.DegToRad, 0, 0)
    const noteHost = createChildSceneObjectWithParentLayer("StandInsNote", this.getSceneObject())
    noteHost.getTransform().setWorldPosition(WellLitStandInTagsUI.NOTE_WORLD)
    noteHost.getTransform().setWorldRotation(this.tagWorldRotation)
    const content = addContentToElement(noteHost, {
      text: WellLitStandInTagsUI.NOTE_TEXT,
      textAlignment: TextAlignment.Left,
      textSize: WellLitStandInTagsUI.NOTE_SIZE,
      sizeOverride: WellLitStandInTagsUI.NOTE_RECT
    })
    content.wrapText = false
    content.useTextColorOverride = true
    content.textColorOverride = WellLitStandInTagsUI.NOTE_COLOR
    content.opacity = WellLitStandInTagsUI.NOTE_OPACITY
    this.contents.push(content)
    this.contentHosts.push(noteHost)
    this.noteHost = noteHost

    this.applyVisibility()
    this.createEvent("LateUpdateEvent").bind(() => this.keepTagsTilted())
  }

  /** Toggle every tag host (including hosts outside StandInTagsRoot). */
  public setTagsVisible(visible: boolean): void {
    this.visibilityRequested = true
    this.visible = !!visible
    this.applyVisibility()
  }

  public getTagsVisible(): boolean {
    return this.visible
  }

  /** Keep every tag lying on the bench even if its parent (the pipette) moves or rotates. */
  private keepTagsTilted(): void {
    for (let i = 0; i < this.contentHosts.length; i++) {
      const so = this.contentHosts[i]
      if (so && !isNull(so) && so.isEnabledInHierarchy) {
        so.getTransform().setWorldRotation(this.tagWorldRotation)
      }
      // UIKit's Text is VerticalOverflow.Truncate sized to one measured line, which drops
      // "stand-in"; keep it on Overflow (idempotent).
      const c = this.contents[i]
      const t = c ? c.textComponent : null
      if (t && !isNull(t) && t.verticalOverflow !== VerticalOverflow.Overflow) {
        t.verticalOverflow = VerticalOverflow.Overflow
      }
    }
  }

  private applyVisibility(): void {
    // The old per-object tag hosts stay hidden; only the one note follows the visibility flag.
    const hosts = this.validHosts.length > 0 ? this.validHosts : this.tagHosts || []
    for (let i = 0; i < hosts.length; i++) {
      const host = hosts[i]
      if (host) {
        host.enabled = false
      }
    }
    if (this.noteHost && !isNull(this.noteHost)) this.noteHost.enabled = this.visible
  }

  /** Test hook: the note's text, or "" when hidden. */
  public getNoteText(): string {
    return this.noteHost && !isNull(this.noteHost) && this.noteHost.isEnabledInHierarchy ? WellLitStandInTagsUI.NOTE_TEXT : ""
  }
}
