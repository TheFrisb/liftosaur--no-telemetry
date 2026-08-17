import { ISubscription } from "../types";
import { IIapActiveSubscription } from "./iapAdapter";

export type ISubscriptionPlanState =
  | "none"
  | "loading"
  | "subscriber"
  | "cancelled"
  | "lifetime"
  | "freeaccess"
  | "premium"
  | "otherstore";

export type ISubscriptionPlanKind = "monthly" | "yearly";

export interface IDerivedSubscriptionPlan {
  state: ISubscriptionPlanState;
  plan?: ISubscriptionPlanKind;
  expirationDate?: number;
  autoRenew?: boolean;
  // Set when the user has queued a switch to a different plan that takes effect at expirationDate.
  pendingPlan?: ISubscriptionPlanKind;
  // For state "otherstore": the store the subscription must be managed on (it was bought on the other platform).
  managedOn?: "apple" | "google";
}

export function SubscriptionPlan_planFromProductId(productId: string): ISubscriptionPlanKind | undefined {
  if (productId.indexOf("year") !== -1) {
    return "yearly";
  }
  if (productId.indexOf("mont") !== -1) {
    return "monthly";
  }
  return undefined;
}

export function SubscriptionPlan_derive(_args: {
  subscription: ISubscription;
  status?: IIapActiveSubscription[];
  ownedLifetime?: boolean;
  isNative: boolean;
  isIos?: boolean;
}): IDerivedSubscriptionPlan {
  // Premium is unconditionally on in this build and there is no store or server to ask, so report it
  // directly. The old logic returned {state:"loading"} on native whenever the store status was
  // undefined, which -- with react-native-iap removed -- would leave the Account screen spinning on
  // "Checking your subscription..." forever.
  return { state: "premium" };
}
