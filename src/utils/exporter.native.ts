import { Alert } from "react-native";
import RNFS from "react-native-fs";
import NativeLiftosaurShare from "../specs/NativeLiftosaurShare";

function mimeTypeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".json")) {
    return "application/json";
  }
  if (lower.endsWith(".csv")) {
    return "text/csv";
  }
  return "text/plain";
}

export function Exporter_toFile(filename: string, contents: string): void {
  exportToFile(filename, contents);
}

async function exportToFile(filename: string, contents: string): Promise<void> {
  const tempPath = `${RNFS.CachesDirectoryPath}/${filename}`;
  try {
    await RNFS.writeFile(tempPath, contents, "utf8");
    await NativeLiftosaurShare.shareFile(`file://${tempPath}`, filename, mimeTypeFromFilename(filename), filename);
  } catch (e) {
    const err = e as { message?: string };
    Alert.alert("Export failed", err.message ?? "Unknown error");
  } finally {
    // shareFile copied the file into its own FileProvider directory before returning, so the receiving
    // app reads that copy, not this one.
    try {
      if (await RNFS.exists(tempPath)) {
        await RNFS.unlink(tempPath);
      }
    } catch {}
  }
}
