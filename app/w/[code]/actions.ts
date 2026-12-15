'use server';
import { revalidatePath } from 'next/cache';
import { saveApplication } from '@/lib/applications';

export async function completeApplication(_: unknown, form: FormData): Promise<{ ok: boolean; message: string }> {
  const token = String(form.get('token') || '');
  if (!/^[a-f0-9]{20}$/.test(token)) return { ok: false, message: 'This link isn’t valid.' };
  const err = await saveApplication(token, form).catch((e: Error) => e.message);
  if (err) return { ok: false, message: err };
  revalidatePath(`/w/${token}`);
  return { ok: true, message: 'Saved. Thanks, we’ll be in touch.' };
}
