-- Run after the refresh migration in a test database, as its owner.
-- All writes roll back. This test only applies fixture payloads and never calls a provider.
begin;

insert into public.teams
  (id, name, conference, record, predictive_metrics, resume_metrics, tags, updated_at)
values
  ('cbbd-test-fl', 'Miami (FL)', 'ACC', '{"wins":20,"losses":4}', '{"netRanking":8}',
    '{"wab":2}', array['fixture'], now()),
  ('cbbd-test-oh', 'Miami (OH)', 'MAC', '{"wins":18,"losses":6}', '{"kenpomAdjEm":14}',
    '{"kpi":12}', array['fixture'], now());
insert into public.notes (id, team_id, author, content, created_at, updated_at)
values ('2d34a44b-058b-4fec-b145-f4a0dfce268f', 'cbbd-test-oh', 'Fixture', 'Watch the guards', now(), now());
insert into cbbd.team_ids (provider_id, team_id)
values (2000000167, 'cbbd-test-oh'), (2000000168, 'cbbd-test-fl');

do $$
declare
  first_day constant timestamptz := '2042-03-01T10:17:00Z';
  ohio jsonb := '{"team":"Miami","teamId":2000000167,"season":2042,"games":3,"wins":2,"losses":1,
                   "teamStats":{"threePointFieldGoals":{"made":2,"attempted":5}},"opponentStats":{}}';
  florida jsonb := '{"team":"Miami","teamId":2000000168,"season":2042,"games":7,"wins":5,"losses":2,
                     "teamStats":{},"opponentStats":{}}';
  unknown jsonb := '{"team":"Miami","teamId":2000000001,"season":2042,"games":9,"wins":9,"losses":0}';
  res record;
  old_teams jsonb;
  new_teams jsonb;
  old_note jsonb;
  snapshot jsonb;
  malformed jsonb;
begin
  if (select team_id from cbbd.team_ids where provider_id = 167) is distinct from 'miami-oh'
    or (select team_id from cbbd.team_ids where provider_id = 168) is distinct from 'miami-fl' then
    raise exception 'The two real Miami school IDs are incorrectly mapped';
  end if;
  select jsonb_object_agg(t.id, to_jsonb(t) - 'cbbd_stats' - 'updated_at') into old_teams
    from public.teams t where t.id in ('cbbd-test-fl','cbbd-test-oh');
  select to_jsonb(n) into strict old_note from public.notes n where n.team_id = 'cbbd-test-oh';
  select * into res from cbbd.apply_snapshot(jsonb_build_array(ohio, florida, unknown), 2042, first_day);
  if res.matched <> 2 or res.unmapped is distinct from '[{"id":2000000001,"team":"Miami"}]'::jsonb then
    raise exception 'Expected two matched teams and one unrecognized provider ID';
  end if;
  if (select cbbd_stats->'record' from public.teams where id = 'cbbd-test-fl') is distinct from '{"wins":5,"losses":2}'::jsonb
     or (select cbbd_stats->'record' from public.teams where id = 'cbbd-test-oh') is distinct from '{"wins":2,"losses":1}'::jsonb then
    raise exception 'Teams with the same provider display name received another school’s record';
  end if;
  select data into strict snapshot from cbbd.snapshots
    where team_id = 'cbbd-test-oh' and season = 2042 and snapshot_date = '2042-03-01';
  if snapshot#>'{metrics,threeFgPct}' is distinct from '40'::jsonb then raise exception 'Missing shot rate'; end if;

  -- A same-day correction replaces that day; the following day adds one row.
  ohio := ohio || '{"wins":3,"losses":0}';
  perform cbbd.apply_snapshot(jsonb_build_array(ohio), 2042, first_day + interval '1 hour');
  select data into strict snapshot from cbbd.snapshots
    where team_id = 'cbbd-test-oh' and season = 2042 and snapshot_date = '2042-03-01';
  if snapshot#>'{record,wins}' is distinct from '3'::jsonb then raise exception 'Same-day correction was lost'; end if;
  ohio := ohio || '{"games":4,"wins":3,"losses":1,"teamStats":{}}';
  perform cbbd.apply_snapshot(jsonb_build_array(ohio), 2042, first_day + interval '1 day');
  if (select count(*) from cbbd.snapshots where team_id = 'cbbd-test-oh' and season = 2042) <> 2 then
    raise exception 'Snapshot retry/date boundaries did not retain exactly two days';
  end if;
  select cbbd_stats into strict snapshot from public.teams where id = 'cbbd-test-oh';
  if snapshot#>'{metrics,threeFgPct}' is distinct from 'null'::jsonb then
    raise exception 'Missing current statistics inherited an older value';
  end if;
  perform cbbd.apply_snapshot(jsonb_build_array(ohio || '{"wins":0,"losses":4}'), 2042, first_day);

  foreach malformed in array array[
    jsonb_build_array(ohio, ohio), jsonb_build_array(ohio, florida || '{"season":2041}'),
    jsonb_build_array(ohio, florida || '{"games":4}'),
    jsonb_build_array(ohio, florida || '{"opponentStats":{"freeThrows":{"made":5,"attempted":4}}}')
  ] loop
    begin
      perform cbbd.apply_snapshot(malformed, 2042, first_day + interval '2 days');
      raise exception 'Malformed provider batch was accepted';
    exception when invalid_parameter_value then null;
    end;
  end loop;
  if (select cbbd_stats from public.teams where id = 'cbbd-test-oh') is distinct from snapshot
     or exists (select 1 from cbbd.snapshots where team_id in ('cbbd-test-fl','cbbd-test-oh')
                and season = 2042 and snapshot_date = '2042-03-03') then
    raise exception 'An older or invalid batch changed current data or history';
  end if;
  select jsonb_object_agg(t.id, to_jsonb(t) - 'cbbd_stats' - 'updated_at') into new_teams
    from public.teams t where t.id in ('cbbd-test-fl','cbbd-test-oh');
  if new_teams is distinct from old_teams or
    (select to_jsonb(n) from public.notes n where n.team_id = 'cbbd-test-oh') is distinct from old_note then
    raise exception 'Refresh modified identity, non-provider team fields, or a note';
  end if;
