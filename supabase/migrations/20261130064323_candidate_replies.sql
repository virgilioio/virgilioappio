-- Candidate replies (2026-11-30). When a candidate writes back, the right person
-- hears about it: a bell ("Priya Raman replied", the job, the first words) and
-- an email that shows the reply itself (candidate-reply-notify).
--   * Who: a reply synced from Gmail goes only to the owner of the mailbox it's
--     in (nobody reads another person's mailbox, admins included). A reply that
--     came through a job's reply-to address belongs to no mailbox: it goes to
--     whoever sent the last email in that conversation, else the job's Recruiters.
--   * When: replies that arrived in the last 2 days (a first Gmail sync pulls in
--     a week of old mail), never automatic mail (email_is_automatic, which now
--     also reads the headers the Gmail sync keeps in raw_message_data), never a
--     teammate writing.
--   * Email: at most one per conversation every 30 minutes; a reply that comes
--     in while one waits replaces it, so the email shows the latest.
--   * Settings: "Candidate replies" in-app, email and push switches, on by default.

alter type public.notification_category add value if not exists 'candidate_reply';

alter table public.notification_preferences
  add column if not exists candidate_reply_in_app boolean not null default true,
  add column if not exists candidate_reply_email boolean not null default true,
  add column if not exists candidate_reply_push boolean not null default true;

-- emit_notification: as before, plus the candidate_reply in-app switch.
create or replace function public.emit_notification(_user_id uuid, _tenant_id uuid, _category notification_category, _actor_user_id uuid, _actor_name text, _actor_avatar_url text, _title text, _subtitle text, _preview text, _entity_kind text, _entity_id uuid, _job_id uuid, _candidate_id uuid, _action_url text, _metadata jsonb)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
DECLARE
  prefs RECORD;
  in_app BOOLEAN;
  notif_id UUID;
  service_key TEXT;
  func_url TEXT;
BEGIN
  IF _user_id IS NULL THEN RETURN NULL; END IF;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO prefs FROM public.notification_preferences WHERE user_id = _user_id;

  in_app := CASE _category
    WHEN 'mention' THEN prefs.mention_in_app
    WHEN 'application_batch' THEN prefs.application_batch_in_app
    WHEN 'scorecard_submitted' THEN prefs.scorecard_submitted_in_app
    WHEN 'interview_event' THEN prefs.interview_event_in_app
    WHEN 'offer_event' THEN prefs.offer_event_in_app
    WHEN 'posting_status' THEN prefs.posting_status_in_app
    WHEN 'daily_digest' THEN prefs.daily_digest_in_app
    WHEN 'candidate_reply' THEN prefs.candidate_reply_in_app
  END;

  IF NOT COALESCE(in_app, true) THEN RETURN NULL; END IF;

  INSERT INTO public.notifications (
    user_id, tenant_id, category, actor_user_id, actor_name, actor_avatar_url,
    title, subtitle, preview, entity_kind, entity_id, job_id, candidate_id,
    action_url, metadata
  ) VALUES (
    _user_id, _tenant_id, _category, _actor_user_id, _actor_name, _actor_avatar_url,
    _title, _subtitle, _preview, _entity_kind, _entity_id, _job_id, _candidate_id,
    _action_url, COALESCE(_metadata, '{}'::jsonb)
  )
  RETURNING id INTO notif_id;

  -- Fire-and-forget Web Push dispatch (respects per-category push pref inside the function)
  BEGIN
    service_key := current_setting('app.settings.service_role_key', true);
    func_url := 'https://etrxjxstjfcozdjumfsj.supabase.co/functions/v1/dispatch-push-notification';
    IF service_key IS NOT NULL AND service_key <> '' THEN
      PERFORM extensions.http_post(
        url := func_url,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || service_key
        ),
        body := jsonb_build_object('notification_id', notif_id)
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- never block the insert because of push dispatch issues
    NULL;
  END;

  RETURN notif_id;
END $function$;

-- inbox_access() for someone else: whether they can open the Inbox (an active
-- admin, or a Recruiter or Sourcer seat on an open job), so a bell links there.
create or replace function public.inbox_access_of(_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
      select 1 from public.members m
       where m.user_id = _uid and m.user_status = 'active' and m.system_role = 'admin'
         and m.user_type::text <> 'external')
    or exists (
      select 1
        from public.job_assignments s
        join public.jobs j on j.id = s.job_id
        join public.members m on m.user_id = s.user_id and m.tenant_id = j.tenant_id
       where s.user_id = _uid and s.deleted_at is null
         and s.role::text in ('recruiter', 'sourcer')
         and j.status::text = 'open' and j.deleted_at is null
         and m.user_status = 'active');
$$;
revoke all on function public.inbox_access_of(uuid) from public, anon, authenticated;
grant execute on function public.inbox_access_of(uuid) to service_role;

-- The emails waiting to go out. Server only: no policies.
create table if not exists public.candidate_reply_alerts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid,
  user_id uuid not null,
  email_log_id uuid not null references public.email_logs (id) on delete cascade,
  thread_key text not null,
  candidate_id uuid not null,
  job_id uuid,
  action_url text not null,
  send_after timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts int not null default 0,
  error text,
  created_at timestamptz not null default now()
);
alter table public.candidate_reply_alerts enable row level security;
revoke all on public.candidate_reply_alerts from anon, authenticated;
create unique index if not exists candidate_reply_alerts_waiting
  on public.candidate_reply_alerts (user_id, thread_key) where sent_at is null;
