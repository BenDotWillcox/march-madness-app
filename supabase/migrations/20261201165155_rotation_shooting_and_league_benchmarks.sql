-- Retain the existing quota checks, data guards, timeout and function grants.
-- The new player scope becomes due once on upgrade and once each day thereafter.
select extensions.urlencode('scouting'::varchar);
do $migration$
declare
  definition text;
  revised text;
  player_columns text := '''points'',''assists'',''rebounds'',''threePointFieldGoals''';
  due_clause text := 'c.kind=job.kind and';
  league_scope text := 'scope_name := coalesce(scope_name,''league'');';
begin
  select pg_get_functiondef('cbbd.apply_scouting(text,jsonb,integer,timestamptz,text)'::regprocedure)
    into definition;
  revised := replace(definition, player_columns, player_columns || ',''freeThrows''');
  if revised = definition then raise exception 'Player projection has changed'; end if;
  execute revised;

  select pg_get_functiondef('cbbd.refresh_scouting(text,boolean)'::regprocedure) into definition;
  if strpos(definition, due_clause) = 0 or strpos(definition, league_scope) = 0 then
    raise exception 'Scouting scheduler has changed';
  end if;
  revised := replace(definition, due_clause,
    'c.kind=job.kind and (job.kind <> ''players'' or c.scope = ''league-shooting'') and');
  revised := replace(revised, league_scope,
    'scope_name := coalesce(scope_name, case when kind_name = ''players'' then ''league-shooting'' else ''league'' end);');
  execute revised;
end
$migration$;

-- Team-season feeds cover the division even while individual lineup requests are queued.
create function public.scouting_league_benchmarks(p_season integer) returns jsonb
language sql stable security invoker set search_path = pg_catalog as $$
  with eligible as (
    select t.id, s.scoring, s.players, s.roster
    from public.teams t
    left join public.team_scouting s on s.team_id = t.id and s.season = p_season
    where (t.first_d1_season is null or t.first_d1_season <= p_season)
      and (t.last_d1_season is null or t.last_d1_season >= p_season)
  ), team_numbers as (
    select (scoring->>'pace')::numeric as pace, (scoring->>'games')::integer as games,
      (scoring#>>'{teamStats,threePointFieldGoals,made}')::integer as makes,
      (scoring#>>'{teamStats,threePointFieldGoals,attempted}')::integer as attempts
    from eligible
  ), height_totals as (
    select count(distinct e.id) filter (where b.height > 0) as height_teams,
      sum(b.height * p.minutes) filter (where b.height > 0) as weighted_inches,
      sum(p.minutes) filter (where b.height > 0) as matched_minutes,
      sum(p.minutes) as all_minutes
    from eligible e
    cross join lateral jsonb_to_recordset(e.players) as p("athleteId" integer, minutes numeric)
    left join lateral jsonb_to_recordset(e.roster) as b(id integer, height numeric) on b.id = p."athleteId"
    where p.minutes > 0
  ), team_totals as (
    select count(*) as teams,
      count(*) filter (where pace > 0 and games > 0) as pace_teams,
      sum(pace * games) filter (where pace > 0 and games > 0) /
        nullif(sum(games) filter (where pace > 0 and games > 0), 0) as pace,
      count(*) filter (where attempts > 0 and makes between 0 and attempts) as shooting_teams,
      100.0 * sum(makes) filter (where attempts > 0 and makes between 0 and attempts) /
        nullif(sum(attempts) filter (where attempts > 0 and makes between 0 and attempts), 0) as three_pct
    from team_numbers
  )
  select jsonb_build_object(
    'teams', teams,
    'pace', jsonb_build_object('value', pace, 'teams', pace_teams),
    'avgHeightInches', jsonb_build_object('value', weighted_inches / nullif(matched_minutes, 0), 'teams', height_teams),
    'threePct', jsonb_build_object('value', three_pct, 'teams', shooting_teams),
    'heightMinutesPct', 100.0 * matched_minutes / nullif(all_minutes, 0)
  ) from team_totals cross join height_totals
$$;
revoke all on function public.scouting_league_benchmarks(integer) from public, anon, authenticated;
grant execute on function public.scouting_league_benchmarks(integer) to service_role;
