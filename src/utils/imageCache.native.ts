// Inert. This used to re-fetch remote images with RNFS.downloadFile and hash them into a file://
// disk cache -- a second native HTTP transport, entirely outside OfflineClient_fetch.

export function ImageCache_initialUri(remoteUrl: string): string {
  return remoteUrl;
}

export function ImageCache_markMissing(_remoteUrl: string): void {}

export async function ImageCache_download(_remoteUrl: string): Promise<void> {}
