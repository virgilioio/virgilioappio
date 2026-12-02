-- Rolled-back test for job_stage_keep_scorecards (run after the migration in one
-- transaction): a stage holding scorecards can't be erased; an unused one can.
-- Ends by raising its result: nothing is kept.
do $t$
declare code text; s_cards uuid; s_plain uuid; r text;
begin
  select h.id into s_cards from public.job_hiring_stages h
   where exists (select 1 from public.job_stage_scorecards c where c.stage_instance_id = h.id)
     and not exists (select 1 from public.scheduled_bookings b where b.job_hiring_stage_id = h.id) limit 1;
  select h.id into s_plain from public.job_hiring_stages h
   where not exists (select 1 from public.job_stage_scorecards c where c.stage_instance_id = h.id)
     and not exists (select 1 from public.scheduled_bookings b where b.job_hiring_stage_id = h.id)
     and not exists (select 1 from public.job_candidate_associations a where a.current_stage_id = h.id)
     and not exists (select 1 from public.job_candidate_stage_history x where x.from_stage_id = h.id or x.to_stage_id = h.id)
   limit 1;
  begin delete from public.job_hiring_stages where id = s_cards; code := 'gone'; exception when others then code := sqlstate; end;
  r := 'with_scorecards=' || code;                                                           -- GJS07
  begin delete from public.job_hiring_stages where id = s_plain; code := 'gone'; exception when others then code := sqlstate; end;
  r := r || ' unused=' || code;                                                              -- gone
  raise exception 'RESULT %', r;
end $t$;
