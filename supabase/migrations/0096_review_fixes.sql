-- 0096: Safety and core-journey fixes from the December review.
--  1. Account deletion works for invited members and for members who invited others.
--  2. Photos and Instagram handles are only readable by members in good standing, never across a block.
--  3. Suspended or removed members can't send messages.
--  4. The public can't write waitlist rows directly, or fetch someone else's application link.
--  5. Drop fixes: people in Preview can be liked; a short Drop tops up later the same day; people you already liked or
--     chatted with don't come back; the Wildcard follows the same rules as the Drop.
--  6. A TestFlight (sandbox) subscription ending can't forfeit a real member's Founding price.
--  7. Applications: a failed invite/decline email can be sent again.

-- 1 ---------------------------------------------------------------------------------------------------------------
alter table public.invites drop constraint if exists invites_redeemed_by_fkey;
alter table public.invites add constraint invites_redeemed_by_fkey foreign key (redeemed_by) references public.profiles(id) on delete set null;
alter table public.profiles drop constraint if exists profiles_invited_by_fkey;
alter table public.profiles add constraint profiles_invited_by_fkey foreign key (invited_by) references public.profiles(id) on delete set null;

-- 2 ---------------------------------------------------------------------------------------------------------------
drop policy if exists photos_read on public.photos;
create policy photos_read on public.photos for select to authenticated
  using (match_status = 'approved' and (select public.my_status()) in ('active','preview','paused','taken')
    and not public.blocked_between(user_id, (select auth.uid())));

drop policy if exists socials_read on public.profile_socials;
create policy socials_read on public.profile_socials for select to authenticated using (
  (select public.my_status()) in ('active','preview','paused','taken')
  and (instagram_public
   or exists (select 1 from public.conversations c
              where (c.user_a = (select auth.uid()) and c.user_b = profile_socials.user_id)
                 or (c.user_b = (select auth.uid()) and c.user_a = profile_socials.user_id)))
  and not public.blocked_between(profile_socials.user_id, (select auth.uid()))
);

-- 3 ---------------------------------------------------------------------------------------------------------------
drop policy if exists msg_send on public.messages;
create policy msg_send on public.messages for insert with check (
  sender_id = (select auth.uid())
  and exists (select 1 from public.conversations c where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b) and c.ended_at is null)
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.plan in ('membership','premium','black','paused')
              and p.status in ('active','preview','paused','taken'))
  and not exists (select 1 from public.blocks b join public.conversations c on c.id = conversation_id
                  where (b.blocker_id = c.user_a and b.blocked_id = c.user_b) or (b.blocker_id = c.user_b and b.blocked_id = c.user_a)));

-- 4 ---------------------------------------------------------------------------------------------------------------
drop policy if exists wait_insert on public.waitlist;
revoke insert, update, delete on public.waitlist from anon, authenticated;

