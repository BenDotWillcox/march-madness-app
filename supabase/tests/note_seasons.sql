-- Exercise the real column definition without writing to public.notes.
begin;
set local time zone 'America/Chicago';
create temporary table test_note_seasons
  (like public.notes including defaults including generated) on commit drop;

insert into test_note_seasons (id, team_id, author, content, created_at, updated_at)
values
  ('42cde510-a84d-4a7e-a644-baa7544146c0', 'test', 'A', 'Before rollover',
    '2026-06-30 23:59:59+00', '2026-11-29 18:00:00+00'),
  ('30b2ef89-6d0c-4a96-9144-1919f1e3ed17', 'test', 'B', 'After rollover',
    '2026-07-01 00:00:00+00', '2026-07-01 00:00:00+00');

update test_note_seasons set content = 'Edited', updated_at = now() where author = 'A';
do $$
begin
  if (select season from test_note_seasons where author = 'A') is distinct from 2026
     or (select season from test_note_seasons where author = 'B') is distinct from 2027 then
    raise exception 'Note seasons must follow the original creation time and the July 1 UTC boundary';
  end if;
end
$$;
rollback;
