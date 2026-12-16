-- Gio Academy adds Virgilio's people (2026-12-15; Academy docs/ia-v2.md 8.3 step 5, the identity bridge).
-- Academy's access.grant arrives through academy-events: { request_id, grant_id, org_id (Academy's
-- workspace), email, role ('admin' | 'member' | null = remove), actor_email }. academy_access_grant
-- makes or changes the Gio ATS membership: a new person is an invited member with no expiry (Academy
-- owns the invitation's life; they sign in here with Google and reconcile_pending_invitation links
-- them by email, no ATS email needed), a role change moves system_role, a removal before they joined
-- expires the invitation, and anything offboarding should do is refused with a reason. Each request
-- applies once (academy_access_requests); the answer is { ok, outcome, detail, member_id }.
-- When such a member signs in, their profile is sent to Academy (members_z_academy ->
-- academy_queue_profile), so My profile opens there once Academy has them too.
-- academy_links says which Academy workspace is which ATS workspace: data, one row for Virgilio.
-- Codes the sender has to fix (422 through academy-events): GAC06 no email, GAC09 no request id,
-- GAC10 not an ATS role, GAC11 unknown Academy workspace.

create table public.academy_links (
  academy_org_id   uuid primary key,
  tenant_id        uuid not null references public.tenants(id),
  organization_id  uuid not null references public.organizations(id),
  linked_at        timestamptz not null default now()
);
comment on table public.academy_links is
  'Which Gio Academy workspace adds people to which Gio ATS workspace (and the organization their memberships belong to).';
alter table public.academy_links enable row level security;
create policy academy_links_read on public.academy_links for select to authenticated
  using (public.is_os_admin(tenant_id));
-- Virgilio's Academy workspace adds people to Virgilio's ATS workspace.
insert into public.academy_links (academy_org_id, tenant_id, organization_id)
values ('49105bb0-54c4-459c-8e0d-1833f6676357', '5ba7b145-f251-4b18-8900-724cb06028ab', '5ba7b145-f251-4b18-8900-724cb06028ab');

create table public.academy_access_requests (
  request_id      uuid primary key,
  academy_org_id  uuid not null,
  tenant_id       uuid references public.tenants(id),
  email           text not null,
  role            text,
  outcome         text not null,
  detail          text,
  member_id       uuid,
  received_at     timestamptz not null default now()
);
comment on table public.academy_access_requests is
  'Every access.grant Gio Academy sent about a Gio ATS membership, with the answer it got. Repeats answer the same.';
create index academy_access_requests_email on public.academy_access_requests (tenant_id, email, received_at desc);
alter table public.academy_access_requests enable row level security;
create policy academy_access_requests_read on public.academy_access_requests for select to authenticated
  using (tenant_id is not null and public.is_os_admin(tenant_id));

