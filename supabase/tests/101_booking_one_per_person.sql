-- Rolled-back test for booking_one_per_person (run after the migration in one
-- transaction): nobody has two booking links, and a second one is refused.
-- Ends by raising its result: nothing is kept.
do $t$
declare r text; someone uuid; code text;
begin
  select user_id into someone from public.booking_configurations order by created_at limit 1;
  r := 'dup_users=' || (select count(*) from (select user_id from public.booking_configurations
                                                group by 1 having count(*) > 1) x)::text;     -- 0
  begin
    insert into public.booking_configurations
    select (jsonb_populate_record(null::public.booking_configurations,
             to_jsonb(b) || jsonb_build_object('id', gen_random_uuid(), 'short_code', 'test-dup-xyz9'))).*
      from public.booking_configurations b where user_id = someone;
    code := 'inserted';
  exception when others then code := sqlstate; end;
  r := r || ' second=' || code;                                                              -- 23505
  raise exception 'RESULT %', r;
end $t$;