create index if not exists candidate_reply_alerts_due
  on public.candidate_reply_alerts (send_after) where sent_at is null;

-- Who hears about a reply (see the header).
create or replace function public.candidate_reply_recipients(_log public.email_logs)
returns setof uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_last uuid;
begin
  if _log.user_id is not null then
    return query
      select distinct m.user_id from public.members m
       where m.user_id = _log.user_id and m.user_status = 'active'
         and (_log.tenant_id is null or m.tenant_id = _log.tenant_id);
    return;
  end if;
  if _log.thread_id is not null then
    select e.user_id into v_last
      from public.email_logs e
     where e.thread_id = _log.thread_id and e.direction = 'sent' and e.user_id is not null
       and e.candidate_id = _log.candidate_id
     order by coalesce(e.sent_at, e.created_at) desc
     limit 1;
  end if;
  if v_last is not null then
    return query
      select distinct m.user_id from public.members m
       where m.user_id = v_last and m.user_status = 'active'
         and (_log.tenant_id is null or m.tenant_id = _log.tenant_id);
    return;
  end if;
  if _log.job_id is not null then
    return query
      select distinct s.user_id
        from public.job_assignments s
        join public.jobs j on j.id = s.job_id
        join public.members m on m.user_id = s.user_id and m.tenant_id = j.tenant_id and m.user_status = 'active'
       where s.job_id = _log.job_id and s.deleted_at is null and s.role::text = 'recruiter';
  end if;
end $$;
revoke all on function public.candidate_reply_recipients(public.email_logs) from public, anon, authenticated;
grant execute on function public.candidate_reply_recipients(public.email_logs) to service_role;

create or replace function public.email_logs_z_candidate_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_at timestamptz := coalesce(new.received_at, new.created_at, now());
  v_name text;
  v_job uuid;
  v_job_title text;
  v_key text := coalesce(nullif(new.thread_id, ''), new.id::text);
  v_preview text;
  v_url text;
  v_last timestamptz;
  r uuid;
begin
  if new.direction is distinct from 'received' or new.candidate_id is null then
    return new;
  end if;
  if v_at < now() - interval '2 days'
     or public.email_is_automatic(new.subject, new.from_address, coalesce(new.headers, new.raw_message_data -> 'headers'))
     or exists (select 1 from public.profiles p where lower(p.email) = lower(btrim(new.from_address))) then
    return new;
  end if;

  select coalesce(nullif(btrim(c.candidate_name), ''), split_part(coalesce(new.from_address, ''), '@', 1), 'A candidate')
    into v_name from public.candidates c where c.id = new.candidate_id;
  v_name := coalesce(v_name, 'A candidate');

  v_job := new.job_id;
  if v_job is null then
    select a.job_id into v_job
      from public.job_candidate_associations a
      join public.jobs j on j.id = a.job_id and j.deleted_at is null
     where a.candidate_id = new.candidate_id
     order by (a.rejected_at is null) desc, a.updated_at desc nulls last
     limit 1;
  end if;
  if v_job is not null then
    select j.title into v_job_title from public.jobs j where j.id = v_job;
  end if;
  v_preview := nullif(left(regexp_replace(coalesce(nullif(btrim(new.snippet), ''), new.body_text, ''), '\s+', ' ', 'g'), 160), '');

  for r in select * from public.candidate_reply_recipients(new) loop
    v_url := case
      when new.user_id = r and nullif(new.thread_id, '') is not null and public.inbox_access_of(r)
        then '/inbox/' || new.thread_id
      when v_job is not null then '/jobs/' || v_job || '/candidates/' || new.candidate_id || '?tab=activity'
      else '/candidates/' || new.candidate_id
    end;

    perform public.emit_notification(
      r, new.tenant_id, 'candidate_reply', null, v_name, null,
      v_name || ' replied', v_job_title, v_preview, 'email', new.id, v_job, new.candidate_id, v_url,
      jsonb_build_object('thread_id', new.thread_id, 'email_log_id', new.id));

    -- The email: a reply while one waits replaces it; otherwise one every 30 minutes per conversation.
    update public.candidate_reply_alerts
       set email_log_id = new.id, job_id = v_job, action_url = v_url
     where user_id = r and thread_key = v_key and sent_at is null;
    if not found then
      select max(x.sent_at) into v_last from public.candidate_reply_alerts x
       where x.user_id = r and x.thread_key = v_key;
      insert into public.candidate_reply_alerts (tenant_id, user_id, email_log_id, thread_key, candidate_id, job_id, action_url, send_after)
      values (new.tenant_id, r, new.id, v_key, new.candidate_id, v_job, v_url,
              greatest(now(), coalesce(v_last + interval '30 minutes', now())));
    end if;
  end loop;
  return new;
