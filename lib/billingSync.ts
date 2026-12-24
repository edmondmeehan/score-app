import { founderRateEvent } from '@/lib/founderRate';
import 'server-only';
import { getIntegration } from '@/lib/integrations';
import { planFromEntitlements } from '@/lib/revenuecat';
import { supabaseAnon } from '@/lib/supabase/server';
import { FOUNDER_PRODUCT, LIFETIME_PRODUCT, LIFETIME_PRODUCTS, PREVIEW_PRODUCT, PREVIEW_PRODUCTS, planForProduct, skuForProduct } from '@/lib/iap';

type Sub = { expires_date?: string | null; is_sandbox?: boolean; store?: string; purchase_date?: string };
type NonSub = { id?: string; store_transaction_id?: string; purchase_date?: string; is_sandbox?: boolean; store?: string };

/**
 * Right after a purchase or "Restore purchases" in the app: ask RevenueCat what this member owns and apply it now,
 * instead of waiting for the webhook. Safe to run any time; add-ons are granted once per store transaction.
 */
export async function syncFromStore(userId: string): Promise<{ plan: string; addons: number; error?: string }> {
  const rc = await getIntegration('revenuecat');
  if (!rc.secrets.secret_api_key) return { plan: 'unknown', addons: 0, error: 'RevenueCat isn’t connected yet' };
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${rc.secrets.secret_api_key}` }, cache: 'no-store',
  });
  if (!res.ok) return { plan: 'unknown', addons: 0, error: `RevenueCat ${res.status}` };
  const s = (await res.json())?.subscriber || {};
  const now = Date.now();
  const ents = Object.entries((s.entitlements || {}) as Record<string, { expires_date?: string | null; product_identifier?: string }>)
    .filter(([, e]) => !e.expires_date || new Date(e.expires_date).getTime() > now);
  let plan: string = await planFromEntitlements(ents.map(([k]) => k));
  const subs = (s.subscriptions || {}) as Record<string, Sub>;
  let activeSub = ents.map(([, e]) => subs[e.product_identifier || '']).find(Boolean);
  let subProduct: string | null = null;
  // Backup: if no entitlement is attached in RevenueCat, use the active subscription's product (highest plan wins).
  if (plan === 'none') {
    const RANK = ['membership', 'premium', 'black'];
    for (const [pid, sub] of Object.entries(subs)) {
      const pp = planForProduct(pid);
      if (!pp || !sub.expires_date || new Date(sub.expires_date).getTime() <= now) continue;
      if (plan === 'none' || RANK.indexOf(pp) > RANK.indexOf(plan)) { plan = pp; activeSub = sub; subProduct = pid; }
    }
  }
  const nonSubs = (s.non_subscriptions || {}) as Record<string, NonSub[]>;
  const sb = supabaseAnon(); const secret = process.env.SCORE_SERVER_SECRET;
  // Founding Member $9.99: active while that subscription is unexpired; gone for good once it has expired.
  const founderSub = subs[FOUNDER_PRODUCT];
  if (founderSub?.expires_date) {
    const activeNow = new Date(founderSub.expires_date).getTime() > now;
    await founderRateEvent(userId, activeNow, founderSub.is_sandbox ? 'SANDBOX' : 'PRODUCTION').then(() => null, () => null);
  }

  // Founding Lifetime: owned forever, so Premium at least.
  const lifetime = LIFETIME_PRODUCTS.map((id) => (nonSubs[id] || [])[0]).find(Boolean);
  if (lifetime) {
    await sb.rpc('grant_lifetime', { p_secret: secret, p_user: userId, p_ref: String(lifetime.store_transaction_id || lifetime.id || 'lifetime'), p_environment: lifetime.is_sandbox ? 'SANDBOX' : 'PRODUCTION' });
    if (['none', 'preview', 'paused', 'membership'].includes(plan)) plan = 'premium';
  }

  // Preview: a one-time purchase in the last 30 days counts if there's no subscription.
  const preview = PREVIEW_PRODUCTS.flatMap((id) => nonSubs[id] || []).find((p) => p.purchase_date && now - new Date(p.purchase_date).getTime() < 31 * 86400000);
  if (plan === 'none' && preview) plan = 'preview';

  if (plan !== 'none') {
    await sb.rpc('record_billing_event', {
      p_server_secret: secret, p_event_id: `app_sync:${userId}:${now}`, p_user: userId, p_type: 'APP_SYNC',
      p_store: activeSub?.store || preview?.store || 'app_store', p_product: ents[0]?.[1]?.product_identifier || subProduct || (lifetime ? LIFETIME_PRODUCT : preview ? PREVIEW_PRODUCT : null),
      p_entitlement: ents[0]?.[0] || null, p_plan: plan, p_expires: activeSub?.expires_date || null,
      p_environment: (activeSub?.is_sandbox ?? lifetime?.is_sandbox ?? preview?.is_sandbox) ? 'SANDBOX' : 'PRODUCTION',
    });
  }

  // Add-ons (consumables): grant each store transaction once; the webhook uses the same reference.
  let addons = 0;
  const { data: testMode } = await sb.rpc('test_mode');
  for (const [productId, list] of Object.entries(nonSubs)) {
    const sku = skuForProduct(productId);
    if (!sku) continue;
    for (const t of list) {
      if (t.is_sandbox && !testMode) continue; // TestFlight purchases only count while test mode is on
      const ref = t.store_transaction_id || t.id;
      if (!ref) continue;
      const { error } = await sb.rpc('grant_addon', { p_secret: secret, p_user: userId, p_sku: sku, p_source: 'apple', p_ref: String(ref) });
      if (!error) addons++;
    }
  }
  return { plan, addons };
}
