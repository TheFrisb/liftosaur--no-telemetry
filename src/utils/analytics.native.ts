import { Platform } from "react-native";
import { IAttributionData } from "../models/state";

// Deliberately inert, matching src/utils/analytics.ts. This used to be the AppsFlyer SDK: initSdk
// with a hardcoded dev key, the install-conversion listener, deferred deep links, setCustomerUserId
// (which bound even the anonymous tempUserId), and af_add_to_cart / af_complete_registration /
// af_purchase events carrying revenue and product ids.

export interface IAnalyticsPurchaseEvent {
  productId: string;
  price: number;
  currency: string;
  transactionId?: string;
  transactionDate?: number;
}

export interface IAnalyticsInitOptions {
  userId?: string;
  onAttribution: (data: IAttributionData) => void;
  onLandingPage?: (landingPage: string) => void;
}

export function Analytics_initialize(_opts: IAnalyticsInitOptions): () => void {
  return () => undefined;
}

export function Analytics_setUserId(_userId: string): void {}

export function Analytics_trackFinishWorkout(): void {}

export function Analytics_trackSignUp(): void {}

export function Analytics_trackPurchase(_event: IAnalyticsPurchaseEvent): void {}

export const Analytics_platform = Platform.OS;

export type { IAttributionData };
