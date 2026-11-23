'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Buy ticket / Cancel and refund. Checkout is Stripe (events are in person, so Apple allows paying outside in-app purchase).
 * In the iPhone/Android app Stripe opens in the in-app Safari sheet (Apple Pay works there); when it closes, the page refreshes.
 */
export function BuyTicket({ eventId, label }: { eventId: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const Browser = (window as any).Capacitor?.Plugins?.Browser;
    if (!Browser?.addListener) return;
    const h = Browser.addListener('browserFinished', () => router.refresh());
    return () => { Promise.resolve(h).then((x: any) => x?.remove?.()); };
  }, [router]);

  async function buy() {
    setBusy(true); setErr(null);
    const r = await fetch('/api/tickets/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event_id: eventId }) })
      .then((x) => x.json()).catch(() => ({ error: 'Couldn’t reach ScoreDate. Check your connection.' }));
    if (r.done) { setBusy(false); router.replace(`/app/events/${eventId}?ok=${encodeURIComponent(r.message)}`); router.refresh(); return; }
    if (!r.url) { setBusy(false); setErr(r.error || 'Something went wrong.'); return; }
    const C = (window as any).Capacitor;
    const Browser = C?.Plugins?.Browser;
    if (C?.isNativePlatform?.() && Browser?.open) {
      await Browser.open({ url: r.url, presentationStyle: 'popover' }).catch(() => { window.location.href = r.url; });
      setBusy(false);
    } else {
      window.location.href = r.url;
    }
  }

  return (
    <div className="stack" style={{ gap: 6 }}>
      <button type="button" className="btn block" onClick={buy} disabled={busy} data-haptic="success">{busy ? 'Opening checkout…' : label}</button>
      {err && <span className="small" style={{ color: 'var(--alert)', textAlign: 'center' }}>{err}</span>}
    </div>
  );
}

export function RefundTicket({ eventId, ticketId, label = 'Cancel and refund', confirmText }: { eventId?: string; ticketId?: string; label?: string; confirmText: string }) {
  const router = useRouter();
  const [step, setStep] = useState<'idle' | 'confirm' | 'busy'>('idle');
  const [msg, setMsg] = useState<string | null>(null);

  async function go() {
    setStep('busy'); setMsg(null);
    const r = await fetch('/api/tickets/refund', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ticketId ? { ticket_id: ticketId } : { event_id: eventId }) })
      .then((x) => x.json()).catch(() => ({ error: 'Couldn’t reach ScoreDate.' }));
    setStep('idle');
    setMsg(r.ok ? r.message : r.error || 'Something went wrong.');
    if (r.ok) router.refresh();
  }

  return (
    <div className="stack" style={{ gap: 6 }}>
      {step === 'confirm' ? (
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn ghost grow" onClick={() => setStep('idle')}>Keep it</button>
          <button type="button" className="btn grow" onClick={go}>Yes, refund</button>
        </div>
      ) : (
        <button type="button" className={ticketId ? 'btn ghost sm' : 'btn ghost block'} onClick={() => setStep('confirm')} disabled={step === 'busy'}>{step === 'busy' ? 'Refunding…' : label}</button>
      )}
      {step === 'confirm' && <span className="small muted">{confirmText}</span>}
      {msg && <span className="small muted">{msg}</span>}
    </div>
  );
}
