-- 0092: Apply to join, like Raya. The waitlist becomes an application: Instagram, LinkedIn, a photo and "Why ScoreDate?".
-- Staff review each one (Approve / Hold / Decline) in Admin → Applications. Invite batches only go to approved applicants.
-- Applicants are never told they were declined: their page keeps saying "under review". Safe to re-run.

alter table public.waitlist add column if not exists instagram text check (length(instagram) <= 60);
alter table public.waitlist add column if not exists linkedin text check (length(linkedin) <= 200);
alter table public.waitlist add column if not exists why text check (length(why) <= 400);
alter table public.waitlist add column if not exists photo_path text;
alter table public.waitlist add column if not exists review_status text not null default 'pending' check (review_status in ('pending','approved','hold','declined'));
alter table public.waitlist add column if not exists reviewed_at timestamptz;
alter table public.waitlist add column if not exists reviewed_by text;
alter table public.waitlist add column if not exists review_note text check (length(review_note) <= 300);
create index if not exists waitlist_review on public.waitlist(review_status, created_at);

-- Application photos: private bucket, read only by the server for staff.
insert into storage.buckets (id, name, public) values ('applications', 'applications', false) on conflict do nothing;

-- The applicant (by their private link token) adds or updates their application details.
create or replace function public.application_save(p_token text, p_instagram text, p_linkedin text, p_why text, p_photo_path text) returns boolean
language plpgsql security definer set search_path = public as $$
declare w waitlist; ig text; li text;
begin
  select * into w from waitlist where status_token = lower(trim(p_token));
  if w.id is null then return false; end if;
  ig := nullif(regexp_replace(lower(trim(coalesce(p_instagram, ''))), '^(https?://)?(www\.)?instagram\.com/|^@|/$', '', 'g'), '');
  if ig is not null and ig !~ '^[a-z0-9._]{1,30}$' then raise exception 'That Instagram handle doesn’t look right.'; end if;
  li := nullif(trim(coalesce(p_linkedin, '')), '');
  if li is not null and li !~* '^(https?://)?([a-z]{2,3}\.)?linkedin\.com/' then raise exception 'Use your LinkedIn profile link (linkedin.com/in/…).'; end if;
  if p_photo_path is not null and p_photo_path not like w.status_token || '/%' then raise exception 'bad photo'; end if;
  update waitlist set instagram = coalesce(ig, instagram), linkedin = coalesce(li, linkedin),
    why = coalesce(nullif(left(trim(coalesce(p_why, '')), 400), ''), why), photo_path = coalesce(p_photo_path, photo_path)
  where id = w.id;
  return true;
end $$;
grant execute on function public.application_save(text, text, text, text, text) to anon, authenticated;

-- Staff: the review queue.
create or replace function public.staff_applications(p_status text default 'pending', p_limit int default 60, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'staff only'; end if;
  return jsonb_build_object(
    'counts', (select jsonb_object_agg(s, n) from (select review_status s, count(*) n from waitlist where status = 'waiting' and not is_test_email(email) group by 1) c),
    'rows', coalesce((select jsonb_agg(x order by x->>'created_at') from (
      select jsonb_build_object('id', w.id, 'first_name', w.first_name, 'last_name', w.last_name, 'email', w.email, 'zip', w.zip, 'area', w.area,
        'place', (select name from map_places where key = place_key_for(w.zip)), 'job', w.job, 'instagram', w.instagram, 'linkedin', w.linkedin,
        'why', w.why, 'photo_path', w.photo_path, 'founder', w.founder, 'referrals', w.referrals, 'review_status', w.review_status,
        'review_note', w.review_note, 'reviewed_by', w.reviewed_by, 'reviewed_at', w.reviewed_at, 'created_at', w.created_at,
        'referred_by', (select r.first_name || coalesce(' ' || left(r.last_name, 1) || '.', '') from waitlist r where r.id = w.referred_by)) x
      from waitlist w
      where w.status = 'waiting' and w.review_status = coalesce(nullif(p_status, ''), 'pending') and not is_test_email(w.email)
      order by w.founder desc, w.created_at
      limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)) s), '[]'));