create or replace function public.academy_access_grant(_payload jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_req uuid; v_email text; v_role text; v_org uuid; l public.academy_links%rowtype;
  prev public.academy_access_requests%rowtype; m record; v_outcome text; v_detail text; v_member uuid;
begin
  begin
    v_req := nullif(btrim(coalesce(_payload->>'request_id', '')), '')::uuid;
  exception when others then v_req := null;
  end;
  if v_req is null then
    raise exception 'The message names no request id.' using errcode = 'GAC09';
  end if;
  v_email := lower(nullif(btrim(coalesce(_payload->>'email', '')), ''));
  if v_email is null or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
    raise exception 'The message names no email.' using errcode = 'GAC06';
  end if;
  v_role := nullif(btrim(coalesce(_payload->>'role', '')), '');
  if v_role is not null and v_role not in ('admin', 'member') then
    raise exception '% is not a Gio ATS role.', v_role using errcode = 'GAC10';
  end if;
  begin
    v_org := nullif(btrim(coalesce(_payload->>'org_id', '')), '')::uuid;
  exception when others then v_org := null;
  end;
  select * into l from public.academy_links where academy_org_id = v_org;
  if l.academy_org_id is null then
    raise exception 'This Gio Academy workspace is not linked to a Gio ATS workspace.' using errcode = 'GAC11';
  end if;

  -- A repeat answers as the first time.
  select * into prev from public.academy_access_requests where request_id = v_req;
  if prev.request_id is not null then
    return jsonb_build_object('ok', prev.outcome <> 'refused', 'outcome', prev.outcome, 'detail', prev.detail,
                              'member_id', prev.member_id, 'repeat', true);
  end if;

  -- The person in this workspace, if they are: an active member first, else an invited or former one.
  select mm.* into m from public.members mm
    left join public.profiles p on p.user_id = mm.user_id
   where mm.tenant_id = l.tenant_id and coalesce(mm.user_type::text, '') <> 'external'
     and lower(coalesce(p.email, mm.invited_email)) = v_email
   order by (mm.user_status = 'active') desc, (mm.user_status = 'invited') desc, mm.created_at
   limit 1;

  if v_role is null then
    if m.id is null then
      v_outcome := 'unchanged';
    elsif m.user_status = 'invited' and m.user_id is null then
      update public.members set invite_expires_at = now() where id = m.id;
      v_outcome := 'invite_revoked'; v_member := m.id;
    elsif m.user_status = 'active' then
      v_outcome := 'refused'; v_member := m.id;
      v_detail := 'Removing Gio ATS from someone who has joined is offboarding, which comes later. Their membership stays.';
    else
      v_outcome := 'unchanged'; v_member := m.id;
    end if;

  elsif m.id is null then
    begin
      insert into public.members (organization_id, tenant_id, system_role, user_status, user_type, invited_email)
      values (l.organization_id, l.tenant_id, v_role::public.system_role, 'invited', 'member', v_email)
      returning * into m;
      if m.user_type::text = 'external' then
        raise exception 'external' using errcode = 'GAC08';
      end if;
      -- Academy owns the invitation's life: no expiry here.
      update public.members set invite_expires_at = null where id = m.id;
      v_outcome := 'invited'; v_member := m.id;
    exception when sqlstate 'GAC08' then
      v_outcome := 'refused';
      v_detail := 'Gio ATS would take this address as an external user (a client''s hiring manager or interviewer), so no Virgilio membership was made.';
    end;

  elsif m.user_status = 'invited' and m.user_id is null then
    update public.members set system_role = v_role::public.system_role, invite_expires_at = null where id = m.id;
    v_outcome := case when m.system_role::text = v_role then 'unchanged' else 'invite_updated' end; v_member := m.id;

  elsif m.user_status = 'active' then
    v_member := m.id;
    if m.system_role::text = v_role then
      v_outcome := 'unchanged';
    elsif m.user_type::text = 'platform_admin' then
      v_outcome := 'refused'; v_detail := 'Only a platform admin changes a platform admin.';
    elsif m.system_role::text = 'admin' and not exists (
        select 1 from public.members o
         where o.tenant_id = l.tenant_id and o.user_status = 'active' and o.system_role::text = 'admin' and o.id <> m.id) then
      v_outcome := 'refused'; v_detail := 'Gio ATS keeps at least one admin. Make someone else an admin first.';
    else
      update public.members set system_role = v_role::public.system_role where id = m.id;
      v_outcome := 'role_changed';
    end if;

  else
    v_outcome := 'refused'; v_member := m.id;
    v_detail := 'This person was offboarded in Gio ATS. Bringing them back comes with offboarding, later.';
  end if;

  insert into public.academy_access_requests (request_id, academy_org_id, tenant_id, email, role, outcome, detail, member_id)
  values (v_req, v_org, l.tenant_id, v_email, v_role, v_outcome, v_detail, v_member);
  return jsonb_build_object('ok', v_outcome <> 'refused', 'outcome', v_outcome, 'detail', v_detail,
                            'member_id', v_member, 'repeat', false);
end $$;
revoke all on function public.academy_access_grant(jsonb) from public, anon, authenticated;
grant execute on function public.academy_access_grant(jsonb) to service_role;

-- A member Academy added signs in here: Academy hears their profile (My profile opens there once they
-- are a member on both sides; Academy answers 409 until then and the outbox tries again).
create or replace function public.members_z_academy()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.user_status = 'active' and new.user_id is not null and old.user_status = 'invited'
     and coalesce(new.user_type::text, '') <> 'external'
     and exists (select 1 from public.academy_access_requests r
                  where r.tenant_id = new.tenant_id and r.email = lower(coalesce(new.invited_email, ''))
                    and r.outcome in ('invited', 'invite_updated')) then
    perform public.academy_queue_profile(new.tenant_id, new.user_id, null);
  end if;
  return null;
end $$;
create trigger members_z_academy after update of user_status on public.members
  for each row execute function public.members_z_academy();
