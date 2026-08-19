export function Platform_isiOS(userAgent?: string): boolean {
  userAgent = userAgent || (typeof window !== "undefined" && window.navigator ? window.navigator.userAgent : "");
  return /iPhone|iPad|iPod/i.test(userAgent);
}

export function Platform_isAndroid(userAgent?: string): boolean {
  userAgent = userAgent || (typeof window !== "undefined" && window.navigator ? window.navigator.userAgent : "");
  return /Android/i.test(userAgent);
}

export interface IOnelinkLandingParams {
  id: string;
  type: "program" | "exercise" | "rep-max";
}

// Identifies the SEO page a OneLink click originated from, so AppsFlyer can carry it through the
// install (deferred deep link) and the native app can attribute the install to that page. The `id`
// has no slashes on purpose - it goes into deep_link_value, and the native side reconstructs the path
// from id + type, keeping web-cookie and native landing pages in the same format.
export function Platform_landingPageParams(pathname: string): IOnelinkLandingParams | undefined {
  const programMatch = pathname.match(/^\/programs\/([^/]+)$/);
  if (programMatch) {
    return { id: programMatch[1], type: "program" };
  }
  const exerciseMatch = pathname.match(/^\/exercises\/([^/]+)$/);
  if (exerciseMatch) {
    return { id: exerciseMatch[1], type: "exercise" };
  }
  const repMaxMatch = pathname.match(/^\/([a-z-]*rep-max-calculator)$/);
  if (repMaxMatch) {
    return { id: repMaxMatch[1], type: "rep-max" };
  }
  return undefined;
}

// Was a liftosaur.onelink.me (AppsFlyer) redirector carrying utm_*, pid, c, af_channel, af_ad,
// af_adset and deep_link_value. Now a plain store URL with no attribution parameters.
export function Platform_onelink(_noparams: boolean, type?: "ios" | "android"): string {
  return type === "android"
    ? "https://play.google.com/store/apps/details?id=com.liftosaur.www.twa"
    : "https://apps.apple.com/us/app/liftosaur-scriptable-workouts/id1661880849";
}