CREATE OR REPLACE FUNCTION public.join_waitlist(p_first text, p_last text, p_email text, p_zip text, p_job text, p_ref text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare w waitlist; existing waitlist;
begin
  select * into existing from waitlist where lower(email) = lower(trim(p_email));
  if existing.id is not null then
    if existing.link_sent_at is null or existing.link_sent_at < now() - interval '1 hour' then
      update waitlist set link_sent_at = now() where id = existing.id;
      return jsonb_build_object('status', 'exists', 'resend', true);
    end if;
    return jsonb_build_object('status', 'exists', 'resend', false);
  end if;
  insert into waitlist(first_name, last_name, email, zip, job, referral_code)
  values (coalesce(trim(p_first), ''), nullif(trim(p_last), ''), lower(trim(p_email)), trim(p_zip), nullif(trim(p_job), ''), nullif(upper(trim(p_ref)), ''))
  returning * into w;
  return jsonb_build_object('status', 'joined', 'share_code', w.share_code, 'status_token', w.status_token,
    'founder', w.founder, 'founder_reason', w.founder_reason, 'referred', w.referred_by is not null);
end $function$;
grant execute on function public.join_waitlist(text, text, text, text, text, text) to anon, authenticated;

create or replace function public.waitlist_link_for(p_secret text, p_email text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w waitlist;
begin
  perform check_server_secret(p_secret);
  select * into w from waitlist where lower(email) = lower(trim(p_email));
  if w.id is null then return null; end if;
  return jsonb_build_object('status_token', w.status_token, 'share_code', w.share_code, 'first_name', nullif(w.first_name, ''));
end $$;
revoke all on function public.waitlist_link_for(text, text) from public, authenticated;
grant execute on function public.waitlist_link_for(text, text) to anon;

-- 5 ---------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.like_member(p_other uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me profiles; o profiles; today int; a uuid; b uuid; cid uuid; mutual boolean;
begin
  select * into me from profiles where id = auth.uid();
  select * into o from profiles where id = p_other;
  if me.id is null or o.id is null or me.id = o.id then raise exception 'not found'; end if;
  if me.id_status <> 'approved' or me.band is null then raise exception 'Finish verification to like profiles.'; end if;
  if o.status not in ('active','preview') or blocked_between(me.id, o.id) or o.is_demo <> me.is_demo then raise exception 'unavailable'; end if;
  if me.plan not in ('premium','black') then
    select count(*) into today from likes where liker = me.id and created_at > now() - interval '1 day';
    if today >= 25 then raise exception 'You’ve used today’s likes. More tomorrow, or go Premium for unlimited.'; end if;
  end if;
  insert into likes(liker, liked) values (me.id, o.id) on conflict do nothing;
  -- App Review: demo profiles like the reviewer back, so matching and chat can be tested.
  if o.is_demo and public.is_reviewer(me.id) then
    insert into likes(liker, liked) values (o.id, me.id) on conflict do nothing;
  end if;
  mutual := exists (select 1 from likes where liker = o.id and liked = me.id);
  if mutual then
    a := least(me.id, o.id); b := greatest(me.id, o.id);
    insert into conversations(user_a, user_b) values (a, b) on conflict (user_a, user_b) do nothing;
    update conversations set ended_at = null, ended_by = null where user_a = a and user_b = b and ended_at is not null and o.is_demo and public.is_reviewer(me.id);
    select id into cid from conversations where user_a = a and user_b = b and ended_at is null;
    perform notify(o.id, me.id, 'like_match', 'interaction', 'It’s a match with ' || first_name_of(me.id), 'You both liked each other. Say hello.', '/app/messages/' || cid, 'likematch:' || cid, true);
    if o.is_demo and public.is_reviewer(me.id) then
      perform notify(me.id, o.id, 'like_match', 'interaction', 'It’s a match with ' || first_name_of(o.id), 'You both liked each other. Say hello.', '/app/messages/' || cid, 'likematch:' || cid || ':r', true);
    end if;
  else
    perform notify(o.id, me.id, 'like', 'interaction', 'Someone likes you', 'See who in your Likes.', '/app/likes', 'like:' || me.id || ':' || o.id, false);
  end if;
  return jsonb_build_object('mutual', mutual, 'conversation_id', cid);
end $function$;

CREATE OR REPLACE FUNCTION public.fill_drop(me profiles, n integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare added int; aff jsonb := band_affinity(me.id);
begin
  if (me.nomad and not coalesce(me.visit_until >= current_date, false)) or coalesce(me.away_until >= current_date and me.away_pause, false) then return 0; end if;
  insert into drops(user_id, match_id, compat)
  select me.id, c.id, c.compat from (
    select p.id, p.spotlight_until,
      least(99, 40
        + coalesce(10 * cardinality(array(select unnest(p.money_values) intersect select unnest(me.money_values))), 0)
        + case when p.band = me.band then 20 when p.band is null or me.band is null then 0 else 10 end
        + case when p.trend = 'up' then 5 else 0 end
        + coalesce((aff->>p.band)::int, 0)) compat          -- up to +10 for bands you actually engage with
    from profiles p
    where p.id <> me.id and p.status in ('active','preview') and not (p.nomad and not coalesce(p.visit_until >= current_date, false))
      and not coalesce(p.away_until >= current_date and p.away_pause, false)
      and (case when p.visit_until >= current_date then p.visit_area else p.area end) is not distinct from (case when me.visit_until >= current_date then me.visit_area else me.area end) and p.band is not null and p.id_status = 'approved'
      and (cardinality(me.seeking) = 0 or p.gender = any(me.seeking))
      and (cardinality(p.seeking) = 0 or me.gender = any(p.seeking))
      and not exists (select 1 from blocks b where (b.blocker_id = me.id and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = me.id))
      and values_ok(me, p) and values_ok(p, me)
      and p.is_demo = me.is_demo          -- demo world (App Review) and real members never see each other
      and not exists (select 1 from drops d where d.user_id = me.id and d.match_id = p.id and d.drop_date > current_date - 30)
      -- Never bring back someone you already liked or have (or had) a conversation with.
      and not exists (select 1 from likes l where l.liker = me.id and l.liked = p.id)
      and not exists (select 1 from conversations cv where cv.user_a = least(me.id, p.id) and cv.user_b = greatest(me.id, p.id))
  ) c
  order by (c.spotlight_until > now()) is true desc, c.compat desc, random()
  limit n
  on conflict do nothing;
  get diagnostics added = row_count;
  return added;
end $function$;

CREATE OR REPLACE FUNCTION public.get_drop()
 RETURNS SETOF drops
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me profiles; n int;
begin
  select * into me from profiles where id = auth.uid();
  if am_staff() then
    perform fill_drop_staff(me);
  else
    if me.status not in ('active','preview') then return; end if;
    -- Build today's Drop, and top it up later in the day if it came up short and new people have joined since.
    n := (case when me.plan in ('premium','black') then 10 else 5 end) - (select count(*) from drops where user_id = me.id and drop_date = current_date);
    if n > 0 and me.id_status = 'approved' and me.band is not null then perform fill_drop(me, n); end if;
  end if;
  return query select * from drops where user_id = me.id and drop_date = current_date order by compat desc;
end $function$;

CREATE OR REPLACE FUNCTION public.get_wildcard()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me profiles; pick uuid;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null or me.status <> 'active' or me.plan not in ('membership','premium','black') then return null; end if;
  select match_id into pick from daily_wildcards where user_id = me.id and drop_date = current_date;
  if found then return pick; end if;
  select p.id into pick from profiles p
  where p.id <> me.id and p.status = 'active' and p.band is not null and p.id_status = 'approved'
    and p.band is distinct from me.band                       -- outside your usual band
    and (cardinality(me.seeking) = 0 or p.gender = any(me.seeking))   -- gender preferences always respected
    and (cardinality(p.seeking) = 0 or me.gender = any(p.seeking))
    and not blocked_between(me.id, p.id)
    and p.is_demo = me.is_demo                                -- real members and the App Review demo world never mix
    and (case when p.visit_until >= current_date then p.visit_area else p.area end) is not distinct from (case when me.visit_until >= current_date then me.visit_area else me.area end)
    and not (p.nomad and not coalesce(p.visit_until >= current_date, false))
    and not coalesce(p.away_until >= current_date and p.away_pause, false)
    and values_ok(me, p) and values_ok(p, me)
    and not exists (select 1 from likes l where l.liker = me.id and l.liked = p.id)
    and not exists (select 1 from drops d where d.user_id = me.id and d.match_id = p.id and d.drop_date > current_date - 30)
    and not exists (select 1 from daily_wildcards w where w.user_id = me.id and w.match_id = p.id)
    and not exists (select 1 from conversations c where (c.user_a = me.id and c.user_b = p.id) or (c.user_b = me.id and c.user_a = p.id))
  order by random() limit 1;
  insert into daily_wildcards(user_id, match_id) values (me.id, pick) on conflict do nothing;
  return pick;
end $function$;

-- 6 ---------------------------------------------------------------------------------------------------------------
drop function if exists public.founder_rate_event(text, uuid, boolean);
create or replace function public.founder_rate_event(p_secret text, p_user uuid, p_active boolean, p_environment text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform check_server_secret(p_secret);
  if p_environment = 'SANDBOX' and not test_mode() then return; end if;
  if p_active then
    update profiles set founder_rate = 'active' where id = p_user and is_founder and coalesce(founder_rate, 'eligible') <> 'forfeited';
  else
    update profiles set founder_rate = 'forfeited' where id = p_user and founder_rate = 'active';
  end if;
end $$;
revoke all on function public.founder_rate_event(text, uuid, boolean, text) from public, authenticated;
grant execute on function public.founder_rate_event(text, uuid, boolean, text) to anon;

-- 7 ---------------------------------------------------------------------------------------------------------------
create or replace function public.staff_review_application(p_id uuid, p_decision text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare who text := staff_email(); w waitlist; c text; send boolean := false;
begin
  if not is_staff() then raise exception 'staff only'; end if;
  if p_decision is null or p_decision not in ('approved','hold','declined','pending') then raise exception 'unknown decision'; end if;
  select * into w from waitlist where id = p_id for update;
  if w.id is null then raise exception 'application not found'; end if;
  if w.status <> 'waiting' and p_decision <> 'approved' then raise exception 'This person was already sent an invite.'; end if;
  if p_decision = 'approved' and w.status = 'waiting' then
    c := 'SCR-' || upper(substr(encode(gen_random_bytes(4),'hex'),1,4)) || '-' || upper(substr(encode(gen_random_bytes(4),'hex'),1,3));
    insert into invites(code, inviter_id, kind, expires_at) values (c, null, 'drop', now() + interval '14 days');
    update waitlist set status = 'invited', invite_code = c where id = w.id;
  end if;
  -- An approval whose email never went out can be sent again with the same code (while the person hasn't joined yet).
  if p_decision = 'approved' and c is null and w.status = 'invited' and w.decision_emailed is distinct from 'approved' then c := w.invite_code; end if;
  send := p_decision in ('approved', 'declined') and w.decision_emailed is distinct from p_decision and (p_decision = 'declined' or c is not null);
  update waitlist set review_status = p_decision, reviewed_at = now(), reviewed_by = who,
    review_note = nullif(left(trim(coalesce(p_note, '')), 300), ''),
    decision_emailed = case when send then p_decision else decision_emailed end
  where id = w.id;
  insert into audit_log(staff_email, action, reason) values (who, 'application_' || p_decision, coalesce(w.first_name, '') || ' · ' || w.email);
  return jsonb_build_object('decision', p_decision, 'send', send, 'email', w.email, 'first_name', nullif(w.first_name, ''), 'code', c, 'days', 14);
end $$;
grant execute on function public.staff_review_application(uuid, text, text) to authenticated;

-- Called when the invite/decline email failed to send, so the button can send it again.
create or replace function public.staff_application_email_failed(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'staff only'; end if;
  update waitlist set decision_emailed = null where id = p_id;
end $$;
revoke all on function public.staff_application_email_failed(uuid) from public, anon;
grant execute on function public.staff_application_email_failed(uuid) to authenticated;

-- 8 ---------------------------------------------------------------------------------------------------------------
-- Invites sent from Waitlist & invites (batches or one person) count as emailed, so Applications doesn't offer to send them again.
CREATE OR REPLACE FUNCTION public.staff_invite_batch(p_area text, p_zips text[], p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    update waitlist set status = 'invited', invite_code = c, decision_emailed = 'approved' where id = w.id;
    out := out || jsonb_build_array(jsonb_build_object('code', c, 'email', w.email, 'first_name', nullif(w.first_name, ''), 'days', 14));
    n := n + 1;
  end loop;
  insert into audit_log(staff_email, action, reason)
    values (who, 'invite_batch', n || ' invites (approved only) · ' || coalesce(nullif(p_area, ''), 'any area') || coalesce(' · ' || array_to_string(p_zips, ','), ''));
  return out;
end $function$;
CREATE OR REPLACE FUNCTION public.staff_invite_waitlist(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare who text := staff_email(); w waitlist; c text;
begin
  if who is null then raise exception 'staff only'; end if;
  select * into w from waitlist where id = p_id;
  if w.id is null then raise exception 'not found'; end if;
  c := 'SCR-' || upper(substr(encode(gen_random_bytes(4),'hex'),1,4)) || '-' || upper(substr(encode(gen_random_bytes(4),'hex'),1,3));
  insert into invites(code, inviter_id, kind, expires_at) values (c, null, 'drop', now() + interval '14 days');
  update waitlist set status = 'invited', invite_code = c, decision_emailed = 'approved' where id = p_id;
  insert into audit_log(staff_email, action, reason) values (who, 'invite_waitlist', w.email);
  return jsonb_build_object('code', c, 'email', w.email, 'first_name', nullif(w.first_name, ''), 'days', 14);
end $function$;
