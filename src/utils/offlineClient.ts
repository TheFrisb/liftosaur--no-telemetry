// Single backstop for a serverless build: every Service call goes through this instead of fetch, so
// even a request site nobody remembered to remove emits nothing.
//
// It RESOLVES 503 rather than rejecting. Most call sites branch on response.ok or status === 200 and
// have soft-fail paths; a rejection escapes the ones that do not and surfaces as an unhandled error.
export const OfflineClient_fetch: Window["fetch"] = async () =>
  new Response(null, { status: 503, statusText: "Offline build" });
