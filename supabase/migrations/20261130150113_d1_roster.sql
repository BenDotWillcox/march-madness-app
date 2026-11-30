-- Seasons use the tournament ending year. A NULL boundary is open-ended.
alter table public.teams
  add column first_d1_season integer,
  add column last_d1_season integer,
  add constraint teams_d1_season_order check (first_d1_season <= last_d1_season);

do $$
begin
  if exists (
    select 1 from public.teams
    where (id = 'west-florida' and lower(trim(name)) <> 'west florida')
       or (id <> 'west-florida' and lower(trim(name)) = 'west florida')
       or (id = 'saint-francis' and lower(trim(name)) <> 'saint francis')
  ) then
    raise exception 'Unexpected team identity in the 2026–27 Division I roster change';
  end if;
end
$$;

insert into public.teams as t (
  id, name, conference, home_city_state, team_color,
  record, predictive_metrics, resume_metrics, first_d1_season
) values (
  'west-florida', 'West Florida', 'ASUN', 'Pensacola, FL', '#00205B',
  '{"wins":0,"losses":0}',
  '{"netRanking":null,"kenpomAdjEm":null,"bartTorvikRank":null,"offenseAdj":null,"defenseAdj":null}',
  '{"q1Wins":0,"q1Losses":0}', 2027
)
on conflict (id) do update set first_d1_season = excluded.first_d1_season
where t.first_d1_season is distinct from excluded.first_d1_season;

-- A fresh database may load the historical JSON after running migrations.
-- Seed its archived identity from the 2025–26 sheet in that case.
insert into public.teams as t (
  id, name, conference, record, predictive_metrics, resume_metrics,
  team_color, updated_at, last_d1_season
) values (
  'saint-francis', 'Saint Francis', 'NEC', '{"wins":5,"losses":24}',
  '{"netRanking":354,"kenpomAdjEm":376,"bartTorvikRank":351,"offenseAdj":332,"defenseAdj":358}',
  '{"q1Wins":0,"q1Losses":3}', '#d0f2f5', '2026-03-06T21:18:42.123Z', 2026
)
on conflict (id) do update set last_d1_season = excluded.last_d1_season
where t.last_d1_season is distinct from excluded.last_d1_season;

-- Skip only an already-identical pair. Either kind of identity collision
-- trips the existing unique constraints and rolls back the migration.
insert into cbbd.team_ids (provider_id, team_id)
select 1073, 'west-florida'
where not exists (
  select 1 from cbbd.team_ids where provider_id = 1073 and team_id = 'west-florida'
);
