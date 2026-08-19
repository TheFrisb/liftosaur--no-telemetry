import { Dictionary, LogArgument } from "rollbar";

export const exceptionIgnores = [
  "Script error",
  "Failed to fetch",
  "Failed to register a ServiceWorker",
  "The element has no supported sources",
  "The operation was aborted",
  "FetchEvent.respondWith received an error",
  "play() failed because the user",
  "play() request was interrupted",
  "The request is not allowed by the user agent or the platform",
  "Load failed",
  "Function timed out",
  "is out of range for changeset",
  "when attempting to fetch resource",
  "Selection points outside of document",
  "Invalid position",
  "outdated_client_storage",
  '{"isTrusted":true}',
  "Unable to resolve host",
  "connection closed",
  "Invalid change range",
  "Empty response from API",
  "_AutofillCallbackHandler",
  "Incorrect locale information provided",
  "chrome-extension://",
];

export function RollbarUtils_checkIgnore(isUncaught: boolean, args: LogArgument[], item: Dictionary): boolean {
  const firstArg = args[0];
  const message = typeof firstArg === "object" && "message" in firstArg ? firstArg.message : firstArg;
  if (message && typeof message === "string" && exceptionIgnores.some((i) => message.indexOf(i) !== -1)) {
    return true;
  }
  return false;
}

// Defence in depth. Nothing in src/ reaches for an ambient `Rollbar` global anymore, but several call
// sites used to do so without a typeof guard, and the web HTML shells can still define one. Installing
// an inert object guarantees a stray reference degrades to a no-op instead of a ReferenceError.
export function RollbarUtils_installInertGlobal(): void {
  const noop = (): void => {};
  (globalThis as { Rollbar?: unknown }).Rollbar = {
    error: noop,
    warning: noop,
    warn: noop,
    info: noop,
    debug: noop,
    critical: noop,
    log: noop,
    configure: noop,
  };
}
