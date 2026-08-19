import { IState } from "./state";
import { WhatsNew_doesHaveNewUpdates } from "./whatsnew";

export type IOnloadModal = "whatsnew" | "hearaboutus";

export function OnloadModal_shouldShowWhatsNew(state: IState): boolean {
  return state.storage.whatsNew != null && WhatsNew_doesHaveNewUpdates(state.storage.whatsNew);
}

// "How did you hear about us?" is marketing attribution. Its answer was only ever consumed by the
// event logger, which is a no-op in this build, so the survey asked the user for data that goes
// nowhere -- up to three times.
export function OnloadModal_shouldShowHearAboutUs(_state: IState): boolean {
  return false;
}

export function OnloadModal_getNext(state: IState): IOnloadModal | undefined {
  if (OnloadModal_shouldShowWhatsNew(state)) {
    return "whatsnew";
  }
  if (OnloadModal_shouldShowHearAboutUs(state)) {
    return "hearaboutus";
  }
  return undefined;
}
