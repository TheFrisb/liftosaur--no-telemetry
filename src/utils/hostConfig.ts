import { Platform } from "react-native";

function baseHost(): string {
  // Never silently fall back to production if the global is missing.
  return (globalThis as { __HOST__?: string }).__HOST__ ?? "https://localhost.invalid";
}

export function HostConfig_imageHost(): string {
  if (Platform.OS === "web") {
    return "";
  }
  return baseHost();
}

export function HostConfig_resolveUrl(path: string): string {
  if (Platform.OS === "web" || !path.startsWith("/")) {
    return path;
  }
  return `${baseHost()}${path}`;
}
