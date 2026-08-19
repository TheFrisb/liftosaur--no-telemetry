export interface IWhatsNewEntry {
  dateStr: string;
  title: string;
  body: string;
}

// CHANGELOG.md is upstream Liftosaur's product release notes: 1669 lines and 87KB of bundle describing
// accounts, cloud sync, subscriptions, the App Store and social sharing -- none of which exist in this
// build. Returning nothing keeps it out of the APK and leaves WhatsNew_doesHaveNewUpdates permanently
// false, so the on-load modal never fires.
export function WhatsNewParser_parseAll(): IWhatsNewEntry[] {
  return [];
}
