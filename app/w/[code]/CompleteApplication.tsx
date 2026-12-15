'use client';
import { useActionState } from 'react';
import { completeApplication } from './actions';

/** Lets an applicant add or update Instagram, LinkedIn, "why" and a photo from their private application page. */
export default function CompleteApplication({ token, instagram, linkedin, why, hasPhoto }: { token: string; instagram: string | null; linkedin: string | null; why: string | null; hasPhoto: boolean }) {
  const [state, action, pending] = useActionState(completeApplication, null);
  const missing = !instagram || !hasPhoto;
  return (
    <form action={action} className="card stack" style={{ gap: 12 }}>
      <input type="hidden" name="token" value={token} />
      <strong>{missing ? 'Finish your application' : 'Your application'}</strong>
      <span className="small muted">{missing ? 'Applications with a photo and Instagram are reviewed first.' : 'You can update these any time before you’re invited.'}</span>
      <label className="field">Instagram<input className="input" name="instagram" defaultValue={instagram ? `@${instagram}` : ''} placeholder="@yourhandle" autoCapitalize="none" autoCorrect="off" /></label>
      <label className="field">LinkedIn (optional)<input className="input" name="linkedin" defaultValue={linkedin || ''} inputMode="url" placeholder="linkedin.com/in/…" autoCapitalize="none" /></label>
      <label className="field">Why ScoreDate? (optional)<textarea className="input" name="why" rows={3} maxLength={400} defaultValue={why || ''} /></label>
      <label className="field">{hasPhoto ? 'Replace your photo (optional)' : 'A photo of you'}<input type="file" name="photo" accept="image/jpeg,image/png,image/heic,image/webp" style={{ fontSize: 14 }} /><span className="small muted">Just you, face visible. Only the ScoreDate team sees it.</span></label>
      {state && <div className={`notice${state.ok ? '' : ' error'}`}>{state.message}</div>}
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : 'Save my application'}</button>
    </form>
  );
}
