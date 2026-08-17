// Hard off. The __DEV__/__PERF__ override is deliberately gone too -- leaving it would let a debug
// build re-enable the raw per-event network stream.

export function PerfEnabled_tier1(): boolean {
  return false;
}

export function PerfEnabled_tier2(): boolean {
  return false;
}

export function PerfEnabled_isEnabled(): boolean {
  return false;
}