exception when others then
  -- Never stop mail from syncing because a notification couldn't be made.
  raise warning 'candidate reply notification: %', sqlerrm;
  return new;
end $$;

create or replace trigger email_logs_z_candidate_reply
  after insert on public.email_logs
  for each row execute function public.email_logs_z_candidate_reply();

-- candidate-reply-notify claims what's due, with everything the email shows.
-- A reply is shown only to people who may see it: the mailbox's owner, or, for
-- a reply that came through a job's address, the people notified above.
create or replace function public.candidate_reply_claim(_limit int default 50)
returns table (
  alert_id uuid, to_email text, to_name text, wants_email boolean, time_zone text,
  candidate_name text, candidate_email text, job_title text, subject text, body_text text, body_html text,
  received_at timestamptz, attachments jsonb, action_url text, in_inbox boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  x record;
begin
  for x in
    select a.* from public.candidate_reply_alerts a
     where a.sent_at is null and a.attempts < 5 and a.send_after <= now()
       and (a.claimed_at is null or a.claimed_at < now() - interval '10 minutes')
     order by a.send_after
     limit greatest(1, least(_limit, 200))
     for update skip locked
  loop
    update public.candidate_reply_alerts set claimed_at = now(), attempts = attempts + 1 where id = x.id;
    return query
      select x.id, lower(u.email)::text,
             coalesce(nullif(btrim(p.first_name), ''), split_part(u.email, '@', 1))::text,
             coalesce(np.candidate_reply_email, true),
             coalesce(nullif(p.timezone, ''), 'America/Mexico_City')::text,
             coalesce(nullif(btrim(c.candidate_name), ''), 'A candidate')::text,
             e.from_address, j.title::text, e.subject, e.body_text, e.body_html,
             coalesce(e.received_at, e.created_at), coalesce(e.attachments, '[]'::jsonb),
             x.action_url, x.action_url like '/inbox/%'
        from public.email_logs e
        join auth.users u on u.id = x.user_id
        left join public.profiles p on p.user_id = x.user_id
        left join public.notification_preferences np on np.user_id = x.user_id
        left join public.candidates c on c.id = x.candidate_id
        left join public.jobs j on j.id = x.job_id
       where e.id = x.email_log_id;
  end loop;
end $$;
revoke all on function public.candidate_reply_claim(int) from public, anon, authenticated;
grant execute on function public.candidate_reply_claim(int) to service_role;

create or replace function public.candidate_reply_finish(_id uuid, _ok boolean, _error text default null)
returns void
language sql
security definer
set search_path = public
as $$
  update public.candidate_reply_alerts
     set sent_at = case when _ok then now() end,
         claimed_at = case when _ok then claimed_at end,
         error = case when _ok then null else left(coalesce(_error, 'failed'), 500) end
   where id = _id and sent_at is null;
$$;
revoke all on function public.candidate_reply_finish(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.candidate_reply_finish(uuid, boolean, text) to service_role;

-- Every minute, only when an email is due.
select cron.schedule(
  'candidate-reply-notify',
  '* * * * *',
  $cmd$
  select net.http_post(
    url := 'https://etrxjxstjfcozdjumfsj.supabase.co/functions/v1/candidate-reply-notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'internal_function_secret')
    ),
    body := '{}'::jsonb
  ) as request_id
  where exists (select 1 from public.candidate_reply_alerts
                 where sent_at is null and attempts < 5 and send_after <= now());
  $cmd$
);
