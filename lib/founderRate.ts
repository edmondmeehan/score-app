import 'server-only';
import { supabaseAnon } from '@/lib/supabase/server';

/**
 * Tell the database that the $9.99 Founding subscription is active or has ended.
 * The store environment is passed so a TestFlight (sandbox) expiry can never forfeit a real member's Founding price.
 * If migration 0096 isn't on the database yet, falls back to the older call, skipping sandbox "ended" events.
 */
export async function founderRateEvent(userId: string, active: boolean, environment: string | null) {
  const sb = supabaseAnon();
  const secret = process.env.SCORE_SERVER_SECRET;
  const { error } = await sb.rpc('founder_rate_event', { p_secret: secret, p_user: userId, p_active: active, p_environment: environment });
  if (error && /founder_rate_event|schema cache|does not exist/i.test(error.message)) {
    if (environment === 'SANDBOX' && !active) return;
    await sb.rpc('founder_rate_event', { p_secret: secret, p_user: userId, p_active: active }).then(() => null, () => null);
  }
}
