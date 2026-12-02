import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {ElementContent, TextAlignment} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {createChildSceneObjectWithParentLayer} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"

/**
 * WellLitStepLabelUI — passive, compact step label (no backing plate).
 *
 * Attached to the scene-authored root `StepLabelRoot`; its world pose (bench tilt) is authored in the scene.
 * A standalone UIKit ElementContent (no VisualElement, sized by `sizeOverride`) renders the text,
 * left-aligned. Standalone content is centred on its host, so the content lives on one runtime child
 * shifted +X by half the rect width (+ `xOffset`): the text starts at the root origin and the block is
 * vertically centred on the anchor row.
 *
 * Display is compacted to one item per line: "<Sample> · <dilution> · <n> of <N>" renders as
 * "<Sample>" / "<dilution>" / "<n> of <N>"; two-sentence messages render one sentence per line.
 * The block is fitted to `maxWidthCm` (the bench gap between the plate's right edge and the resting
 * pipette): it is measured with Text.getBoundingBox() and uniformly scaled down about its left edge
 * so it never crosses the pipette.
 * getText() always returns the exact single-line string passed to setText.
 */
@component
export class WellLitStepLabelUI extends BaseScriptComponent {
  @input
  @hint("Text shown at start (WellLitMain normally pushes text via setText).")
  initialText: string = ""

  @input
  @hint("UIKit font size (typography units, not cm). Measured ~100 units per 1 cm cap height: 90 ~= 0.9 cm.")
  textSize: number = 90

  @input
  @hint("Label rect width in cm (wrap width for messages without the count pattern).")
  rectWidth: number = 15

  @input
  @hint("Label rect height in cm (two lines).")
  rectHeight: number = 3.6

  @input
  @hint("Extra local X shift (cm) of the text start relative to the root origin.")
  xOffset: number = 0

  @input
  @hint("Max label block width in cm (gap between plate edge and resting pipette). Text is scaled down to fit.")
  maxWidthCm: number = 10.3

  // First-build serialized values (one long 0.5 cm line); treated as "use the new defaults".
  private static readonly LEGACY_SIZE = 48
  private static readonly LEGACY_WIDTH = 16
  private static readonly LEGACY_HEIGHT = 1.2

  private content: ElementContent | null = null
  private contentHost: SceneObject | null = null
  private fitPivot: SceneObject | null = null
  private pulseLeft = 0
  private static readonly PULSE_SECONDS = 0.35
  private static readonly PULSE_GAIN = 0.15
  private layoutWidth: number = 15
  private currentText: string = ""
  private textInitializedFromInput: boolean = false

  onAwake(): void {
    if (!this.textInitializedFromInput) {
      this.currentText = this.initialText ?? ""
    }

    // Guard serialized-unset (0) and legacy first-build values.
    const width = this.rectWidth > 0 && this.rectWidth !== WellLitStepLabelUI.LEGACY_WIDTH ? this.rectWidth : 15
    const height =
      this.rectHeight > 0 && Math.abs(this.rectHeight - WellLitStepLabelUI.LEGACY_HEIGHT) > 0.01 ? this.rectHeight : 3.6
    const size = this.textSize > 0 && this.textSize !== WellLitStepLabelUI.LEGACY_SIZE ? this.textSize : 90

    const root = this.getSceneObject()
    // Pivot at the text's left edge: scaling it shrinks the block toward the plate, never past maxWidthCm.
    const pivot = createChildSceneObjectWithParentLayer("StepLabelFit", root)
    pivot.getTransform().setLocalPosition(new vec3(this.xOffset || 0, 0, 0))
    this.fitPivot = pivot
    this.layoutWidth = width
    const host = createChildSceneObjectWithParentLayer("StepLabelContent", pivot)
    host.getTransform().setLocalPosition(new vec3(width / 2, 0, 0))
    this.contentHost = host

    const content = addContentToElement(host, {
      text: WellLitStepLabelUI.formatForDisplay(this.currentText),
      textAlignment: TextAlignment.Left,
      textSize: size,
      sizeOverride: new vec2(width, height)
    })
    content.useTextColorOverride = true
    content.textColorOverride = new vec4(0.94, 0.97, 1.0, 1)
    this.content = content
    this.applyDisplay()
    // UIKit creates its Text lazily with VerticalOverflow.Truncate sized to one measured line,
    // which drops the second line; keep it on Overflow (idempotent, cheap).
    content.onInitialized.add(() => this.ensureMultiline())
    this.createEvent("LateUpdateEvent").bind(() => {
      this.ensureMultiline()
      this.fitToWidth()
    })
  }

