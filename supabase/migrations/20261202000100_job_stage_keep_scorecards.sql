-- A stage never takes its scorecards with it (2026-12-02).
--
-- job_stage_scorecards.stage_instance_id is set to go with its stage, so taking
-- a stage out of a job's plan the old way would erase the interview notes filed
-- under it. Stages with history now leave the plan through job_stage_remove and
-- stay in the table; this refuses any other way of erasing one that still holds
-- scorecards. A whole job going away (the job row already gone) is unaffected,
-- and so is retiring a library stage, which moves the scorecards first.
--
-- Contains a delete trigger: apply from a desktop chat (cloud chats can't).

create or replace function public.job_hiring_stages_keep_scorecards()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.jobs j where j.id = old.job_id)
     and exists (select 1 from public.job_stage_scorecards s where s.stage_instance_id = old.id) then
    raise exception 'This stage holds scorecards. Remove it from the hiring plan instead; its scorecards stay.'
      using errcode = 'GJS07';
  end if;
  return old;
end;
$$;

create trigger job_hiring_stages_a_keep_scorecards
  before delete on public.job_hiring_stages
  for each row execute function public.job_hiring_stages_keep_scorecards();
