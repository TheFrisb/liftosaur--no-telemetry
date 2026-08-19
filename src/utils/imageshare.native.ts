import { Alert } from "react-native";
import RNFS from "react-native-fs";
import NativeLiftosaurShare from "../specs/NativeLiftosaurShare";
import { captureRef } from "react-native-view-shot";

export class ImageShareUtils {
  constructor(
    private readonly path: string,
    private readonly fileName: string
  ) {}

  public static async generateImageDataUrl(
    ref: unknown,
    options?: { width?: number; height?: number; useRenderInContext?: boolean }
  ): Promise<string> {
    const path = await captureRef(ref as Parameters<typeof captureRef>[0], {
      format: "png",
      quality: 1,
      result: "tmpfile",
      useRenderInContext: options?.useRenderInContext ?? true,
      ...(options?.width != null ? { width: options.width } : null),
      ...(options?.height != null ? { height: options.height } : null),
    });
    return path.startsWith("file://") ? path : `file://${path}`;
  }

  public async shareOrDownload(): Promise<void> {
    try {
      await NativeLiftosaurShare.shareFile(this.path, this.fileName, "image/png", this.fileName);
    } catch (e) {
      const err = e as { message?: string };
      Alert.alert("Share failed", err.message ?? "Unknown error");
    } finally {
      await ImageShareUtils.cleanup(this.path);
    }
  }

  private static async cleanup(uri: string): Promise<void> {
    const path = uri.startsWith("file://") ? uri.slice("file://".length) : uri;
    if (!path.startsWith(RNFS.CachesDirectoryPath) && !path.startsWith(RNFS.TemporaryDirectoryPath)) {
      return;
    }
    try {
      if (await RNFS.exists(path)) {
        await RNFS.unlink(path);
      }
    } catch {}
  }
}
