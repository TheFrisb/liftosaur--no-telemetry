import { HostConfig_resolveUrl } from "./hostConfig";

// Every illustration this module used to warm is now compiled into the APK, so there is nothing to
// preload. The old version issued a raw fetch() plus Image.prefetch() against the remote host and
// cached the result as a data URI in memory -- so a cold first launch hit the network from
// ScreenFirst before the user had touched anything, and the cache was empty again on every restart.
// Render sites now use BundledImages_resolve, which returns the bundled asset directly.
export async function ImagePreloader_preload(_path: string): Promise<boolean> {
  return true;
}

export function ImagePreloader_uri(path: string): string {
  return HostConfig_resolveUrl(path);
}

export function ImagePreloader_clear(): void {}

export const ImagePreloader_dynocoach: string = "/images/dinocoach.svg";

export const ImagePreloader_dynoflex: string = "/images/dinoflex.svg";

export const ImagePreloader_dynohappy: string = "/images/dinohappy.svg";

export const ImagePreloader_images: Record<string, unknown> = {};
