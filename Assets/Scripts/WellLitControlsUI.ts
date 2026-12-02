import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {ElementContent, TextAlignment} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {WellLitMeshKit} from "./WellLitMeshKit"

/**
 * WellLitControlsUI — passive view for the two mutually exclusive bottom controls
 * ("Done" and "Start a new plate"). Holds no domain state: it renders what is pushed
 * (visibility / enabled) and reports intent through onDone / onNewPlate.
 *
 * Attached to ControlsRoot. Each button lives on its own scene-authored child host
 * (doneButtonHost, newPlateButtonHost); show/hide toggles that host's enabled flag.
 */
@component
export class WellLitControlsUI extends BaseScriptComponent {
  @input
  @hint("Scene-authored child of ControlsRoot that carries the Done button")
  doneButtonHost: SceneObject

  @input
  @hint("Scene-authored child of ControlsRoot that carries the Start a new plate button")
  newPlateButtonHost: SceneObject

  @input
  @allowUndefined
  @hint("Assets/Icons/check.png")
  doneIcon: Texture

  @input
  @allowUndefined
  @hint("Assets/Icons/restart_alt.png")
  newPlateIcon: Texture

  // Font size number (not cm). ~30 fits a single line inside a 1.6 cm tall button.
  private static readonly TEXT_SIZE = 30
  // Icon size in cm, kept under the 1.6 cm button height.
  private static readonly ICON_SIZE_CM = 0.8
  private static readonly TEXT_COLOR = new vec4(0.94, 0.97, 1.0, 1)
  // Additive display: no dark backing. Buttons use the transparent Ghost style plus a light outline.
  private static readonly OUTLINE_COLOR = new vec4(0.85, 0.95, 1.0, 1)
  private static readonly OUTLINE_W_CM = 0.09
  // Undo sits right of the 4 cm Done button with a 0.3 cm gap.
  private static readonly UNDO_W_CM = 2.6
  private static readonly UNDO_X_CM = 2 + 0.3 + 2.6 / 2

  private onDoneEvent = new Event<void>()
  public readonly onDone: PublicApi<void> = this.onDoneEvent.publicApi()

  private onUndoEvent = new Event<void>()
  public readonly onUndo: PublicApi<void> = this.onUndoEvent.publicApi()

  private onNewPlateEvent = new Event<void>()
  public readonly onNewPlate: PublicApi<void> = this.onNewPlateEvent.publicApi()

  private doneButton: Button | null = null
  private newPlateButton: Button | null = null
  private undoButton: Button | null = null
  private undoHost: SceneObject | null = null
  private doneContent: ElementContent | null = null
  private newPlateContent: ElementContent | null = null

  // Cached pushed state (applied on init; setters may run before onAwake finishes).
  private doneVisible = true
  private doneEnabled = true
  private newPlateVisible = false

  onAwake(): void {
    if (!this.doneButtonHost) {
      print("[WellLitControlsUI] doneButtonHost not wired")
      return
    }
    if (!this.newPlateButtonHost) {
      print("[WellLitControlsUI] newPlateButtonHost not wired")
      return
    }

    this.doneButton = this.buildButton(this.doneButtonHost, new vec3(4, 1.6, 1), "Ghost")
    this.doneButton.onTriggerUp.add(() => this.handleDone())
    this.doneContent = this.buildContent(this.doneButtonHost, "Done", this.doneIcon, "doneIcon")

    // Undo: a small text button right of Done, on its own child host of ControlsRoot.
    this.undoHost = global.scene.createSceneObject("UndoButtonHost")
    this.undoHost.setParent(this.getSceneObject())
    this.undoHost.getTransform().setLocalPosition(new vec3(WellLitControlsUI.UNDO_X_CM, 0, 0))
    this.undoHost.getTransform().setLocalRotation(quat.quatIdentity())
    this.undoButton = this.buildButton(this.undoHost, new vec3(WellLitControlsUI.UNDO_W_CM, 1.6, 1), "Ghost")
    this.undoButton.onTriggerUp.add(() => this.handleUndo())
    this.buildContent(this.undoHost, "Undo", null, "")

    this.newPlateButton = this.buildButton(this.newPlateButtonHost, new vec3(7.5, 1.6, 1), "Ghost")
    this.newPlateButton.onTriggerUp.add(() => this.handleNewPlate())
    this.newPlateContent = this.buildContent(
      this.newPlateButtonHost,
      "Start a new plate",
      this.newPlateIcon,
      "newPlateIcon"
    )

    this.applyState()
  }

