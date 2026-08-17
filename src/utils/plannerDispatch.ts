import { ILensRecordingPayload, LensBuilder } from "lens-shmens";
import { IState, updateState } from "../models/state";
import { IDispatch } from "../ducks/types";
import { ILensDispatch } from "./useLensReducer";
import { IUndoRedoState, undoRedoMiddleware } from "../pages/builder/utils/undoredo";

// Deliberately inert. This used to map program-editor lens descs to ls-program-* logs, including
// per-keystroke text edits. The export stays so both call sites compile unchanged.
export function PlannerDispatch_logEditAction(
  _dispatch: IDispatch,
  _desc: string | undefined,
  _loggedOnce: Set<string>
): void {}

export function buildPlannerDispatch<T, S extends IUndoRedoState<T>, O = never>(
  dispatch: IDispatch,
  lensBuilder: LensBuilder<IState, S, {}, O>,
  plannerStateOrGetter: S | (() => S | undefined)
): ILensDispatch<S> {
  const getPlannerState = (): S | undefined =>
    typeof plannerStateOrGetter === "function" ? (plannerStateOrGetter as () => S | undefined)() : plannerStateOrGetter;
  const loggedOnce = new Set<string>();
  const plannerDispatch = (
    lensRecording: ILensRecordingPayload<S> | ILensRecordingPayload<S>[],
    desc: string
  ): void => {
    const lensRecordings = Array.isArray(lensRecording) ? lensRecording : [lensRecording];
    updateState(
      dispatch,
      lensRecordings.map((recording) => recording.prepend(lensBuilder)),
      desc || "Update state"
    );
    PlannerDispatch_logEditAction(dispatch, desc, loggedOnce);
    const changesCurrent = lensRecordings.some((recording) => recording.lens.from.some((f) => f === "current"));
    if (!(desc === "undo") && changesCurrent) {
      const current = getPlannerState();
      if (current != null) {
        undoRedoMiddleware(plannerDispatch, current);
      }
    }
  };
  return plannerDispatch;
}
