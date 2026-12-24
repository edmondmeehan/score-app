-- 0095: Approving an application now creates the invite code right away and emails it; declining emails a kind "not right now".
-- Each decision is emailed once (changing your mind and back doesn't send it twice).

alter table public.waitlist add column if not exists decision_emailed text check (decision_emailed in ('approved', 'declined'));

insert into public.app_config(key, value) values ('app_store_url', '""'::jsonb) on conflict (key) do nothing;

drop function if exists public.staff_review_application(uuid, text, text);
create or replace function public.staff_review_application(p_id uuid, p_decision text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare who text := staff_email(); w waitlist; c text; send boolean := false;
begin
  if not is_staff() then raise exception 'staff only'; end if;
  if p_decision not in ('approved','hold','declined','pending') then raise exception 'unknown decision'; end if;
  select * into w from waitlist where id = p_id for update;
  if w.id is null then raise exception 'application not found'; end if;
  if w.status <> 'waiting' and p_decision <> 'approved' then raise exception 'This person was already sent an invite.'; end if;
  if p_decision = 'approved' and w.status = 'waiting' then
    c := 'SCR-' || upper(substr(encode(gen_random_bytes(4),'hex'),1,4)) || '-' || upper(substr(encode(gen_random_bytes(4),'hex'),1,3));
    insert into invites(code, inviter_id, kind, expires_at) values (c, null, 'drop', now() + interval '14 days');
    update waitlist set status = 'invited', invite_code = c where id = w.id;
  end if;
  send := p_decision in ('approved', 'declined') and w.decision_emailed is distinct from p_decision and (p_decision = 'declined' or c is not null);
  update waitlist set review_status = p_decision, reviewed_at = now(), reviewed_by = who,
    review_note = nullif(left(trim(coalesce(p_note, '')), 300), ''),
    decision_emailed = case when send then p_decision else decision_emailed end
  where id = w.id;
  insert into audit_log(staff_email, action, reason) values (who, 'application_' || p_decision, coalesce(w.first_name, '') || ' · ' || w.email);
  return jsonb_build_object('decision', p_decision, 'send', send, 'email', w.email, 'first_name', nullif(w.first_name, ''), 'code', c, 'days', 14);
end $$;
grant execute on function public.staff_review_application(uuid, text, text) to authenticated;

-- The Approved tab keeps showing people after their invite went out.
create or replace function public.staff_applications(p_status text default 'pending', p_limit int default 60, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'staff only'; end if;
  return jsonb_build_object(
    'counts', (select jsonb_object_agg(s, n) from (select review_status s, count(*) n from waitlist
        where (status = 'waiting' or (status = 'invited' and review_status = 'approved')) and not is_test_email(email) group by 1) c),
    'rows', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', w.id, 'first_name', w.first_name, 'last_name', w.last_name, 'email', w.email, 'zip', w.zip, 'area', w.area,
        'place', (select name from map_places where key = place_key_for(w.zip)), 'job', w.job, 'instagram', w.instagram, 'linkedin', w.linkedin,
        'why', w.why, 'photo_path', w.photo_path, 'founder', w.founder, 'referrals', w.referrals, 'review_status', w.review_status,
        'review_note', w.review_note, 'reviewed_by', w.reviewed_by, 'reviewed_at', w.reviewed_at, 'created_at', w.created_at,
        'status', w.status, 'invite_code', w.invite_code, 'decision_emailed', w.decision_emailed,
        'referred_by', (select r.first_name || coalesce(' ' || left(r.last_name, 1) || '.', '') from waitlist r where r.id = w.referred_by)) x
      from waitlist w
      where (w.status = 'waiting' or (w.status = 'invited' and w.review_status = 'approved'))
        and w.review_status = coalesce(nullif(p_status, ''), 'pending') and not is_test_email(w.email)
      order by case when p_status = 'pending' then null else w.reviewed_at end desc nulls last, w.founder desc, w.created_at
      limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)) s), '[]'));
end $$;
grant execute on function public.staff_applications(text, int, int) to authenticated;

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
    'declined', w.review_status = 'declined' and w.decision_emailed = 'declined',
    'instagram', w.instagram, 'linkedin', w.linkedin, 'why', w.why, 'has_photo', w.photo_path is not null);
end $$;
grant execute on function public.waitlist_status(text) to anon, authenticated;
