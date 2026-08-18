import RNFS from "react-native-fs";
import { UidFactory_generateUid } from "./generator";

const DIR = `${RNFS.DocumentDirectoryPath}/customexerciseimages`;

// The picker hands back a uri inside the cache directory, which Android is free to evict -- the
// image would silently vanish from the exercise later. Copy it into the app's documents directory so
// it survives, and return a file:// uri that LocalImageUri_resolve accepts.
export async function LocalImageStore_persist(uri: string, id: string): Promise<string> {
  await RNFS.mkdir(DIR);
  const src = uri.startsWith("file://") ? uri.replace("file://", "") : uri;
  const ext = (src.split(".").pop() || "png").split("?")[0].slice(0, 5);
  const dest = `${DIR}/${id}-${UidFactory_generateUid(6)}.${ext}`;
  await RNFS.copyFile(src, dest);
  return `file://${dest}`;
}
