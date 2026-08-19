// Web is a browser: remote image URLs are normal there, so this is a passthrough.
// See localImageUri.native.ts for why native refuses them.
export function LocalImageUri_resolve(uri: string): string | undefined {
  return uri;
}