end $$;
grant execute on function public.staff_applications(text, int, int) to authenticated;

create or replace function public.staff_review_application(p_id uuid, p_decision text, p_note text default null) returns text
language plpgsql security definer set search_path = public as $$
declare who text := staff_email(); w waitlist;
begin
  if not is_staff() then raise exception 'staff only'; end if;
  if p_decision not in ('approved','hold','declined','pending') then raise exception 'unknown decision'; end if;
  update waitlist set review_status = p_decision, reviewed_at = now(), reviewed_by = who, review_note = nullif(left(trim(coalesce(p_note, '')), 300), '')
  where id = p_id returning * into w;
  if w.id is null then raise exception 'application not found'; end if;
  insert into audit_log(staff_email, action, reason) values (who, 'application_' || p_decision, coalesce(w.first_name, '') || ' · ' || w.email);
  return p_decision;
end $$;
grant execute on function public.staff_review_application(uuid, text, text) to authenticated;

-- Invite batches (0016) now only go to approved applicants: founders first, then oldest approval.
create or replace function public.staff_invite_batch(p_area text, p_zips text[], p_limit int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare who text := staff_email(); w waitlist; c text; out jsonb := '[]'; n int := 0;
begin
  if not is_staff() then raise exception 'staff only'; end if;
  for w in
    select wl.* from waitlist wl
    left join waitlist_line ln on ln.id = wl.id
    where wl.status = 'waiting' and wl.review_status = 'approved'
      and (nullif(p_area, '') is null or wl.area = p_area)
      and (p_zips is null or cardinality(p_zips) = 0 or wl.zip = any(p_zips))
    order by wl.founder desc, wl.reviewed_at nulls last, ln.position nulls last, wl.created_at
    limit least(greatest(p_limit, 0), 500)
    for update of wl skip locked
  loop
    c := 'SCR-' || upper(substr(encode(gen_random_bytes(4),'hex'),1,4)) || '-' || upper(substr(encode(gen_random_bytes(4),'hex'),1,3));
    insert into invites(code, inviter_id, kind, expires_at) values (c, null, 'drop', now() + interval '14 days');
    update waitlist set status = 'invited', invite_code = c where id = w.id;
    out := out || jsonb_build_array(jsonb_build_object('code', c, 'email', w.email, 'first_name', nullif(w.first_name, ''), 'days', 14));
    n := n + 1;
  end loop;
  insert into audit_log(staff_email, action, reason)
    values (who, 'invite_batch', n || ' invites (approved only) · ' || coalesce(nullif(p_area, ''), 'any area') || coalesce(' · ' || array_to_string(p_zips, ','), ''));
  return out;
end $$;

-- The applicant's own page (0091) + whether their application is complete. A decline is never shown: it reads as under review.
create or replace function public.waitlist_status(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w waitlist; pk text; place text;
begin
  select * into w from waitlist where status_token = lower(trim(p_token));
  if w.id is null then return null; end if;
  pk := place_key_for(w.zip);
  select name into place from map_places where key = pk;
  return jsonb_build_object(
    'first_name', nullif(w.first_name, ''), 'status', w.status, 'share_code', w.share_code, 'referrals', w.referrals,
    'founder', w.founder, 'founder_reason', w.founder_reason,
    'referrals_needed', greatest(0, cfg_int('founder_referrals', 3) - w.referrals),
    'spots_per_referral', cfg_int('referral_spots', 5),
    'place', coalesce(place, 'New York'),
    'approved', w.review_status = 'approved',
    'instagram', w.instagram, 'linkedin', w.linkedin, 'why', w.why, 'has_photo', w.photo_path is not null);
end $$;
grant execute on function public.waitlist_status(text) to anon, authenticated;