end
$$;

do $$
declare
  game jsonb := '{
    "teamStats": {
      "fieldGoals":{"made":22,"attempted":60}, "twoPointFieldGoals":{"made":13,"attempted":25},
      "threePointFieldGoals":{"made":9,"attempted":35}, "freeThrows":{"made":13,"attempted":15},
      "rebounds":{"offensive":7,"defensive":22}, "assists":15,
      "turnovers":{"total":9,"teamTotal":1}, "possessions":72,
      "fourFactors":{"offensiveReboundPct":99,"turnoverRatio":0.99}
    },
    "opponentStats": {
      "fieldGoals":{"made":20,"attempted":57}, "twoPointFieldGoals":{"made":14,"attempted":38},
      "threePointFieldGoals":{"made":6,"attempted":19}, "freeThrows":{"made":15,"attempted":23},
      "rebounds":{"offensive":11,"defensive":21}, "assists":7,
      "turnovers":{"total":17,"teamTotal":2}, "possessions":68
    }
  }';
  expected jsonb := '{
    "twoFgPct":52, "threeFgPct":25.7, "ftPct":86.7, "eFgPct":44.2,
    "ftRate":25, "threePRate":58.3, "aRate":68.2, "toPct":12.5,
    "twoFgPctD":36.8, "threeFgPctD":31.6, "eFgPctD":40.4, "ftRateD":40.4,
    "threePRateD":33.3, "aRateD":35, "toPctD":25, "orPct":25, "drPct":33.3
  }';
  blank jsonb;
  actual jsonb;
  bad jsonb;
begin
  actual := cbbd.radar_metrics(game);
  if actual is distinct from expected then raise exception 'Unexpected radar metrics: %', actual; end if;

  select jsonb_object_agg(key, 'null'::jsonb) into blank from jsonb_object_keys(expected) k(key);
  actual := cbbd.radar_metrics('{"teamStats":{"fieldGoals":{"made":0,"attempted":0},
                                 "freeThrows":{"made":null,"attempted":0}},"opponentStats":null}');
  if actual is distinct from blank then raise exception 'Missing statistics must clear owned metrics: %', actual; end if;

  actual := cbbd.radar_metrics('{"teamStats":{"twoPointFieldGoals":{"made":0,"attempted":8},
            "threePointFieldGoals":{"made":2,"attempted":2},"fieldGoals":{"made":2,"attempted":10},
            "freeThrows":{"made":11,"attempted":14}}}');
  if actual->'twoFgPct' <> '0'::jsonb or actual->'ftRate' <> '140'::jsonb then
    raise exception 'Actual zero percent and free-throw rates above 100 must be preserved';
  end if;

  foreach bad in array array[
    '{"teamStats":{"fieldGoals":{"attempted":"8"}}}'::jsonb,
    '{"teamStats":{"rebounds":[]}}'::jsonb,
    '{"opponentStats":{"assists":-1}}'::jsonb,
    '{"teamStats":{"fieldGoals":{"made":3,"attempted":2}}}'::jsonb
  ] loop
    begin
      perform cbbd.radar_metrics(bad);
      raise exception 'Invalid box-score fixture unexpectedly accepted: %', bad;
    exception when invalid_parameter_value then null;
    end;
  end loop;
end
$$;

rollback;
