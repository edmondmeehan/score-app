-- 0093: the App Review account (Alex) is a Reserve member with a sample matchmaker and a welcome message.

create or replace function public.reviewer_refresh(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r profiles; mm uuid; added int; total int := 0; n int; nadia uuid; conv uuid; last_sender uuid; last_at timestamptz; cnt int := 0;
  lines text[] := array[
    'Morning! Any plans for the weekend?',
    'Okay, important question: best slice in the city?',
    'I just found a great little wine bar in the West Village. Want to try it this week?',
    'How was your day? Mine involved too many meetings.',
    'Coffee Thursday? I know a spot near Union Square.',
    'Saw a sunset from the High Line today. Thought you''d like it.',
    'If you could take a trip anywhere next month, where would it be?'];
begin
  perform check_server_secret(p_secret);
  -- The sample matchmaker the review account is assigned to (created once; staff can edit it in Admin → Reserve).
  select id into mm from matchmakers where name = 'ScoreDate Matchmaker' order by created_at limit 1;
  if mm is null and exists (select 1 from profiles p where public.is_reviewer(p.id)) then
    insert into matchmakers(name, bio, contact_email, active)
    values ('ScoreDate Matchmaker',
      'Hi, I''m your ScoreDate matchmaker. I''ll get to know what you''re looking for, then hand-pick introductions from members across the city, people you might not find on your own. Message me here anytime, or book a quick call to get started.',
      'reserve@scoredate.app', true)
    returning id into mm;
  end if;
  for r in select p.* from profiles p where public.is_reviewer(p.id) loop
    cnt := cnt + 1;
    -- Always a complete, verified Reserve member in the demo world.
    update profiles set is_demo = true, status = case when status in ('suspended','removed') then status else 'active' end,
      id_status = 'approved', photo_status = 'approved', plan = 'black',
      plan_expires_at = greatest(coalesce(plan_expires_at, now()), now() + interval '1 year'), last_active_at = now(),
      nomad = false, visit_until = null, away_until = null
    where id = r.id;
    -- Reserve comes with a matchmaker: keep the sample one assigned, with a welcome message.
    if mm is not null then
      update profiles set matchmaker_id = mm, matchmaker_assigned_at = coalesce(matchmaker_assigned_at, now())
        where id = r.id and matchmaker_id is distinct from mm;
      if not exists (select 1 from matchmaker_messages where member_id = r.id) then
        insert into matchmaker_messages(member_id, matchmaker_id, from_member, body, staff_email)
        values (r.id, mm, false, 'Welcome to Reserve! I''m your matchmaker. Tell me a little about who you''d love to meet, and I''ll start putting together a few hand-picked introductions for you.', 'reserve@scoredate.app');
      end if;
    end if;
    select * into r from profiles where id = r.id;
    -- Undo anything that would empty the app: old Drop history (so faces recycle), and blocks of demo profiles.
    delete from drops where user_id = r.id and drop_date < current_date;
    delete from blocks b using profiles p where b.blocker_id = r.id and p.id = b.blocked_id and p.is_demo;
    -- Fresh Drop of 10 for today.
    select count(*) into n from drops where user_id = r.id and drop_date = current_date;
    if n < 10 then added := fill_drop(r, 10 - n); total := total + coalesce(added, 0); end if;
    -- Keep 3+ people in "who liked you".
    insert into likes(liker, liked)
    select p.id, r.id from profiles p
    where p.is_demo and p.id <> r.id and p.status = 'active' and not public.is_reviewer(p.id)
      and (cardinality(r.seeking) = 0 or p.gender = any(r.seeking))
      and not exists (select 1 from likes l where l.liker = p.id and l.liked = r.id)
      and not exists (select 1 from likes l where l.liker = r.id and l.liked = p.id)
    order by random()
    limit greatest(0, 3 - (select count(*) from likes l where l.liked = r.id
                              and not exists (select 1 from likes x where x.liker = r.id and x.liked = l.liker)))
    on conflict do nothing;
    -- Keep the chat with Nadia open, with something new to reply to each day.
    select p.id into nadia from profiles p join auth.users u on u.id = p.id where u.email = 'nadia.t1@seed.scoredate.test';
    if nadia is not null then
      insert into likes(liker, liked) values (r.id, nadia), (nadia, r.id) on conflict do nothing;
      insert into conversations(user_a, user_b) values (least(r.id, nadia), greatest(r.id, nadia)) on conflict (user_a, user_b) do nothing;
      update conversations set ended_at = null, ended_by = null where user_a = least(r.id, nadia) and user_b = greatest(r.id, nadia);
      select id into conv from conversations where user_a = least(r.id, nadia) and user_b = greatest(r.id, nadia);
      select sender_id, created_at into last_sender, last_at from messages where conversation_id = conv order by created_at desc limit 1;
      if last_sender is null or last_sender = r.id or last_at < now() - interval '20 hours' then
        insert into messages(conversation_id, sender_id, body) values (conv, nadia, lines[1 + (extract(doy from now())::int % array_length(lines, 1))]);
      end if;
    end if;
  end loop;
  return jsonb_build_object('reviewers', cnt, 'drop_added', total);
end $$;
revoke all on function public.reviewer_refresh(text) from public, authenticated;
grant execute on function public.reviewer_refresh(text) to anon;

select public.reviewer_refresh((select value from private.private_secrets where key = 'webhook_secret')) as reviewer_ready;
