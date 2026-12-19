import { NextResponse, type NextRequest } from 'next/server';
import { supabaseAnon } from '@/lib/supabase/server';
import { drainOutbox, sendBatch } from '@/lib/mailer';
import { unsubUrl } from '@/lib/unsub';
import { flushNotifications } from '@/lib/notify';
import { reportBlocks } from '@/lib/adminReport';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Row = { user_id: string; email: string | null; first_name: string | null } & Record<string, unknown>;

/**
 * Scheduled emails. Vercel Cron calls this (see vercel.json) with "Authorization: Bearer <CRON_SECRET>".
 * ?job=frequent → new-message digests, Preview reminders, re-verify reminders, housekeeping
 * ?job=drop     → Daily Drop push + email, right after the 00:00 UTC flip
 * ?job=daily    → Sunday recap, staff daily report
 * Each job claims recipients in the database first, so overlapping runs never double-send.
 */
export async function GET(request: NextRequest) {
  const auth = request.headers.get('authorization') || '';
  const allowed = [process.env.CRON_SECRET, process.env.SCORE_SERVER_SECRET].filter(Boolean).map((s) => `Bearer ${s}`);
  if (!allowed.includes(auth)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const job = new URL(request.url).searchParams.get('job') || 'frequent';
  const sb = supabaseAnon();
  const secret = process.env.SCORE_SERVER_SECRET;
  const claim = async (kind: string): Promise<Row[]> => {
    const { data, error } = await sb.rpc('cron_claim_emails', { p_secret: secret, p_kind: kind, p_limit: 500 });
    if (error) throw new Error(`${kind}: ${error.message}`);
    return ((data as Row[]) || []).filter((r) => r.email);
  };
  const out: Record<string, unknown> = { job };

  try {
    if (job === 'drop') {
      // Right after the Drop flips (00:00 UTC = 7pm ET winter / 8pm summer): build everyone's Drop in small batches first,
      // so members opening the app all at once only read a finished list. Then push, then the email.
      out.drops_built = await buildDrops(sb, secret, 40_000);
      // App Review account: fresh demo Drop, likes topped up, a new message from Nadia (lib: migration 0085).
      const rv = await sb.rpc('reviewer_refresh', { p_secret: secret });
      out.reviewer = rv.data ?? rv.error?.message;
      const dropReady = await sb.rpc('queue_drop_ready', { p_secret: secret });
      out.drop_ready = dropReady.data ?? dropReady.error?.message;
      const rows = await claim('daily_drop');
      out.daily_drop = await sendBatch('daily_drop', rows.map((r) => ({
        to: r.email!, data: { first_name: r.first_name, count: Number(r.count) || 5 }, unsubUrl: unsubUrl(r.user_id, 'daily_drop'),
      })));
    } else if (job === 'daily') {
      // Sunday recap (no-op other days; only goes to people with good news).
      const weekly = await sb.rpc('queue_weekly', { p_secret: secret });
      out.weekly = weekly.data ?? weekly.error?.message;
      // Founding Members: reminders before the free 14 days end, end them, and retire unused founder prices.
      const fc = await sb.rpc('cron_founder_comp', { p_secret: secret });
      out.founder_comp = fc.data ?? fc.error?.message;
      // Invite drip (Admin → Waitlist & invites): +N invites to members every X days, when it's due and switched on.
      const drip = await sb.rpc('run_invite_drip', { p_secret: secret });
      out.invite_drip = drip.data ?? drip.error?.message;
      // Monthly nudge to keep self-reported bands current (once per 30 days per member; respects reminder settings).
      const band = await sb.rpc('queue_band_refresh', { p_secret: secret });
      out.band_refresh = band.data ?? band.error?.message;
      // Data retention: finish held deletions, erase old emails/logs, and delete files left by deleted accounts.
      const ret = await sb.rpc('cron_retention', { p_secret: secret });
      if (ret.error) out.retention = ret.error.message;
      else {
        const r = ret.data as { orphan_files?: { bucket: string; name: string }[] } & Record<string, unknown>;
        const files = r.orphan_files || [];
        const admin = supabaseAdmin();
        let removed = 0;
        if (admin && files.length) {
          const byBucket = new Map<string, string[]>();
          for (const f of files) byBucket.set(f.bucket, [...(byBucket.get(f.bucket) || []), f.name]);
          for (const [bucket, names] of byBucket) {
            for (let i = 0; i < names.length; i += 100) {
              const { error } = await admin.storage.from(bucket).remove(names.slice(i, i + 100));
              if (!error) removed += Math.min(100, names.length - i);
            }
          }
        }
        out.retention = { ...r, orphan_files: admin ? removed : `${files.length} found (add SUPABASE_SERVICE_ROLE_KEY to delete)` };
      }
      // Staff daily report (each person once per day, only the sections they picked).
      const rep = await sb.rpc('cron_daily_report', { p_secret: secret });
      if (rep.error) out.admin_daily = rep.error.message;
      else {
        const r = rep.data as { recipients: { email: string; sections: string[] }[]; data?: Record<string, Record<string, unknown>> };
        const date = new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' });
        out.admin_daily = r.recipients.length && r.data
          ? await sendBatch('admin_daily', r.recipients.map((x) => ({ to: x.email, data: { date, ...reportBlocks(r.data as never, x.sections) } })))
          : 0;
      }
    } else {
      // Catch-up: anyone who became active since midnight gets their Drop built now; and send emails parked during a surge.
      out.drops_built = await buildDrops(sb, secret, 15_000);
      out.outbox = await drainOutbox(50).catch((e) => (e as Error).message);
      const housekeeping = await sb.rpc('cron_housekeeping', { p_secret: secret });
      out.housekeeping = housekeeping.data ?? housekeeping.error?.message;

      const msgs = await claim('messages');
      out.messages = await sendBatch('new_message', msgs.map((r) => ({
        to: r.email!, data: { first_name: r.first_name, from_name: String(r.from_name || 'Someone'), conversation_id: String(r.conversation_id), count: Number(r.count) || 1 },
        unsubUrl: unsubUrl(r.user_id, 'messages'),
      })));

      const preview = await claim('preview_ending');
      out.preview_ending = await sendBatch('preview_ending', preview.map((r) => ({
        to: r.email!, data: { first_name: r.first_name, days_left: Number(r.days_left) || 1 }, unsubUrl: unsubUrl(r.user_id, 'reminders'),
      })));

      // Server error alert to owners (at most hourly).
      const alert = await sb.rpc('cron_error_alert', { p_secret: secret });
      const a = alert.data as { errors: { path: string; message: string; n: number }[]; to?: string[] } | null;
      if (a?.errors?.length && a.to?.length) {
        const count = a.errors.reduce((s2, e) => s2 + Number(e.n || 0), 0);
        const rows = a.errors.map((e) => [e.path || 'unknown', `${e.n} error${e.n === 1 ? '' : 's'} · ${(e.message || '').slice(0, 90)}`] as [string, string]);
        out.error_alert = await sendBatch('error_alert', a.to.map((to) => ({ to, data: { count, rows } })));
      }

      // Disappearing voice notes: mark what's due (members lose access right away), then delete the files.
      const voice = await sb.rpc('cron_expire_voice', { p_secret: secret });
      const paths = (voice.data as string[] | null) || [];
      const admin = supabaseAdmin();
      if (paths.length && admin) {
        for (let i = 0; i < paths.length; i += 100) await admin.storage.from('chat').remove(paths.slice(i, i + 100));
      }
      out.voice_expired = voice.error ? voice.error.message : admin ? paths.length : `${paths.length} (files kept: add SUPABASE_SERVICE_ROLE_KEY to delete)`;

      // Daily Drop "ready" alert: runs in the first half hour after the 00:00 UTC flip (no-op otherwise).
      const dropReady = await sb.rpc('queue_drop_ready', { p_secret: secret });
      out.drop_ready = dropReady.data ?? dropReady.error?.message;

      const reverify = await claim('reverify');
      out.reverify = await sendBatch('reverify_reminder', reverify.map((r) => ({
        to: r.email!, data: { first_name: r.first_name, due: String(r.due || 'soon') }, unsubUrl: unsubUrl(r.user_id, 'reminders'),
      })));
    }
    // Scheduled member messages whose time has come.
    const camp = await sb.rpc('cron_send_member_campaigns', { p_secret: secret });
    out.member_messages = camp.data ?? camp.error?.message;
    // Activity notifications: queue reminders, milestones and nudges, then deliver everything pending.
    const queued = await sb.rpc('queue_scheduled_notifications', { p_secret: secret, p_job: job === 'daily' ? 'daily' : job === 'drop' ? 'drop' : 'frequent' });
    out.notifications_queued = queued.data ?? queued.error?.message;
    out.notifications = await flushNotifications(null, 500);
  } catch (e) {
    out.error = e instanceof Error ? e.message : 'failed';
    await sb.rpc('log_app_error', { p_secret: secret, p_path: `cron ${job}`, p_message: String(out.error), p_digest: '', p_kind: 'cron' }).then(() => null, () => null);
    return NextResponse.json(out, { status: 500 });
  }
  return NextResponse.json(out);
}

/** Calls cron_build_drops (≈2 seconds of work per call) until everyone has today's Drop or the time budget runs out. */
async function buildDrops(sb: ReturnType<typeof supabaseAnon>, secret: string | undefined, budgetMs: number): Promise<number | string> {
  const t0 = Date.now(); let total = 0;
  while (Date.now() - t0 < budgetMs) {
    const { data, error } = await sb.rpc('cron_build_drops', { p_secret: secret, p_max: 200 });
    if (error) return /cron_build_drops|does not exist|schema cache/i.test(error.message) ? 'run migration 0078' : error.message;
    total += Number(data) || 0;
    if (!data) break;
  }
  return total;
}
