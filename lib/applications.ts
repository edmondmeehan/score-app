import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseAnon } from '@/lib/supabase/server';

const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heic' };
export const MAX_PHOTO = 4 * 1024 * 1024;

/**
 * Saves the "apply" details (Instagram, LinkedIn, why, photo) for the applicant with this private link token.
 * The photo goes to the private 'applications' bucket; only staff see it (signed links in Admin → Applications).
 * Returns an error message for the applicant, or null when everything saved.
 */
export async function saveApplication(token: string, form: FormData): Promise<string | null> {
  const ig = String(form.get('instagram') || '').trim();
  const li = String(form.get('linkedin') || '').trim();
  const why = String(form.get('why') || '').trim().slice(0, 400);
  const file = form.get('photo');
  let photoPath: string | null = null;
  if (file instanceof File && file.size > 0) {
    const ext = PHOTO_TYPES[file.type];
    if (!ext) return 'Your photo should be a JPG, PNG or HEIC.';
    if (file.size > MAX_PHOTO) return 'Your photo is over 4 MB. Try a smaller one.';
    const admin = supabaseAdmin();
    if (admin) {
      const path = `${token}/${crypto.randomUUID()}.${ext}`;
      const up = await admin.storage.from('applications').upload(path, new Uint8Array(await file.arrayBuffer()), { contentType: file.type });
      if (!up.error) photoPath = path;
    }
  }
  if (!ig && !li && !why && !photoPath) return null;
  const { error } = await supabaseAnon().rpc('application_save', { p_token: token, p_instagram: ig || null, p_linkedin: li || null, p_why: why || null, p_photo_path: photoPath });
  return error ? error.message : null;
}

/** Signed, short-lived links to applicants' photos for the admin review queue. */
export async function applicationPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  const admin = supabaseAdmin();
  if (!admin || paths.length === 0) return {};
  const { data } = await admin.storage.from('applications').createSignedUrls(paths, 60 * 30);
  return Object.fromEntries((data || []).filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl as string]));
}
