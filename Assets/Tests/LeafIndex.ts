import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {WellLitC1FitScenario} from "./WellLitC1FitScenario"
import {WellLitC1bFitAnyPoseScenario} from "./WellLitC1bFitAnyPoseScenario"
import {WellLitC2RightWellScenario} from "./WellLitC2RightWellScenario"
import {WellLitC2bPipetteDragScenario} from "./WellLitC2bPipetteDragScenario"
import {WellLitC3WrongWellScenario} from "./WellLitC3WrongWellScenario"
import {WellLitC4LookAwayScenario} from "./WellLitC4LookAwayScenario"
import {WellLitC4bCameraTurnScenario} from "./WellLitC4bCameraTurnScenario"
import {WellLitC5WholePlateScenario} from "./WellLitC5WholePlateScenario"
import {WellLitC6RackArrowScenario} from "./WellLitC6RackArrowScenario"
import {WellLitC7VoiceDoneScenario} from "./WellLitC7VoiceDoneScenario"
import {WellLitC8UndoScenario} from "./WellLitC8UndoScenario"
import {WellLitD1DesignScenario} from "./WellLitD1DesignScenario"
import {WellLitE1HitRuleSweepScenario} from "./WellLitE1HitRuleSweepScenario"
import {WellLitE2TipNoiseSweepScenario} from "./WellLitE2TipNoiseSweepScenario"
import {WellLitE3FitErrorSweepScenario} from "./WellLitE3FitErrorSweepScenario"
import {WellLitF1MouseDragScenario} from "./WellLitF1MouseDragScenario"
import {WellLitF2MouseDragFromRestScenario} from "./WellLitF2MouseDragFromRestScenario"
import {WellLitX1RecordingCoordsScenario} from "./WellLitX1RecordingCoordsScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "c1-fit", typename: WellLitC1FitScenario.getTypeName()},
    {id: "c1b-fit-any-pose", typename: WellLitC1bFitAnyPoseScenario.getTypeName()},
    {id: "c2-right-well", typename: WellLitC2RightWellScenario.getTypeName()},
    {id: "c2b-pipette-drag", typename: WellLitC2bPipetteDragScenario.getTypeName()},
    {id: "c3-wrong-well", typename: WellLitC3WrongWellScenario.getTypeName()},
    {id: "c4-look-away", typename: WellLitC4LookAwayScenario.getTypeName()},
    {id: "c4b-camera-turn", typename: WellLitC4bCameraTurnScenario.getTypeName()},
    {id: "c5-whole-plate", typename: WellLitC5WholePlateScenario.getTypeName(), parameters: {paced: {default: "false", type: "enum", options: ["false", "true"]}}},
    {id: "c6-rack-arrow", typename: WellLitC6RackArrowScenario.getTypeName()},
    {id: "c7-voice-done", typename: WellLitC7VoiceDoneScenario.getTypeName(), parameters: {paced: {default: "false", type: "enum", options: ["false", "true"]}}},
    {id: "c8-undo", typename: WellLitC8UndoScenario.getTypeName()},
    {id: "d1-design-checks", typename: WellLitD1DesignScenario.getTypeName()},
    {id: "e1-hit-rule-sweep", typename: WellLitE1HitRuleSweepScenario.getTypeName()},
    {id: "e2-tip-noise-sweep", typename: WellLitE2TipNoiseSweepScenario.getTypeName()},
    {id: "e3-fit-error-sweep", typename: WellLitE3FitErrorSweepScenario.getTypeName()},
    {id: "f1-mouse-drag", typename: WellLitF1MouseDragScenario.getTypeName()},
    {id: "f2-mouse-drag-from-rest", typename: WellLitF2MouseDragFromRestScenario.getTypeName()},
    {id: "x1-recording-coords", typename: WellLitX1RecordingCoordsScenario.getTypeName()},
  ]
}
