-- 0091: Never show the public how big ScoreDate is. No waitlist place ("#214 in line"), no "of N waiting", no founding
-- spots countdown, and no member or waitlist counts on the public map (glow levels only). Applies to the database
-- functions anyone can call too, not just the screens. Staff still see real numbers in the admin. Safe to re-run.

create or replace function public.waitlist_show_position() returns boolean
language sql stable as $$ select false $$;
grant execute on function public.waitlist_show_position() to anon, authenticated;

create or replace function public.join_waitlist(p_first text, p_last text, p_email text, p_zip text, p_job text, p_ref text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w waitlist; existing waitlist;
begin
  select * into existing from waitlist where lower(email) = lower(trim(p_email));
  if existing.id is not null then
    if existing.link_sent_at is null or existing.link_sent_at < now() - interval '1 hour' then
      update waitlist set link_sent_at = now() where id = existing.id;
      return jsonb_build_object('status', 'exists', 'resend', true, 'share_code', existing.share_code, 'status_token', existing.status_token, 'first_name', nullif(existing.first_name, ''));
    end if;
    return jsonb_build_object('status', 'exists', 'resend', false);
  end if;
  insert into waitlist(first_name, last_name, email, zip, job, referral_code)
  values (coalesce(trim(p_first), ''), nullif(trim(p_last), ''), lower(trim(p_email)), trim(p_zip), nullif(trim(p_job), ''), nullif(upper(trim(p_ref)), ''))
  returning * into w;
  return jsonb_build_object('status', 'joined', 'share_code', w.share_code, 'status_token', w.status_token,
    'founder', w.founder, 'founder_reason', w.founder_reason, 'referred', w.referred_by is not null);
end $$;
grant execute on function public.join_waitlist(text, text, text, text, text, text) to anon, authenticated;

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
    'place', coalesce(place, 'New York'));
end $$;
grant execute on function public.waitlist_status(text) to anon, authenticated;

create or replace function public.public_demand_map() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare dmin int := public_demand_min(); mmin int := map_min(); out jsonb; total int;
  demo boolean := false;  -- home page is always real data only (0018)
begin
  with
  w as (
    select place_key_for(zip) k from waitlist
    where status in ('waiting','invited') and zip is not null and (demo or email not ilike '%@seed.scoredate.test')),
  m as (
    select place_key_for(p.zip) k from profiles p join auth.users u on u.id = p.id
    where p.status in ('active','preview') and p.zip is not null and not p.map_opt_out
      and (demo or u.email not ilike '%@seed.scoredate.test')),
  lvl1 as (
    select k, sum(wn)::int wn, sum(mn)::int mn from (
      select k, 1 wn, 0 mn from w union all select k, 0, 1 from m) x
    where k is not null group by k),
  lvl2 as (
    select case when p.kind = 'neighborhood' and l.wn + l.mn < dmin then p.parent else l.k end k, sum(l.wn)::int wn, sum(l.mn)::int mn
    from lvl1 l join map_places p on p.key = l.k group by 1),
  lvl3 as (
    select case when p.kind = 'borough' and l.wn + l.mn < dmin then p.parent else l.k end k, sum(l.wn)::int wn, sum(l.mn)::int mn
    from lvl2 l join map_places p on p.key = l.k group by 1)
  select coalesce(jsonb_agg(jsonb_build_object(
      'name', p.name, 'kind', p.kind, 'lat', p.lat, 'lng', p.lng,
      'live', l.mn >= mmin,
      'members', null,
      'waiting', null,
      'level', case when l.wn + l.mn >= 8 * dmin then 'hot' when l.wn + l.mn >= 3 * dmin then 'busy' else 'growing' end)
      order by l.wn + l.mn desc), '[]'::jsonb),
    coalesce(sum(l.wn), 0)::int
  into out, total
  from lvl3 l join map_places p on p.key = l.k
  where l.wn + l.mn >= dmin;

  return jsonb_build_object('spots', out, 'demo', demo,
    'total_waiting', null);
end $$;
grant execute on function public.public_demand_map() to anon, authenticated;
