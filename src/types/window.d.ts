/* eslint-disable @typescript-eslint/no-explicit-any */

// eslint-disable-next-line @typescript-eslint/naming-convention
interface Window {
  handleGapiLoad: () => void;
  disableCopying?: boolean;
  AppleID?: {
    auth: {
      signIn: () => Promise<{
        authorization: { code: string; id_token: string };
      }>;
      init: (args: { clientId: string; scope: string; redirectURI: string; usePopup: boolean }) => void;
    };
  };
  gtag(...args: any[]): void;
  rdt(command: "init", pixelId: string): void;
  rdt(command: "track", eventName: IRedditPixelStandardEvent | string, customData?: IRedditPixelCustomData): void;
  replaceState: (state: any) => void;
  isUndoing?: boolean;
  webeditor?: boolean;
  isPressingShiftCmdCtrl?: boolean;
  lftAndroidVersion?: number;
  lftAndroidAppVersion?: string;
  lftAndroidSafeInsetTop?: number;
  lftAndroidSafeInsetBottom?: number;
  lftAndroidSafeInsetLeft?: number;
  lftAndroidSafeInsetRight?: number;
  lftIosVersion?: string;
  lftIosAppVersion?: string;
  lftSystemDarkMode?: boolean;

  onYouTubeIframeAPIReady?: () => void;
  YT: typeof YT;
  tempUserId?: string;
  state?: IState;
}

declare namespace YT {
  class Player {
    constructor(element: string, options: YT.PlayerOptions): void;
    public loadVideoById(id: string): void;
    public stopVideo(): void;
  }

  // Player constructor options
  interface IPlayerOptions {
    height?: string;
    width?: string;
    videoId?: string;
    events?: {
      onReady?: (event: PlayerEvent) => void;
    };
  }
}
