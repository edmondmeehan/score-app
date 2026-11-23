-- 0090: Paid event tickets (Stripe). Events and dinners happen in person, so Apple lets them be paid outside in-app purchase.
-- An event with a ticket price needs a paid ticket instead of a free RSVP. Buying holds a spot for 30 minutes while the member
-- pays on Stripe Checkout; Stripe's webhook marks the ticket paid and adds the RSVP. Members can cancel for a full refund until
-- refund_hours before the start; after that, staff can still refund from Admin → Events. Safe to re-run.

alter table public.events add column if not exists ticket_cents int check (ticket_cents is null or ticket_cents between 100 and 100000);
alter table public.events add column if not exists refund_hours int not null default 48 check (refund_hours between 0 and 336);

create table if not exists public.event_tickets (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','paid','refunded','expired')),
  amount_cents int not null,
  checkout_id text,
  payment_intent text,
  livemode boolean,
  hold_until timestamptz not null default now() + interval '32 minutes',
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  refunded_at timestamptz
);
create unique index if not exists event_tickets_one_active on public.event_tickets(event_id, user_id) where status in ('pending','paid');
create index if not exists event_tickets_pi on public.event_tickets(payment_intent);
create index if not exists event_tickets_event on public.event_tickets(event_id, status);
alter table public.event_tickets enable row level security;
drop policy if exists event_tickets_own on public.event_tickets;
create policy event_tickets_own on public.event_tickets for select using (user_id = auth.uid() or public.is_staff());

