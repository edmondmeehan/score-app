import type { EventRow } from '@/lib/events';

/** The .ics calendar file for one event (used by the signed-in route and the signed calendar link). */
export function eventIcs(e: EventRow) {
  const fmt = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const end = e.ends_at || new Date(new Date(e.starts_at).getTime() + 3 * 3600000).toISOString();
  const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.scoredate.app').replace(/\/$/, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ScoreDate//Events//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${e.id}@scoredate.app`, `DTSTAMP:${fmt(new Date().toISOString())}`, `DTSTART:${fmt(e.starts_at)}`, `DTEND:${fmt(end)}`,
    `SUMMARY:${esc(e.title)}`, `LOCATION:${esc([e.venue, e.address].filter(Boolean).join(', '))}`,
    `DESCRIPTION:${esc(`ScoreDate members event. Details: ${site}/app/events/${e.id}`)}`, `URL:${site}/app/events/${e.id}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

export const icsHeaders = { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="scoredate-event.ics"', 'Cache-Control': 'private, no-store' };
