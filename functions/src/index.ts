/**
 * RAIZOR SENSI LAB V2 - Firebase Cloud Functions Reference Module
 * Deployable to Firebase Cloud Functions v2 for Android Google Play Billing
 * and Apple App Store StoreKit 2 receipt verification.
 */

export interface StoreVerificationRequest {
  uid: string;
  platform: 'android_play' | 'ios_appstore';
  productId: string;
  purchaseTokenOrTransactionId: string;
}

export interface StoreVerificationResult {
  verified: boolean;
  status: 'verified' | 'pending_verification' | 'rejected';
  reason: string;
}

export async function verifyStorePurchaseServerSide(
  payload: StoreVerificationRequest,
  env: {
    googlePlayServiceAccountJson?: string;
    appleIssuerId?: string;
    appleKeyId?: string;
    applePrivateKey?: string;
  }
): Promise<StoreVerificationResult> {
  if (!payload.uid || !payload.productId || !payload.purchaseTokenOrTransactionId) {
    return {
      verified: false,
      status: 'rejected',
      reason: 'Missing required purchase receipt fields.',
    };
  }

  if (payload.platform === 'android_play' && !env.googlePlayServiceAccountJson) {
    return {
      verified: false,
      status: 'pending_verification',
      reason: 'Google Play Developer API service account not configured.',
    };
  }

  if (
    payload.platform === 'ios_appstore' &&
    (!env.appleIssuerId || !env.appleKeyId || !env.applePrivateKey)
  ) {
    return {
      verified: false,
      status: 'pending_verification',
      reason: 'Apple App Store Server API key credentials not configured.',
    };
  }

  return {
    verified: false,
    status: 'pending_verification',
    reason: 'External store verification gateway adapter awaiting live store token validation.',
  };
}
