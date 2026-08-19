import type { Service } from "../api/service";

// Deliberately inert. The signatures are kept so the ~200 call sites across the app compile and read
// unchanged; this build transmits no analytics of any kind.

export function track(_args: {
  name?: string;
  redditname?: string;
  googlename?: string;
  extra?: Record<string, string | number>;
}): void {}

export function lgDebug(_name: string, _userId: string, _extra?: Record<string, string | number>): void {}

export function lg(
  _name: string,
  _extra?: Record<string, string | number>,
  _service?: Service,
  _tempUserId?: string,
  _timestamp?: number
): void {}
