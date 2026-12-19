-- Gio Helper as a candidate source (Allan, 2026-12-19).
-- Gio Helper, the ATS's Chrome side panel, now saves the people it adds with
-- source 'gio_helper' (chrome-extension-api), shown as "Gio Helper". The old
-- LinkedIn Companion keeps 'linkedin_extension'. A Gio Helper candidate is
-- someone found on LinkedIn, so it keeps every rule a LinkedIn extension
-- candidate had:
--   * provenance_source_for: its values come from the extension.
--   * candidates_skip_suppressed: someone who asked to be removed is never added again.
--   * candidates_due_for_notice: they get the privacy notice email.
-- And the people Gio Helper added before this (since it went out on
-- 2026-12-17; the old Companion last added someone in July) are relabelled.

create or replace function public.provenance_source_for(p_source text)
returns text
language sql immutable parallel safe set search_path = '' as $$
  select case lower(btrim(coalesce(p_source, '')))
    when 'apollo' then 'apollo'
    when 'linkedin_extension' then 'extension'
    when 'gio_helper' then 'extension'
    when 'public_posting' then 'application'
    when 'direct application' then 'application'
    when 'virgilio career page' then 'application'
    when 'talent' then 'application'
    when 'talent.com' then 'application'
    when 'occ mundial' then 'application'
    when 'occ.com.mx' then 'application'
    when 'gohire' then 'application'
    when 'job_import' then 'import'
    when 'import' then 'import'
    when 'csv_import' then 'import'
    when 'pdl' then 'pdl'
    when 'coresignal' then 'coresignal'
    else null
  end
$$;

create or replace function public.candidates_skip_suppressed()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.source, '') not in ('apollo', 'pdl', 'people_data_labs', 'coresignal', 'LinkedIn', 'linkedin_extension', 'gio_helper', 'Sourcing') then
    return new;
  end if;
  if exists (
    select 1 from public.privacy_suppressions s
    where s.tenant_id = new.tenant_id
      and (
        (s.kind = 'email' and s.value_hash in (public.privacy_hash('email', new.email), public.privacy_hash('email', new.contact_email)))
        or (s.kind = 'linkedin' and s.value_hash = public.privacy_hash('linkedin', coalesce(new.linkedin_slug, new.linkedin_url)))
        or (s.kind = 'apollo' and s.value_hash = public.privacy_hash('apollo', new.apollo_id))
      )
  ) then
    return null; -- skipped: this person asked to be removed
  end if;
  return new;
end $$;

create or replace function public.candidates_due_for_notice(p_tenant uuid, p_limit integer)
returns table(candidate_id uuid, email text, first_name text, source text, created_at timestamp with time zone)
language sql stable security definer set search_path = '' as $$
  select c.id,
         lower(btrim(coalesce(nullif(c.email, ''), c.contact_email))),
         nullif(split_part(btrim(coalesce(c.candidate_name, '')), ' ', 1), ''),
         c.source,
         c.created_at
  from public.candidates c
  where c.tenant_id = p_tenant
    and c.deleted_at is null
    and c.privacy_notice_at is null
    and c.source in ('apollo', 'pdl', 'people_data_labs', 'coresignal', 'LinkedIn', 'linkedin_extension', 'gio_helper', 'Sourcing')
    and coalesce(nullif(c.email, ''), c.contact_email) is not null
    and coalesce(nullif(c.email, ''), c.contact_email) like '%@%'
  order by c.created_at desc
  limit greatest(0, least(p_limit, 1000));
$$;
revoke execute on function public.candidates_due_for_notice(uuid, integer) from public, anon, authenticated;

-- The people Gio Helper added before it named itself.
update public.candidates
   set source = 'gio_helper'
 where source = 'linkedin_extension'
   and created_at >= '2026-12-17 00:00:00+00';
