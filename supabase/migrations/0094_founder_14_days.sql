-- 0094: The Founding Member deal is now 14 days of Membership free (was up to 6 months), then $9.99/month.
-- Founders whose free period already started keep the end date they were given.

update public.app_config set value = (value - 'free_months') || '{"free_days": 14}'::jsonb where key = 'founder_deal';

create or replace function public.founder_free_days() returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select (value->>'free_days')::int from app_config where key = 'founder_deal'), 14);
$$;
revoke all on function public.founder_free_days() from public, anon, authenticated;

create or replace function public.start_founder_comp(p profiles) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select (value->>'enabled')::boolean from app_config where key = 'founder_deal'), false) then return; end if;
  if not p.is_founder or p.founder_comp_until is not null then return; end if;
  update profiles set founder_comp_until = now() + make_interval(days => founder_free_days()), founder_rate = coalesce(founder_rate, 'eligible'),
    plan = case when plan in ('none', 'preview') then 'membership' else plan end
  where id = p.id;
end $$;
revoke all on function public.start_founder_comp(profiles) from public, anon, authenticated;

create or replace function public.trg_founder_comp_start() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select (value->>'enabled')::boolean from app_config where key = 'founder_deal'), false) then return new; end if;
  if new.is_founder and new.founder_comp_until is null and new.status in ('active', 'preview') and new.id_status = 'approved' then
    new.founder_comp_until := now() + make_interval(days => founder_free_days());
    new.founder_rate := coalesce(new.founder_rate, 'eligible');
    if new.plan in ('none', 'preview') then new.plan := 'membership'; end if;
  end if;
  return new;
end $$;

-- Daily: reminders 3 days and 1 day before the free 14 days end; then back to no plan; 30 days later with no $9.99 sub → price gone.
create or replace function public.cron_founder_comp(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ended int := 0; forfeited int := 0; reminded int := 0; r profiles;
begin
  perform check_server_secret(p_secret);
  for r in select * from profiles where founder_comp_until is not null and founder_rate = 'eligible'
      and (founder_comp_until::date - current_date) in (3, 1) loop
    perform notify(r.id, null, 'founder_comp_ending', 'reminder', 'Your free Founding Membership ends soon',
      'Lock in Membership at your Founding price of $9.99/month in the ScoreDate app. It stays $9.99 as long as you stay subscribed.',
      '/plans', 'foundercomp:' || r.id || ':' || (r.founder_comp_until::date - current_date), true);
    reminded := reminded + 1;
  end loop;
  update profiles set plan = 'none', status = case when status in ('suspended', 'removed', 'taken') then status else 'onboarding' end
  where founder_comp_until < now() and plan = 'membership' and founder_rate <> 'active' and lifetime_at is null
    and (plan_expires_at is null or plan_expires_at < now());
  get diagnostics ended = row_count;
  update profiles set founder_rate = 'forfeited'
  where founder_rate = 'eligible' and founder_comp_until < now() - interval '30 days';
  get diagnostics forfeited = row_count;
  return jsonb_build_object('reminded', reminded, 'ended', ended, 'forfeited', forfeited);
end $$;
revoke all on function public.cron_founder_comp(text) from public, authenticated;
grant execute on function public.cron_founder_comp(text) to anon;

-- Paywall: founders can lock in $9.99 any time during their free 14 days (and up to 30 days after).
create or replace function public.my_founder_deal() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when p.is_founder then jsonb_build_object(
    'comp_until', p.founder_comp_until,
    'rate', p.founder_rate,
    'price', coalesce((select value->>'price' from app_config where key = 'founder_deal'), '$9.99'),
    'can_lock', coalesce(p.founder_rate, 'eligible') in ('eligible', 'active') and p.founder_comp_until is not null)
  end
  from profiles p where p.id = auth.uid();
$$;
grant execute on function public.my_founder_deal() to authenticated;

select value as founder_deal from public.app_config where key = 'founder_deal';