  private ensureMultiline(): void {
    const t = this.content ? this.content.textComponent : null
    if (t && !isNull(t) && t.verticalOverflow !== VerticalOverflow.Overflow) {
      t.verticalOverflow = VerticalOverflow.Overflow
    }
  }

  /** Scale the block (about its left edge) so its measured width stays within maxWidthCm. */
  private fitToWidth(): void {
    const t = this.content ? this.content.textComponent : null
    if (!t || isNull(t) || !this.fitPivot) return
    const maxW = this.maxWidthCm > 0 ? this.maxWidthCm : 10.3
    let w = 0
    try {
      const r = t.getBoundingBox()
      w = r.right - r.left
    } catch (e) {
      w = 0
    }
    if (!(w > 0.01)) return
    let f = Math.min(1, maxW / w)
    // One-shot pulse (look-back): grows from the left edge so it never reaches over the plate.
    if (this.pulseLeft > 0) {
      this.pulseLeft = Math.max(0, this.pulseLeft - getDeltaTime())
      const k = 1 - this.pulseLeft / WellLitStepLabelUI.PULSE_SECONDS
      f *= 1 + WellLitStepLabelUI.PULSE_GAIN * Math.sin(Math.PI * k)
    }
    const tr = this.fitPivot.getTransform()
    if (Math.abs(tr.getLocalScale().x - f) > 0.001) tr.setLocalScale(new vec3(f, f, f))
  }

  /** Pulse the label once (scale 1 -> 1.15 -> 1 over 0.35 s). */
  public pulse(): void {
    this.pulseLeft = WellLitStepLabelUI.PULSE_SECONDS
  }

  /** Current fit scale (1 = full size). Text height is roughly textSize/100 cm times this. */
  public getFitScale(): number {
    return this.fitPivot ? this.fitPivot.getTransform().getLocalScale().x : 1
  }

  /**
   * Flat bench label: three short lines (well + contents / dilution / count), so it stays narrow.
   */
  public static formatForDisplay(text: string): string {
    if (!text) return ""
    // Voice feedback: '<step label> · Heard "done"' -> the step label, then 'Heard "done"' on its own last line
    // (last, so it never reaches toward the pipette stand and its tag behind the label).
    const heard = /^(.+) · (Heard "[^"]*")$/.exec(text)
    if (heard) return WellLitStepLabelUI.formatForDisplay(heard[1]) + "\n" + heard[2]
    // "<well> · <group> · <dilution> · <n> of <N>" -> "<well> · <group>" / "<dilution>" / "<n> of <N>"
    // (QC has no dilution: "<well> · <group>" / "<n> of <N>").
    const sep = " · "
    if (text.indexOf(sep) > 0) {
      const parts = text.split(sep).map((x) => x.trim()).filter((x) => x.length > 0)
      if (parts.length >= 3) return [parts[0] + sep + parts[1]].concat(parts.slice(2)).join("\n")
      if (parts.length === 2) return parts.join("\n")
    }
    // Two sentences: break after the first ". " / "! " / "? ".
    const s = /^(.+?[.!?])\s+(\S.*)$/.exec(text)
    if (s && s[1].length >= 4 && s[2].length >= 4) return s[1] + "\n" + s[2]
    return text
  }

  /** Lines are laid out as-is (no auto-wrap); fitToWidth() keeps the block inside maxWidthCm. */
  private applyDisplay(): void {
    if (!this.content) return
    this.content.wrapText = false
    this.content.text = WellLitStepLabelUI.formatForDisplay(this.currentText)
  }

  /** Replace the label text. Safe before init (value is cached and applied on build). */
  public setText(text: string): void {
    this.currentText = text ?? ""
    this.textInitializedFromInput = true
    this.applyDisplay()
  }

  /** Move the root to a world position; rotation (scene-authored tilt) is kept. */
  public setAnchorWorld(position: vec3, yawRad?: number): void {
    if (!position) return
    const tr = this.getSceneObject().getTransform()
    if (!this.baseRotation) this.baseRotation = tr.getWorldRotation()
    tr.setWorldPosition(position)
    // Turn with the fitted plate (yaw about world up), keeping the scene-authored bench tilt.
    if (yawRad !== undefined) tr.setWorldRotation(quat.angleAxis(yawRad, vec3.up()).multiply(this.baseRotation))
  }
  private baseRotation: quat | null = null

  /** Show/hide the whole label by toggling the host root. */
  public setVisible(visible: boolean): void {
    this.getSceneObject().enabled = visible
  }

  /** Exact original single-line string passed to setText. */
  public getText(): string {
    return this.currentText
  }

  /** Optional: change font size at runtime. */
  public setTextSize(size: number): void {
    if (!(size > 0)) return
    this.textSize = size
    if (this.content) this.content.textSize = size
  }
}
