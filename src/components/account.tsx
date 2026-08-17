import { JSX } from "react";
import { View } from "react-native";
import { Text } from "./primitives/text";
import { IAccount } from "../models/account";
import { IDispatch } from "../ducks/types";
import { IState } from "../models/state";

interface IAccountProps {
  account?: IAccount;
  redirectUrl?: string;
  dispatch?: IDispatch;
  client: Window["fetch"];
  onSignIn?: (state: IState) => void;
  // App-only: renders a "Sign in with Email" button opening the email-auth modal
  // instead of the inline form. Kept as a callback so this (server-rendered)
  // module never imports react-navigation
  onOpenEmailAuth?: () => void;
}

// This build has no cloud accounts -- identity is a local, anonymous tempUserId -- so there is
// nothing to sign into and nothing to render beyond the heading.
export function Account(_props: IAccountProps): JSX.Element {
  return (
    <View style={{ minWidth: 256, maxWidth: 416, alignSelf: "center", width: "100%" }}>
      <Text className="mb-4 text-lg font-bold text-center">Account</Text>
    </View>
  );
}
