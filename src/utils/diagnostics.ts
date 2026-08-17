/* eslint-disable @typescript-eslint/no-explicit-any */
import type { IState } from "../models/state";

const MAX_ACTIONS = 31;

interface IDiagnosticsAction {
  type: string;
  time?: string;
  desc?: string;
  ts?: number;
  [key: string]: any;
}

let lastActions: IDiagnosticsAction[] = [];
let lastValidationErrors: string[] | undefined;

// Defence in depth: this retained the entire IState so Rollbar's transform could upload it. Its only
// consumer is gone, so it no longer holds a reference at all. The action ring below stays -- it is a
// purely local debug aid.
export function Diagnostics_setLastState(_state: IState): void {}

export function Diagnostics_recordAction(action: IDiagnosticsAction): void {
  lastActions = [{ ...action, ts: Date.now() }, ...lastActions.slice(0, MAX_ACTIONS - 1)];
}

export function Diagnostics_getLastActions(): IDiagnosticsAction[] {
  return lastActions;
}

export function Diagnostics_setLastValidationErrors(errors: string[]): void {
  lastValidationErrors = errors;
}

export function Diagnostics_getLastValidationErrors(): string[] | undefined {
  return lastValidationErrors;
}