  // ---- Public API -------------------------------------------------------

  public showDone(): void {
    this.doneVisible = true
    this.applyState()
  }

  public hideDone(): void {
    this.doneVisible = false
    this.applyState()
  }

  public setDoneEnabled(enabled: boolean): void {
    this.doneEnabled = enabled
    this.applyState()
  }

  public showNewPlate(): void {
    this.newPlateVisible = true
    this.applyState()
  }

  public hideNewPlate(): void {
    this.newPlateVisible = false
    this.applyState()
  }

  /** Test hook (LEAF): same path as pinching Done. */
  public pressDone(): void {
    this.handleDone()
  }

  /** Test hook (LEAF): same path as pinching Undo. */
  public pressUndo(): void {
    this.handleUndo()
  }

  /** Test hook (LEAF): same path as pinching Start a new plate. */
  public pressNewPlate(): void {
    this.handleNewPlate()
  }

  // ---- Internals --------------------------------------------------------

  private buildButton(host: SceneObject, size: vec3, style: string): Button {
    const button = host.createComponent(Button.getTypeName()) as Button
    button.setVariant({theme: "System3", shape: "Capsule", style: style})
    button.size = size
    button.initialize()
    this.addOutline(host, size)
    return button
  }

  /** Light rectangular outline in the button plane (XY, facing +Z), slightly behind the content. */
  private addOutline(host: SceneObject, size: vec3): void {
    const mat = WellLitMeshKit.tintedMaterial(WellLitControlsUI.OUTLINE_COLOR)
    const v = WellLitMeshKit.addVisual(
      host,
      "LightOutline",
      WellLitMeshKit.rectFrame(size.x, size.y, WellLitControlsUI.OUTLINE_W_CM),
      mat
    )
    const tr = v.getSceneObject().getTransform()
    tr.setLocalRotation(quat.angleAxis(Math.PI / 2, vec3.right()))
    tr.setLocalPosition(new vec3(0, 0, -0.02))
  }

  private buildContent(host: SceneObject, text: string, icon: Texture, inputName: string): ElementContent {
    if (!icon && inputName) {
      print("[WellLitControlsUI] " + inputName + " not wired; using text-only button")
    }
    const content = addContentToElement(
      host,
      icon
        ? {text: text, leadingIcon: icon, textAlignment: TextAlignment.Center, textSize: WellLitControlsUI.TEXT_SIZE}
        : {text: text, textAlignment: TextAlignment.Center, textSize: WellLitControlsUI.TEXT_SIZE}
    )
    if (icon) {
      content.leadingIconSize = WellLitControlsUI.ICON_SIZE_CM
    }
    content.wrapText = false
    content.useTextColorOverride = true
    content.textColorOverride = WellLitControlsUI.TEXT_COLOR
    return content
  }

  private applyState(): void {
    if (this.doneButton) {
      this.doneButton.inactive = !this.doneEnabled
    }
    if (this.doneButtonHost && this.doneButton) {
      this.doneButtonHost.enabled = this.doneVisible
    }
    // Undo shows and works with Done (running); it is hidden when the plate is loaded.
    if (this.undoButton) this.undoButton.inactive = !this.doneEnabled
    if (this.undoHost) this.undoHost.enabled = this.doneVisible
    if (this.newPlateButtonHost && this.newPlateButton) {
      this.newPlateButtonHost.enabled = this.newPlateVisible
    }
  }

  private handleDone(): void {
    if (!this.doneVisible || !this.doneEnabled) {
      return
    }
    this.onDoneEvent.invoke()
  }

  private handleUndo(): void {
    if (!this.doneVisible || !this.doneEnabled) {
      return
    }
    this.onUndoEvent.invoke()
  }

  private handleNewPlate(): void {
    if (!this.newPlateVisible) {
      return
    }
    this.onNewPlateEvent.invoke()
  }
}
