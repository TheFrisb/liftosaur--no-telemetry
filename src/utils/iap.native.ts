import {
  IIapActiveSubscription,
  IIapAdapter,
  IIapInAppProduct,
  IIapPurchase,
  IIapPurchaseError,
  IIapRequestSubscriptionArgs,
  IIapSubscriptionProduct,
} from "./iapAdapter";

// Inert. react-native-iap dragged Play Billing in, which drags Google's CCT telemetry pipeline
// (transport-backend-cct, firebase-encoders) and registers TransportBackendDiscovery plus its
// alarm/job schedulers into the merged manifest -- a batched background uploader to Google. Premium
// is unconditionally on in this build, so there is nothing to purchase and nothing lost.

export class IapAdapter implements IIapAdapter {
  public async initConnection(): Promise<void> {}
  public async endConnection(): Promise<void> {}
  public async fetchSubscriptions(_skus: string[]): Promise<IIapSubscriptionProduct[]> {
    return [];
  }
  public async fetchInAppProducts(_skus: string[]): Promise<IIapInAppProduct[]> {
    return [];
  }
  public async getProductPrice(_productId: string): Promise<{ price?: number; currency?: string }> {
    return {};
  }
  public async getAvailablePurchases(): Promise<IIapPurchase[]> {
    return [];
  }
  public async getActiveSubscriptions(): Promise<IIapActiveSubscription[]> {
    return [];
  }
  public async requestSubscription(_args: IIapRequestSubscriptionArgs): Promise<void> {}
  public async openManageSubscriptions(): Promise<void> {}
  public async requestInAppProduct(_args: { sku: string }): Promise<void> {}
  public async finishTransaction(_purchase: IIapPurchase): Promise<void> {}
  public async getReceiptDataIOS(): Promise<string | undefined> {
    return undefined;
  }
  public async getReceiptIOS(): Promise<string | undefined> {
    return undefined;
  }
  public async presentCodeRedemptionSheetIOS(): Promise<boolean> {
    return false;
  }
  public onPurchaseUpdated(_handler: (purchase: IIapPurchase) => void): () => void {
    return () => {};
  }
  public onPurchaseError(_handler: (error: IIapPurchaseError) => void): () => void {
    return () => {};
  }
}
