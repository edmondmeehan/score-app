import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Signed "Add to calendar" links. In the iPhone app the calendar file opens in the Safari sheet, which doesn't share
 * the app's sign-in, so the link carries its own proof: event id + member id + expiry, signed with SCORE_SERVER_SECRET.
 */
const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.scoredate.app').replace(/\/$/, '');
const key = () => createHmac('sha256', process.env.SCORE_SERVER_SECRET || 'dev-only').update('scoredate-calendar-v1').digest();
const sig = (body: string) => createHmac('sha256', key()).update(body).digest().subarray(0, 16).toString('base64url');
const idToB64 = (uuid: string) => Buffer.from(uuid.replace(/-/g, ''), 'hex').toString('base64url');
const b64ToId = (s: string) => {
  const h = Buffer.from(s, 'base64url').toString('hex');
  return h.length === 32 ? `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` : null;
};

export function calendarUrl(eventId: string, userId: string, startsAt: string) {
  const exp = Math.floor(new Date(startsAt).getTime() / 1000) + 2 * 86400;
  const body = `${idToB64(eventId)}.${idToB64(userId)}.${exp.toString(36)}`;
  return `${SITE}/api/cal/${body}.${sig(body)}.ics`;
}

export function verifyCalendar(raw: string): { eventId: string; userId: string } | null {
  const m = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{22})\.([0-9a-z]{1,10})\.([A-Za-z0-9_-]{22})(?:\.ics)?$/.exec(raw);
  if (!m) return null;
  const want = Buffer.from(sig(`${m[1]}.${m[2]}.${m[3]}`)), got = Buffer.from(m[4]);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (parseInt(m[3], 36) < Date.now() / 1000) return null;
  const eventId = b64ToId(m[1]), userId = b64ToId(m[2]);
  return eventId && userId ? { eventId, userId } : null;
}
