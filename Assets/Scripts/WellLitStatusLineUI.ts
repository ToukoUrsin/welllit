import {ElementContent, TextAlignment, TextSizing} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"

const DEFAULT_TEXT = "Tap A1, then H12 to fit the plate."
const DEFAULT_TEXT_SIZE = 65
const DEFAULT_RECT = new vec2(26, 1.6)
const TEXT_COLOR = new vec4(0.94, 0.97, 1.0, 1)

/**
 * WellLitStatusLineUI — passive one-line status label.
 *
 * Attached to scene root `StatusLineRoot` (pose authored in the scene). Adds a
 * standalone UIKit ElementContent (no VisualElement, no backing plate) directly
 * on this SceneObject. Renders whatever text is pushed; holds no domain state.
 */
@component
export class WellLitStatusLineUI extends BaseScriptComponent {
  @input
  @hint("Text shown until setText() is called.")
  initialText: string = DEFAULT_TEXT

  @input
  @hint("Font size (typography units, not cm). Measured ~100 units per 1 cm cap height: 65 ~= 0.65 cm.")
  textSize: number = DEFAULT_TEXT_SIZE

  @input
  @hint("Label rect in cm (standalone ElementContent sizeOverride). Must be nonzero.")
  rectSize: vec2 = new vec2(26, 1.6)

  private content: ElementContent | null = null
  private currentText: string = DEFAULT_TEXT
  private textWasPushed: boolean = false
  private visible: boolean = true

  onAwake(): void {
    if (!this.textWasPushed) {
      this.currentText = this.initialText && this.initialText.length > 0 ? this.initialText : DEFAULT_TEXT
    }
    const size = this.textSize > 0 ? this.textSize : DEFAULT_TEXT_SIZE
    const rect =
      this.rectSize && this.rectSize.x > 0 && this.rectSize.y > 0 ? this.rectSize : DEFAULT_RECT

    this.content = addContentToElement(this.getSceneObject(), {
      text: this.currentText,
      textAlignment: TextAlignment.Center,
      textSizing: TextSizing.Hug,
      textSize: size,
      sizeOverride: rect
    })
    // Keep the status to one line (it sits behind the plate far edge).
    this.content.wrapText = false
    this.content.useTextColorOverride = true
    this.content.textColorOverride = TEXT_COLOR

    this.applyVisible()
  }

  /** Replace the status line text. Safe to call before OnStart. */
  setText(text: string): void {
    this.currentText = text === undefined || text === null ? "" : text
    this.textWasPushed = true
    if (this.content) {
      this.content.text = this.currentText
    }
  }

  /** Show or hide the whole status line (toggles this host SceneObject). */
  setVisible(visible: boolean): void {
    this.visible = visible
    this.applyVisible()
  }

  /** Last text pushed (or the initial text). */
  getText(): string {
    return this.currentText
  }

  /** Optional extra: adjust the font size at runtime. */
  setTextSize(size: number): void {
    if (!(size > 0)) return
    this.textSize = size
    if (this.content) {
      this.content.textSize = size
    }
  }

  private applyVisible(): void {
    const so = this.getSceneObject()
    if (so && so.enabled !== this.visible) {
      so.enabled = this.visible
    }
  }
}
