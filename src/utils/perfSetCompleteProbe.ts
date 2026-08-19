// Deliberately inert. This was a shipped "TEMP DIAGNOSTIC" that targeted two hardcoded production
// user ids and, for them, reported a per-tap React commit/render breakdown including the prop key
// paths that defeated each memo. The target list is gone with it.
//
// PerfProbe_isTarget/isRecording returning false also short-circuits usePerfWhyRender's deep prop
// diffing and perfProbeSubtree, so those stay cheap.

type IProfilerPhase = "mount" | "update" | "nested-update";

export function PerfProbe_isTarget(): boolean {
  return false;
}

export function PerfProbe_isRecording(): boolean {
  return false;
}

export function PerfProbe_onAction(_label: string, _reducerMs: number): void {}

export function PerfProbe_onCommit(_id: string, _phase: IProfilerPhase, _durationMs: number): void {}

export function PerfProbe_recordRender(_component: string, _changedKeys: string[]): void {}
