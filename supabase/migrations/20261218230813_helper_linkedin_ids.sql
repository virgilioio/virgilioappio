-- Gio Helper, LinkedIn filters (2026-12-18): LinkedIn's own numbers for places, companies,
-- industries and schools, learned once and remembered for the whole workspace.
-- LinkedIn's people search carries its filters in the address (geoUrn, currentCompany,
-- pastCompany, industry, schoolFilter), each by LinkedIn's number for the thing ("Mexico
-- City", "Rappi"). The first time Gio needs one it sets the filter on the page, reads the
-- number back from the address and keeps it here; from then on every search in the
-- workspace opens with that filter already set. A name LinkedIn spells another way
-- ("Ciudad de Mexico") is a row of its own pointing at the same number.
-- Only the server reads and writes (service role; no policy on purpose). Nothing here
-- is ever erased: a wrong number is corrected by writing the right one over it.

create table public.helper_linkedin_ids (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants(id),
  kind          text not null check (kind in ('geo', 'company', 'industry', 'school')),
  name          text not null,
  name_key      text not null,
  linkedin_id   text not null,
  learned_by    uuid,
  learned_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  constraint helper_linkedin_ids_name_length check (char_length(name) between 1 and 160 and char_length(name_key) between 1 and 160),
  constraint helper_linkedin_ids_number check (linkedin_id ~ '^[0-9]{1,20}$'),
  constraint helper_linkedin_ids_one_per_name unique (tenant_id, kind, name_key)
);
comment on table public.helper_linkedin_ids is
  'LinkedIn''s number for a place, company, industry or school, learned by Gio Helper when it set that filter on a LinkedIn people search, so later searches in the workspace open with the filter set. Read and written only by the helper-agent function.';
comment on column public.helper_linkedin_ids.kind is 'geo (Locations), company (Current and Past company), industry, school.';
comment on column public.helper_linkedin_ids.name_key is 'The name lower case, without accents or punctuation, spaces collapsed: what a search looks up.';
comment on column public.helper_linkedin_ids.linkedin_id is 'LinkedIn''s number for it, as the search address carries it.';
comment on column public.helper_linkedin_ids.last_used_at is 'When a search last opened with it.';

alter table public.helper_linkedin_ids enable row level security;
revoke all on table public.helper_linkedin_ids from anon, authenticated;
