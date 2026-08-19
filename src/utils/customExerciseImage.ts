import { ImageSourcePropType } from "react-native";
import { BundledImages_exerciseSource } from "./bundledImages";
import { LocalImageUri_resolve } from "./localImageUri";

// Custom-exercise images come from three places: the bundled catalog (a library pick stores a
// /externalimages/... path), a photo the user chose (file:/content:), or an arbitrary URL that
// arrived via imported JSON. Only the first two can render in this build.
export function CustomExerciseImage_source(url: string | undefined): ImageSourcePropType | undefined {
  if (!url) {
    return undefined;
  }
  const bundled = BundledImages_exerciseSource(url);
  if (bundled != null) {
    return bundled;
  }
  const local = LocalImageUri_resolve(url);
  return local != null ? { uri: local } : undefined;
}
