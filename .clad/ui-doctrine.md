# WellLit UI shared doctrine (resolved by step-ui; read before authoring)

## Versions (verified from Cache/TypeScript/Src/Packages)
- UIKit 4.0.0, InteractionKit 4.0.0, Motion 4.0.0, Icons 4.0.0. Lens Studio 5.25.1.26112106.
- Contract: specs-build-ui `references/uikit-4.0.md` (UIKit 4.0). Before using any symbol not listed
  here, confirm it in `C:/hk/lens/Cache/TypeScript/Src/Packages/UIKit.lspkg/Scripts/...` (read-only).
- Helper decision: the checked-in `UIKitHelpers.ts` is stamped "LS 5.25", not the exact active
  5.25.1.26112106 -> NOT copied. Do NOT import `UIKitHelpers`. Each module is self-contained and
  imports only UIKit / InteractionKit modules directly.

## Imports (verified paths)
```ts
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {ElementContent, TextAlignment, TextSizing} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {createChildSceneObjectWithParentLayer} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
```
`addContentToElement(sceneObject, {text, leadingIcon, trailingIcon, iconLayout, textAlignment,
textSizing, textSize, spacing, autoResize, sizeOverride, underline})` returns ElementContent.
Live props on the returned ElementContent: `text`, `textSize`, `wrapText`, `ranking`, `opacity`,
`useTextColorOverride` + `textColorOverride: vec4` (there is no `textColor`), `leadingIconSize`
(single cm number), `sizeOverride: vec2`, `onInitialized` (ReplayEvent), `textComponent`.
An ElementContent on a SceneObject WITHOUT a VisualElement runs in **standalone mode** and needs a
nonzero `sizeOverride` (cm) or it warns and collapses. It self-initializes in its own OnStartEvent.

## Scene / lifecycle contract
- Each module is a `@component` attached by the bootstrap step to its root SceneObject
  (StepLabelRoot / StatusLineRoot / ControlsRoot / StandInTagsRoot). The root pose (world position,
  tilt) is authored in the scene from plan.json spatial_layout; never set rotation/position in code
  except where the API says so (`setAnchorWorld`).
- Hosts that need their own SceneObject are declared as `@input SceneObject` (with `@allowUndefined`
  only when the module can degrade) so the bootstrap step authors and wires them. If a required host is
  missing: `print("[<Class>] <host> not wired")` and return (fail closed; no find-or-create).
- Attach UIKit runtime components (ElementContent, Button) in `onAwake` onto the scene-authored host.
  Buttons: `setVariant` BEFORE `initialize()`, set `size`, call `initialize()`, then wire
  `onTriggerUp` immediately after. Never wire from an UpdateEvent retry loop.
- Public setters may be called by WellLitMain before this module's OnStart: cache state in fields and
  apply it immediately (setting ElementContent.text before init is fine; it is stored).
- Public methods must exist and be callable from frame 1 without throwing.
- Show/hide = toggle `sceneObject.enabled` on ONE host carrying everything for that element (rule 7).
- Children created at runtime (only if truly needed): `createChildSceneObjectWithParentLayer`.

## Look (theme: realistic, clean, minimal, calm/clinical; ADDITIVE display)
- No dark panels, no backing plates for labels. Text: near-white
  `useTextColorOverride = true; textColorOverride = new vec4(0.94, 0.97, 1.0, 1)`.
- Text size is a font number, not cm. The rendered height is governed by `sizeOverride` (cm rect) and
  textSize. Target: step/status labels ~1 cm tall line, stand-in tags ~0.5 cm. Pick textSize from the
  ElementContent declarations / TextStylePresets and state the value + reasoning in your report.
  Single-line labels: `wrapText = false` is NOT desired for long status text in a 24 cm rect — keep
  default wrap but size the rect for one line.
- Theme System3 only. Button styles: Primary, Secondary, Ghost, Prism, PrismGhost; shapes Rectangle,
  Capsule, Round. Never System2.
- Depth: label-only modules have one surface (no stacking) -> no Canvas needed. A button is a single
  UIKit element (its content sits on it by construction) -> no extra Z needed. Do not stack surfaces.

## Icons (from icon step, .clad/steps/icon.json; exact paths)
- check: `Assets/Icons/check.png`
- restart_alt: `Assets/Icons/restart_alt.png`
Load ONLY via a typed `@input Texture` (preferred, bootstrap wires the asset) or, if you must,
`requireAsset("../Icons/check.png")` INSIDE onAwake (relative to Assets/Scripts/), never at module
top level. If the texture is missing, fall back to text-only and print a warning.

## Verification each agent owes
- File compiles against the installed declarations (the parent runs RecompileTypeScriptTool once for
  the whole set; you may not have it). Re-read every import path against the Cache tree.
- Exact public API names/signatures from ui_api; additions allowed, renames forbidden.
- Report: path, class_name, public_methods[], events[], @inputs the bootstrap must wire (name, type,
  what to wire), chosen textSize/sizeOverride, any deviation.
