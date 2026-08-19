// Deliberately inert, matching src/utils/eventManager.ts. This used to be an MMKV-backed batch
// uploader to /api/batchevents that started a 30s timer at module import, retained up to 1000 failed
// events indefinitely, and flushed them once connectivity returned.

export function EventManager_isAvailable(): boolean {
  return false;
}

export function EventManager_log(_data: string): void {}

export function EventManager_flush(): Promise<void> {
  return Promise.resolve();
}

export type IEventManagerTelemetryHandler = (event: {
  name: string;
  timestamp: number;
  extra: Record<string, string>;
}) => void;

export function EventManager_initTelemetry(_handler: IEventManagerTelemetryHandler): void {}
