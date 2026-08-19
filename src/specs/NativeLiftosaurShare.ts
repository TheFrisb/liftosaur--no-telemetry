import type { TurboModule } from "react-native";
import { TurboModuleRegistry } from "react-native";

// eslint-disable-next-line @typescript-eslint/naming-convention
export interface Spec extends TurboModule {
  shareFile(path: string, fileName: string, mimeType: string, title: string): Promise<void>;
  shareLog(): Promise<void>;
}

export default TurboModuleRegistry.getEnforcing<Spec>("LiftosaurShare");
