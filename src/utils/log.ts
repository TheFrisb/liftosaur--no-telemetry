import { IAffiliateData } from "../types";

// Deliberately inert, like src/utils/posthog.ts. The signature is kept so its ~20 call sites compile
// unchanged; this build sends nothing to /api/log.

export function LogUtils_log(
  _user: string,
  _action: string,
  _affiliates: Partial<Record<string, IAffiliateData>>,
  _subscriptions: string[],
  _referrer?: string,
  _landingPage?: string,
  _detail?: string
): void {}
