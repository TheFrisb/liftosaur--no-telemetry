// Web keeps the picked uri as-is; the browser holds it for the lifetime of the page.
export async function LocalImageStore_persist(uri: string, _id: string): Promise<string> {
  return uri;
}
