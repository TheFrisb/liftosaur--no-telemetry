import { useMemo, DependencyList } from "react";

// The label used to tag a memo-timing event streamed to the perf backend. Kept in the signature so
// its 18 call sites read unchanged; this is now a plain useMemo.
export function useTimedMemo<T>(_label: string, fn: () => T, deps: DependencyList): T {
  return useMemo(() => fn(), deps);
}
