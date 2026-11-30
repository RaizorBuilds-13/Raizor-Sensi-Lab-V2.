import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { CheckCircle2, LogIn, LogOut, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import type {
  PurchaseRecord,
  SavedConfigurationRecord,
  UserProfileRecord,
} from '../types/domain';
import { auth, signInWithGoogle, signOutUser } from '../firebase';
import { submitPurchasePendingToFirestore } from '../services/firestoreSync';

interface AccountBillingViewProps {
  firebaseUser: User | null;
  userProfile: UserProfileRecord | null;
  savedConfigs: SavedConfigurationRecord[];
  purchases: PurchaseRecord[];
  onDeleteConfig: (id: string) => Promise<void>;
  onRefreshAccountData: () => Promise<void>;
}

export const AccountBillingView: React.FC<AccountBillingViewProps> = ({
  firebaseUser,
  userProfile,
  savedConfigs,
  purchases,
  onDeleteConfig,
  onRefreshAccountData,
}) => {
  const [storePlatform, setStorePlatform] = useState<'android_play' | 'ios_appstore'>('android_play');
  const [transactionId, setTransactionId] = useState('');
  const [billingStatus, setBillingStatus] = useState<string | null>(null);
  const [billingCapabilities, setBillingCapabilities] = useState<{
    googlePlayConfigured: boolean;
    appleAppStoreConfigured: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        if (data?.billingIntegrations) {
          setBillingCapabilities(data.billingIntegrations);
        }
      })
      .catch(() => {
        // Ignore offline health check failure
      });
  }, []);

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setBillingStatus('Please sign in with Google first to link a store purchase to your account.');
      return;
    }
    const cleanTx = transactionId.trim();
    if (cleanTx.length < 6) {
      setBillingStatus('Enter a valid Google Play purchase token or Apple StoreKit transaction ID.');
      return;
    }

    setSubmitting(true);
    setBillingStatus(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const purchaseId = `pur_${Date.now()}`;
      await submitPurchasePendingToFirestore(
        firebaseUser.uid,
        purchaseId,
        storePlatform,
        'raizor_sensi_lab_v2_pro_lifetime',
        cleanTx
      );

      const resp = await fetch('/api/billing/verify-receipt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          platform: storePlatform,
          productId: 'raizor_sensi_lab_v2_pro_lifetime',
          storeTransactionId: cleanTx,
        }),
      });
      const body = (await resp.json()) as { message?: string; error?: string };
      setBillingStatus(
        body.message ||
          body.error ||
          'Receipt submitted as pending verification. No automatic unlock is granted without verified store response.'
      );
      setTransactionId('');
      await onRefreshAccountData();
    } catch (err) {
      setBillingStatus(
        err instanceof Error ? err.message : 'Unable to submit purchase verification request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Account & Auth */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
          <h1 className="text-xl font-semibold text-white">Account &amp; Profile</h1>
          {firebaseUser ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4 border-b border-[#1e2029] pb-4">
                <div className="min-w-0">
                  <div className="text-base font-semibold text-white truncate">
                    {userProfile?.displayName || firebaseUser.displayName || 'RAIZOR Member'}
                  </div>
                  <div className="text-xs text-zinc-400 truncate">{firebaseUser.email}</div>
                  <div className="text-xs text-zinc-500 mt-1">
                    Role: {userProfile?.role || 'user'} · License:{' '}
                    {userProfile?.isPremium ? 'Pro Verified' : 'Standard Free'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => signOutUser()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2a2d3a] bg-[#17181e] text-xs font-medium text-zinc-200 hover:text-white whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
              <p className="text-xs text-zinc-400">
                Your saved OB55 configurations, calibration sessions, and store entitlements sync across devices when online and remain cached offline.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-zinc-400">
                Sign in with Google via Firebase Authentication to sync your device profiles, calibration history, and Pro entitlement across devices.
              </p>
              <button
                type="button"
                onClick={() => signInWithGoogle()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In with Google</span>
              </button>
            </div>
          )}
        </div>

        {/* Commercial One-Time Purchase Architecture */}
        <div className="lg:col-span-6 bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Commercial One-Time Pro License
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Official store receipt verification (Google Play Billing &amp; Apple StoreKit 2)
              </p>
            </div>
            {userProfile?.isPremium && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Verified</span>
              </span>
            )}
          </div>

          <div className="text-xs text-zinc-400 space-y-1 border-t border-[#1e2029] pt-3">
            <div>
              Android Play Billing Server API:{' '}
              <span className="text-zinc-200">
                {billingCapabilities?.googlePlayConfigured ? 'Configured' : 'Awaiting Service Account Credentials'}
              </span>
            </div>
            <div>
              Apple App Store Server API:{' '}
              <span className="text-zinc-200">
                {billingCapabilities?.appleAppStoreConfigured ? 'Configured' : 'Awaiting App Store Key Credentials'}
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmitReceipt} className="space-y-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1 text-xs text-zinc-400">
                <span>Store Channel</span>
                <select
                  value={storePlatform}
                  onChange={(e) =>
                    setStorePlatform(e.target.value as 'android_play' | 'ios_appstore')
                  }
                  className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-2.5 py-2 text-xs text-zinc-100"
                >
                  <option value="android_play">Google Play Billing</option>
                  <option value="ios_appstore">Apple StoreKit 2</option>
                </select>
              </label>

              <label className="block space-y-1 text-xs text-zinc-400 sm:col-span-2">
                <span>Store Purchase Token / Transaction ID</span>
                <input
                  type="text"
                  placeholder="Enter official store token to verify or restore"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  className="w-full rounded-lg bg-[#0b0c10] border border-[#262832] px-3 py-2 text-xs text-zinc-100 font-mono"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium transition-colors disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{submitting ? 'Verifying...' : 'Verify Store Purchase'}</span>
              </button>
              <button
                type="button"
                onClick={() => onRefreshAccountData()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2a2d3a] bg-[#17181e] text-xs font-medium text-zinc-300 hover:text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Restore Purchases</span>
              </button>
            </div>
          </form>

          {billingStatus && (
            <p role="status" className="text-xs text-amber-300 leading-relaxed">
              {billingStatus}
            </p>
          )}

          {purchases.length > 0 && (
            <div className="pt-3 border-t border-[#1e2029] space-y-1.5">
              <div className="text-xs font-medium text-zinc-300">Transaction Records</div>
              {purchases.map((p) => (
                <div key={p.id} className="flex items-center justify-between text-xs text-zinc-400">
                  <span className="font-mono truncate max-w-[200px]">
                    {p.platform} · {p.storeTransactionId}
                  </span>
                  <span className="text-zinc-200">{p.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Saved Configurations & History */}
      <section className="bg-[#111216] border border-[#242630] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">
              Saved Configurations &amp; Version History ({savedConfigs.length})
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Available offline via local cache and synced to Firestore when signed in.
            </p>
          </div>
        </div>

        {savedConfigs.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-[#262832] rounded-lg text-sm text-zinc-400">
            No saved OB55 configurations yet. Save any profile from Sensitivity Lab or Calibration.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#22242e] text-xs text-zinc-500">
                  <th className="pb-2.5 font-medium">Device</th>
                  <th className="pb-2.5 font-medium">Profile &amp; Ver</th>
                  <th className="pb-2.5 font-medium text-right">Gen</th>
                  <th className="pb-2.5 font-medium text-right">RD</th>
                  <th className="pb-2.5 font-medium text-right">2x / 4x / Sniper</th>
                  <th className="pb-2.5 font-medium text-right">Fire</th>
                  <th className="pb-2.5 font-medium text-right">DPI</th>
                  <th className="pb-2.5 font-medium text-right">Sync</th>
                  <th className="pb-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b1d25]">
                {savedConfigs.map((cfg) => (
                  <tr key={cfg.id} className="h-11">
                    <td className="py-2 pr-3 text-zinc-200">{cfg.deviceLabel}</td>
                    <td className="py-2 pr-3 text-zinc-400 text-xs">
                      {cfg.profileName} · v{cfg.versionNumber} ({cfg.source})
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums text-white">{cfg.general}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-zinc-200">{cfg.redDot}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-zinc-300">
                      {cfg.scope2x} / {cfg.scope4x} / {cfg.sniperScope}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums text-zinc-300">
                      {cfg.fireButtonSize}%
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums text-zinc-300">
                      {cfg.recommendedDpi ?? 'iOS'}
                    </td>
                    <td className="py-2 text-right text-xs text-zinc-400">
                      {cfg.syncState === 'synced' ? 'Cloud' : 'Local'}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        aria-label={`Delete configuration ${cfg.deviceLabel} v${cfg.versionNumber}`}
                        onClick={() => onDeleteConfig(cfg.id)}
                        className="p-1.5 text-zinc-400 hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