-- RSVP (0017) + paid events: a ticketed event can't be joined for free (only its waitlist, once sold out),
-- a paid ticket is cancelled through a refund, and a freed spot is offered to the waitlist instead of filled automatically.
create or replace function public.rsvp_event(p_event uuid, p_going boolean) returns text
language plpgsql security definer set search_path = public as $$
declare e events; me profiles; going int; st text; promoted uuid; held int; w record;
begin
  select * into me from profiles where id = auth.uid();
  select * into e from events where id = p_event for update;
  if e.id is null or e.status <> 'published' then raise exception 'event not available'; end if;
  if e.starts_at < now() then raise exception 'this event already started'; end if;

  if not p_going then
    if exists (select 1 from event_tickets where event_id = e.id and user_id = me.id and status = 'paid') then
      raise exception 'You have a paid ticket. Use “Cancel and refund” instead.';
    end if;
    update event_rsvps set status = 'cancelled', updated_at = now() where event_id = e.id and user_id = me.id and status <> 'cancelled';
    if coalesce(e.ticket_cents, 0) > 0 then
      for w in select user_id from event_rsvps where event_id = e.id and status = 'waitlist' loop
        perform notify(w.user_id, null, 'event_spot', 'reminder', 'A spot opened up', e.title || ' has a ticket available. First to buy gets it.', '/app/events/' || e.id, 'eventspot:' || e.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'), true);
      end loop;
      return 'cancelled';
    end if;
    select user_id into promoted from event_rsvps where event_id = e.id and status = 'waitlist' order by created_at limit 1;
    if promoted is not null and (select count(*) from event_rsvps where event_id = e.id and status = 'going') < e.capacity then
      update event_rsvps set status = 'going', updated_at = now() where event_id = e.id and user_id = promoted;
    end if;
    return 'cancelled';
  end if;

  if me.plan not in ('membership','premium','black') then raise exception 'events are for members. Pick a plan to RSVP.'; end if;
  if e.founders_only and not coalesce(me.is_founder, false) then raise exception 'This event is for Founding Members.'; end if;
  if me.plan <> 'black' and not e.founders_only and e.published_at + make_interval(hours => e.black_priority_hours) > now() then
    raise exception 'Reserve members get first access. RSVPs open to everyone %', to_char((e.published_at + make_interval(hours => e.black_priority_hours)) at time zone 'America/New_York', 'FMDay at FMHH12:MI am');
  end if;
  select count(*) into going from event_rsvps where event_id = e.id and status = 'going' and user_id <> me.id;
  if coalesce(e.ticket_cents, 0) > 0 then
    select count(*) into held from event_tickets where event_id = e.id and user_id <> me.id and status = 'pending' and hold_until > now();
    if going + held < e.capacity then raise exception 'This event needs a ticket. Tap Buy ticket.'; end if;
    insert into event_rsvps(event_id, user_id, status) values (e.id, me.id, 'waitlist')
      on conflict (event_id, user_id) do update set status = case when event_rsvps.status = 'going' then 'going' else 'waitlist' end, updated_at = now()
      returning status into st;
    return st;
  end if;
  st := case when going < e.capacity then 'going' else 'waitlist' end;
  insert into event_rsvps(event_id, user_id, status) values (e.id, me.id, st)
    on conflict (event_id, user_id) do update set status = case when event_rsvps.status = 'going' then 'going' else excluded.status end, updated_at = now()
    returning status into st;
  return st;
end $$;

-- Member: hold a spot for 30 minutes before paying. Same rules as an RSVP. Returns what the server needs for Stripe Checkout.
create or replace function public.ticket_hold(p_event uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e events; me profiles; going int; held int; t event_tickets;
begin
  select * into me from profiles where id = auth.uid();
  select * into e from events where id = p_event for update;
  if me.id is null then raise exception 'Please sign in.'; end if;
  if e.id is null or e.status <> 'published' then raise exception 'event not available'; end if;
  if coalesce(e.ticket_cents, 0) = 0 then raise exception 'This event is free. Just RSVP.'; end if;
  if e.starts_at < now() then raise exception 'this event already started'; end if;
  if me.plan not in ('membership','premium','black') then raise exception 'events are for members. Pick a plan first.'; end if;
  if e.founders_only and not coalesce(me.is_founder, false) then raise exception 'This event is for Founding Members.'; end if;
  if me.plan <> 'black' and not e.founders_only and e.published_at + make_interval(hours => e.black_priority_hours) > now() then
    raise exception 'Reserve members get first access. Tickets open to everyone %', to_char((e.published_at + make_interval(hours => e.black_priority_hours)) at time zone 'America/New_York', 'FMDay at FMHH12:MI am');
  end if;
  if exists (select 1 from event_tickets where event_id = e.id and user_id = me.id and status = 'paid') then raise exception 'You already have a ticket.'; end if;
  update event_tickets set status = 'expired' where event_id = e.id and status = 'pending' and hold_until < now();
  select count(*) into going from event_rsvps where event_id = e.id and status = 'going' and user_id <> me.id;
  select count(*) into held from event_tickets where event_id = e.id and user_id <> me.id and status = 'pending';
  if going + held >= e.capacity then raise exception 'Sold out. Join the waitlist and we’ll tell you if a spot opens.'; end if;
  select * into t from event_tickets where event_id = e.id and user_id = me.id and status = 'pending';
  if t.id is null then
    insert into event_tickets(event_id, user_id, amount_cents) values (e.id, me.id, e.ticket_cents) returning * into t;
  else
    update event_tickets set hold_until = now() + interval '32 minutes', amount_cents = e.ticket_cents, checkout_id = null where id = t.id returning * into t;
  end if;
  return jsonb_build_object('ticket_id', t.id, 'amount_cents', t.amount_cents, 'title', e.title, 'starts_at', e.starts_at, 'venue', e.venue,
    'email', (select email from auth.users where id = me.id));
end $$;
revoke all on function public.ticket_hold(uuid) from public, anon;
grant execute on function public.ticket_hold(uuid) to authenticated;

-- Server: remember the Stripe Checkout session for a held ticket.
create or replace function public.ticket_set_checkout(p_secret text, p_ticket uuid, p_checkout text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform check_server_secret(p_secret);
  update event_tickets set checkout_id = p_checkout where id = p_ticket and status = 'pending';
end $$;
revoke all on function public.ticket_set_checkout(text, uuid, text) from public, authenticated;
grant execute on function public.ticket_set_checkout(text, uuid, text) to anon;

-- Server (Stripe webhook, or test mode with no Stripe): the ticket is paid. Adds the RSVP and tells the member. Idempotent.
create or replace function public.ticket_paid(p_secret text, p_ticket uuid, p_checkout text, p_payment_intent text, p_amount int, p_livemode boolean) returns text
language plpgsql security definer set search_path = public as $$
declare t event_tickets; e events;
begin
  perform check_server_secret(p_secret);
  select * into t from event_tickets where id = p_ticket for update;
  if t.id is null then return 'unknown'; end if;
  if t.status in ('paid','refunded') then return t.status; end if;
  update event_tickets set status = 'paid', paid_at = now(), checkout_id = coalesce(p_checkout, checkout_id), payment_intent = p_payment_intent,
    amount_cents = coalesce(p_amount, amount_cents), livemode = p_livemode where id = t.id;
  insert into event_rsvps(event_id, user_id, status) values (t.event_id, t.user_id, 'going')
    on conflict (event_id, user_id) do update set status = 'going', updated_at = now();
  select * into e from events where id = t.event_id;
  perform notify(t.user_id, null, 'event_ticket', 'reminder', 'You’re going to ' || e.title,
    'Ticket confirmed. ' || to_char(e.starts_at at time zone 'America/New_York', 'FMDy, FMMon FMDD at FMHH12:MI am') || ' · ' || e.venue || '. Your pass is on the event page.',
    '/app/events/' || e.id, 'ticket:' || t.id, true);
  return 'paid';
end $$;
revoke all on function public.ticket_paid(text, uuid, text, text, int, boolean) from public, authenticated;
grant execute on function public.ticket_paid(text, uuid, text, text, int, boolean) to anon;

-- Server: a ticket was refunded (by the member, staff, or straight from the Stripe dashboard). Frees the spot. Idempotent.
create or replace function public.ticket_refunded(p_secret text, p_ticket uuid, p_payment_intent text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t event_tickets; e events; w record;
begin
  perform check_server_secret(p_secret);
  select * into t from event_tickets where (p_ticket is not null and id = p_ticket) or (p_ticket is null and payment_intent = p_payment_intent and payment_intent is not null)
    order by paid_at desc nulls last limit 1 for update;
  if t.id is null then return jsonb_build_object('ok', false); end if;
  if t.status = 'refunded' then return jsonb_build_object('ok', true, 'already', true); end if;
  update event_tickets set status = 'refunded', refunded_at = now() where id = t.id;
  update event_rsvps set status = 'cancelled', updated_at = now() where event_id = t.event_id and user_id = t.user_id and status = 'going';
  select * into e from events where id = t.event_id;
  perform notify(t.user_id, null, 'event_refund', 'reminder', 'Ticket refunded', 'Your ' || e.title || ' ticket was refunded. It can take 5–10 days to show on your card.', '/app/events/' || e.id, 'refund:' || t.id, true);
  if e.status = 'published' and e.starts_at > now() then
    for w in select user_id from event_rsvps where event_id = e.id and status = 'waitlist' loop
      perform notify(w.user_id, null, 'event_spot', 'reminder', 'A spot opened up', e.title || ' has a ticket available. First to buy gets it.', '/app/events/' || e.id, 'eventspot:' || e.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'), true);
    end loop;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.ticket_refunded(text, uuid, text) from public, authenticated;
grant execute on function public.ticket_refunded(text, uuid, text) to anon;

-- Member: can I cancel for a refund? Returns the ticket to refund (the server talks to Stripe, then calls ticket_refunded).
create or replace function public.ticket_refund_check(p_event uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t event_tickets; e events;
begin
  select * into e from events where id = p_event;
  select * into t from event_tickets where event_id = p_event and user_id = auth.uid() and status = 'paid';
  if t.id is null then raise exception 'No paid ticket found.'; end if;
  if e.status = 'published' and now() > e.starts_at - make_interval(hours => e.refund_hours) then
    raise exception 'Refunds closed % before the event. Write to us in Help if something came up.', case when e.refund_hours = 1 then '1 hour' else e.refund_hours || ' hours' end;
  end if;
  return jsonb_build_object('ticket_id', t.id, 'payment_intent', t.payment_intent, 'amount_cents', t.amount_cents, 'livemode', t.livemode);
end $$;
revoke all on function public.ticket_refund_check(uuid) from public, anon;
grant execute on function public.ticket_refund_check(uuid) to authenticated;

-- Staff: ticket price and refund window (kept separate from staff_save_event so the event form keeps working).
create or replace function public.staff_set_event_ticket(p_id uuid, p_cents int, p_refund_hours int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'staff only'; end if;
  if p_cents is not null and p_cents not between 100 and 100000 then raise exception 'Ticket price must be between $1 and $1,000 (or blank for free).'; end if;
  if exists (select 1 from event_tickets where event_id = p_id and status = 'paid') and p_cents is distinct from (select ticket_cents from events where id = p_id) then
    raise exception 'Tickets are already sold, so the price can’t change. Refund them first or make a new event.';
  end if;
  update events set ticket_cents = p_cents, refund_hours = coalesce(p_refund_hours, refund_hours) where id = p_id;
end $$;
revoke all on function public.staff_set_event_ticket(uuid, int, int) from public, anon;
grant execute on function public.staff_set_event_ticket(uuid, int, int) to authenticated;

-- Staff: tickets for one event (Admin → Events).
create or replace function public.staff_event_tickets(p_event uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'staff only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'user_id', t.user_id, 'name', p.first_name, 'status', t.status, 'amount_cents', t.amount_cents,
      'paid_at', t.paid_at, 'refunded_at', t.refunded_at, 'payment_intent', t.payment_intent, 'livemode', t.livemode) order by t.paid_at desc nulls last)
    from event_tickets t join profiles p on p.id = t.user_id where t.event_id = p_event and t.status in ('paid','refunded')), '[]');
end $$;
grant execute on function public.staff_event_tickets(uuid) to authenticated;

-- Server: staff refund check (owner-only action in the app checks the role too).
create or replace function public.staff_ticket_for_refund(p_ticket uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t event_tickets;
begin
  if staff_role() is distinct from 'owner' then raise exception 'owner only'; end if;
  select * into t from event_tickets where id = p_ticket and status = 'paid';
  if t.id is null then raise exception 'That ticket isn’t paid (or was already refunded).'; end if;
  insert into audit_log(staff_email, action, reason) values (staff_email(), 'ticket_refund', format('ticket=%s amount=%s', t.id, t.amount_cents));
  return jsonb_build_object('ticket_id', t.id, 'payment_intent', t.payment_intent, 'amount_cents', t.amount_cents, 'livemode', t.livemode, 'event_id', t.event_id);
end $$;
revoke all on function public.staff_ticket_for_refund(uuid) from public, anon;
grant execute on function public.staff_ticket_for_refund(uuid) to authenticated;

-- "Download my data" (0088) + event tickets.
create or replace function public.my_data_export() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); my_email text;
begin
  if uid is null then raise exception 'Please sign in.'; end if;
  select email into my_email from auth.users where id = uid;
  return jsonb_build_object(
    'exported_at', now(),
    'note', 'Your ScoreDate data. ScoreDate never stores your exact credit score or credit report, only your band and trend. ID images and your ID selfie stay with our verification partner and are not included.',
    'account', (select jsonb_build_object('email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at) from auth.users u where u.id = uid),
    'profile', (select to_jsonb(p) from profiles p where p.id = uid),
    'waitlist', (select jsonb_build_object('joined', w.created_at, 'zip', w.zip, 'status', w.status, 'founder', w.founder) from waitlist w where lower(w.email) = lower(my_email) limit 1),
    'photos', coalesce((select jsonb_agg(jsonb_build_object('position', position, 'status', match_status, 'created_at', created_at)) from photos where user_id = uid), '[]'),
    'money_quiz', (select answers from compat_answers where user_id = uid),
    'conversations', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'with', first_name_of(case when c.user_a = uid then c.user_b else c.user_a end), 'started', c.created_at, 'ended', c.ended_at)) from conversations c where uid in (c.user_a, c.user_b)), '[]'),
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object('conversation', conversation_id, 'body', body, 'photo', image_path is not null, 'voice_note', audio_path is not null, 'sent', created_at) order by created_at) from messages where sender_id = uid), '[]'),
    'reactions_given', coalesce((select jsonb_agg(jsonb_build_object('conversation', conversation_id, 'reaction', kind, 'at', updated_at)) from message_reactions where user_id = uid and kind is not null), '[]'),
    'likes_given', coalesce((select jsonb_agg(jsonb_build_object('who', first_name_of(liked), 'at', created_at)) from likes where liker = uid), '[]'),
    'profiles_viewed', coalesce((select jsonb_agg(jsonb_build_object('who', first_name_of(viewed), 'day', day)) from profile_views where viewer = uid), '[]'),
    'blind_rounds', coalesce((select jsonb_agg(jsonb_build_object('score', score, 'at', created_at)) from blind_rounds where uid in (user_a, user_b)), '[]'),
    'date_plans', coalesce((select jsonb_agg(jsonb_build_object('place', d.place, 'when', d.starts_at, 'status', d.status)) from date_plans d where d.proposer_id = uid), '[]'),
    'event_rsvps', coalesce((select jsonb_agg(jsonb_build_object('event', e.title, 'status', r.status, 'rsvp_at', r.created_at, 'checked_in_at', r.checked_in_at, 'hidden_from_whos_here', r.hide_here)) from event_rsvps r join events e on e.id = r.event_id where r.user_id = uid), '[]'),
    'event_hearts_given', coalesce((select jsonb_agg(jsonb_build_object('event', e.title, 'who', first_name_of(i.to_id), 'at', i.created_at)) from event_interest i join events e on e.id = i.event_id where i.from_id = uid), '[]'),
    'event_hellos_sent', coalesce((select jsonb_agg(jsonb_build_object('event', e.title, 'who', first_name_of(w.to_id), 'at', w.created_at)) from event_waves w join events e on e.id = w.event_id where w.from_id = uid), '[]'),
    'invites_created', coalesce((select jsonb_agg(jsonb_build_object('code', code, 'kind', kind, 'created', created_at, 'redeemed', redeemed_at is not null)) from invites where inviter_id = uid), '[]'),
    'verification_security_signals', coalesce((select jsonb_agg(jsonb_build_object('step', step, 'ip', ip, 'city', city, 'region', region, 'country', country, 'device', user_agent, 'at', created_at)) from verification_signals where user_id = uid), '[]'),
    'reports_filed', coalesce((select jsonb_agg(jsonb_build_object('reason', reason, 'status', status, 'at', created_at)) from reports where reporter_id = uid), '[]'),
    'support_tickets', coalesce((select jsonb_agg(jsonb_build_object('subject', subject, 'body', body, 'status', status, 'at', created_at)) from support_tickets where user_id = uid), '[]'),
    'event_tickets', coalesce((select jsonb_agg(jsonb_build_object('event', e.title, 'status', t.status, 'amount', round(t.amount_cents / 100.0, 2), 'bought', t.paid_at, 'refunded', t.refunded_at)) from event_tickets t join events e on e.id = t.event_id where t.user_id = uid and t.status in ('paid','refunded')), '[]'),
    'billing', coalesce((select jsonb_agg(jsonb_build_object('type', type, 'product', product_id, 'store', store, 'at', received_at)) from billing_events where user_id = uid), '[]'),
    'screenshots_detected', (select count(*) from screenshot_events where user_id = uid),
    'blocked', coalesce((select jsonb_agg(first_name_of(blocked_id)) from blocks where blocker_id = uid), '[]'));
end $$;
grant execute on function public.my_data_export() to authenticated;
