import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {ElementContent, TextAlignment} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {createChildSceneObjectWithParentLayer} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"

/**
 * WellLitStandInTagsUI — passive view.
 * Puts a light "preview stand-in" label on each scene-authored tag host.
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
  private static readonly TEXT_COLOR = new vec4(0.94, 0.97, 1.0, 1)
  // Lift so the tilted rect's lower half clears the bench surface.
  private static readonly LIFT_CM = 0.15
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

    const text = this.tagText && this.tagText.length > 0 ? this.tagText : "preview stand-in"
    const size =
      this.tagTextSize > 0 && this.tagTextSize !== WellLitStandInTagsUI.LEGACY_SIZE && this.tagTextSize !== 60
        ? this.tagTextSize
        : 50
    const opacity = this.tagOpacity > 0 ? Math.min(1, this.tagOpacity) : 0.8
    const tilt = typeof this.tagTiltDeg === "number" && this.tagTiltDeg !== 0 ? this.tagTiltDeg : -65
    this.tagWorldRotation = quat.fromEulerAngles(tilt * MathUtils.DegToRad, 0, 0)

    for (let i = 0; i < hosts.length; i++) {
      const host = hosts[i]
      if (!host) {
        print("[WellLitStandInTagsUI] tagHosts[" + i + "] not wired - skipped")
        continue
      }
      const contentHost = createChildSceneObjectWithParentLayer("StandInTagContent", host)
      const ct = contentHost.getTransform()
      ct.setLocalPosition(new vec3(0, WellLitStandInTagsUI.LIFT_CM, 0))
      ct.setWorldRotation(this.tagWorldRotation)

      // Two short lines ("preview" / "stand-in") keep each tag ~6 cm wide so neighbouring tags
      // (hosts ~8 cm apart) and the Done button never collide.
      const display = text.indexOf("\n") < 0 && text.indexOf(" ") > 0 ? text.replace(" ", "\n") : text
      const content = addContentToElement(contentHost, {
        text: display,
        textAlignment: TextAlignment.Center,
        textSize: size,
        sizeOverride: WellLitStandInTagsUI.TAG_RECT
      })
      // No auto-wrap: line breaks are explicit (auto-wrap + vertical Truncate dropped "stand-in").
      content.wrapText = false
      content.useTextColorOverride = true
      content.textColorOverride = WellLitStandInTagsUI.TEXT_COLOR
      content.opacity = opacity
      this.contents.push(content)
      this.contentHosts.push(contentHost)
      this.validHosts.push(host)
    }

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
    // Before onAwake has collected hosts, fall back to the raw input array.
    const hosts = this.validHosts.length > 0 ? this.validHosts : this.tagHosts || []
    for (let i = 0; i < hosts.length; i++) {
      const host = hosts[i]
      if (host) {
        host.enabled = this.visible
      }
    }
  }
}
