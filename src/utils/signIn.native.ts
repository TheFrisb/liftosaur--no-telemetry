// This build has no remote accounts, so there is nothing to sign in to. The Google and Apple SDKs
// are gone with it. Returning undefined rather than throwing keeps any straggling caller harmless.

export interface IGoogleSignInResult {
  idToken?: string;
  accessToken?: string;
}

export interface IAppleSignInResult {
  idToken: string;
  code?: string;
}

export async function SignIn_google(): Promise<IGoogleSignInResult | undefined> {
  return undefined;
}

export async function SignOut_google(): Promise<void> {
  return;
}

export async function SignIn_apple(): Promise<IAppleSignInResult | undefined> {
  return undefined;
}
