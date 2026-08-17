// Custom-exercise images carry arbitrary URLs in settings.exercises[].smallImageUrl/largeImageUrl,
// and those arrive not only from the picker but from any imported program or storage JSON. Rendering
// one used to hand the URL straight to Fresco, and ImageCache additionally re-fetched it with
// RNFS.downloadFile -- two native HTTP transports that never pass through OfflineClient_fetch, so
// neither a `fetch(` grep nor a hostname grep finds them.
//
// This build renders local sources only. Photos the user picked themselves are file:/content:/data:
// and still work; anything that would hit the network resolves to undefined and falls back to the
// placeholder.
export function LocalImageUri_resolve(uri: string): string | undefined {
  if (uri.startsWith("file:") || uri.startsWith("content:") || uri.startsWith("data:")) {
    return uri;
  }
  return undefined;
}
