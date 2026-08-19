import type { JSX } from "react";
import { View } from "react-native";
import { Text } from "../primitives/text";

export function HelpAccount(): JSX.Element {
  return (
    <View>
      <Text className="pb-2 text-xl font-semibold">Settings - Account</Text>
      <Text className="pb-2 text-sm">
        This build has no cloud accounts. Your identity is a local anonymous id, and everything stays on this device.
      </Text>
      <Text className="pb-2 text-sm">
        You can keep several separate local accounts here and switch between them - each one has its own programs and
        history.
      </Text>
      <Text className="pb-2 text-sm">
        Because nothing is synced, <Text className="text-sm font-bold">exporting your data is your only backup</Text>.
        Use Settings - Export to save a JSON file somewhere safe, and do it regularly.
      </Text>
    </View>
  );
}
