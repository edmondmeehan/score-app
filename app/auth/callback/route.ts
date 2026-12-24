import { NextResponse, after, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { afterSignIn } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { trackEvent } from '@/lib/track';
import { flushNotifications } from '@/lib/notify';

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const next = url.searchParams.get('next') || '';
  const supabase = await supabaseServer();
  if (code) await supabase.auth.exchangeCodeForSession(code);
  const store = await cookies();
  const invite = store.get('score_invite')?.value;
  if (invite) {
    const { data: redeemed, error } = await supabase.rpc('redeem_invite', { p_code: invite });
    if (!error && redeemed === 'ok') {
      const { data: { user } } = await supabase.auth.getUser();
      await trackEvent('invite_redeemed', user?.id);
      if (user) after(() => flushNotifications(user.id, 10));
    }
    store.delete('score_invite');
  }
  const dest = /^\/(?![\/\\])[^\x00-\x1f\\]*$/.test(next) ? next : '/onboarding';
  return NextResponse.redirect(new URL(await afterSignIn(supabase, dest), url.origin));
}
