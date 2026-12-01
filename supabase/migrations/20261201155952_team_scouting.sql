-- The team directory needs only the small adjusted-ratings object. Load larger
-- season-specific datasets separately when a visitor opens a team sheet.
alter table public.teams add column cbbd_ratings jsonb;
alter table cbbd.team_ids add column provider_name text;

create table public.team_scouting (
  team_id text not null references public.teams(id) on delete cascade,
  season integer not null,
  roster jsonb, roster_fetched_at timestamptz,
  previous_roster_ids jsonb, previous_roster_fetched_at timestamptz,
  players jsonb, players_fetched_at timestamptz,
  recent_games jsonb, recent_games_fetched_at timestamptz,
  lineups jsonb, lineups_fetched_at timestamptz,
  scoring jsonb, scoring_fetched_at timestamptz,
  primary key (team_id, season)
);
alter table public.team_scouting enable row level security;
revoke all on public.team_scouting from public, anon, authenticated, service_role;
grant select on public.team_scouting to service_role;

create table cbbd.scouting_games (
  team_id text not null references public.teams(id) on delete cascade,
  season integer not null,
  game_id integer not null,
  tipped_at timestamptz not null,
  opponent text,
  players jsonb,
  primary key (team_id, season, game_id)
);
create index scouting_games_recent on cbbd.scouting_games(team_id, season, tipped_at desc, game_id desc);
create index scouting_games_date on cbbd.scouting_games(season, tipped_at);

-- At most one attempt per dataset/scope/UTC day, even after a bad response.
-- No response bodies, bearer headers or secret-bearing error messages are logged.
create table cbbd.scouting_calls (
  season integer not null, kind text not null, scope text not null, day date not null,
  outcome text not null default 'started', remaining integer,
  requested_at timestamptz not null default clock_timestamp(),
  primary key (season, kind, scope, day)
);
create index scouting_calls_date on cbbd.scouting_calls(day);

create table public.team_lineup_requests (
  team_id text not null references public.teams(id) on delete cascade,
  season integer not null,
  requested_at timestamptz not null default clock_timestamp(),
  primary key(team_id, season)
);
alter table public.team_lineup_requests enable row level security;
revoke all on public.team_lineup_requests from public, anon, authenticated, service_role;
grant select, insert on public.team_lineup_requests to service_role;

create function public.request_team_lineups(p_team_id text, p_season integer) returns text
language plpgsql security invoker set search_path = pg_catalog as $$
begin
  if p_season is distinct from extract(year from (now() at time zone 'UTC') + interval '6 months')
    or not exists(select 1 from public.teams t where t.id = p_team_id
      and (t.first_d1_season is null or t.first_d1_season <= p_season)
      and (t.last_d1_season is null or t.last_d1_season >= p_season)) then return 'inactive'; end if;
  if exists(select 1 from public.team_scouting s where s.team_id=p_team_id and s.season=p_season
            and s.lineups_fetched_at > now()-interval '7 days') then return 'fresh'; end if;
  insert into public.team_lineup_requests(team_id,season) values (p_team_id,p_season)
  on conflict do nothing;
  return 'queued';
end $$;
revoke all on function public.request_team_lineups(text, integer) from public, anon, authenticated, service_role;
grant execute on function public.request_team_lineups(text, integer) to service_role;

-- Explicit projections keep player birthdays, hometowns and unrelated provider
-- fields out of the public cache. JSON null preserves an unreported statistic.
create function cbbd.fields(doc jsonb, variadic keys text[]) returns jsonb
language sql immutable strict parallel safe set search_path = pg_catalog as $$
  select jsonb_object_agg(k, doc->k) from unnest(keys) k
$$;

-- Retain the tested radar calculations and atomic ID/record validation in the
-- original refresh. The same response now also populates scoring; no second call.
alter function cbbd.radar_metrics(jsonb) rename to radar_metrics_v1;
create function cbbd.radar_metrics(row_data jsonb) returns jsonb
language sql immutable parallel safe set search_path = pg_catalog as $$
  select cbbd.radar_metrics_v1(row_data) || case when jsonb_typeof(row_data->'pace')='number'
    then cbbd.fields(row_data,'pace') else '{}'::jsonb end
$$;

alter function cbbd.apply_snapshot(jsonb, integer, timestamptz) rename to apply_snapshot_v1;
create function cbbd.apply_snapshot(payload jsonb, season_year integer, fetched_at timestamptz)
returns table (matched integer, unmapped jsonb)
language plpgsql security invoker set search_path = pg_catalog as $$
declare
  score_fields text[] := array['points','twoPointFieldGoals','threePointFieldGoals','freeThrows','possessions'];
begin
  return query select * from cbbd.apply_snapshot_v1(payload, season_year, fetched_at);

  update cbbd.team_ids m set provider_name = p->>'team'
  from jsonb_array_elements(payload) p
  where m.provider_id = (p->>'teamId')::integer and nullif(trim(p->>'team'),'') is not null
    and m.provider_name is distinct from p->>'team';

  insert into public.team_scouting as s (team_id, season, scoring, scoring_fetched_at)
  select m.team_id, season_year, cbbd.fields(p,'games','pace') || jsonb_build_object(
    'teamStats', cbbd.fields(p->'teamStats', variadic score_fields),
    'opponentStats', cbbd.fields(p->'opponentStats', variadic score_fields)
  ), fetched_at
  from jsonb_array_elements(payload) p
  join cbbd.team_ids m on m.provider_id=(p->>'teamId')::integer
  join public.teams t on t.id=m.team_id
  where (p->>'games')::integer > 0
  on conflict (team_id, season) do update
    set scoring = excluded.scoring, scoring_fetched_at=excluded.scoring_fetched_at
    where s.scoring_fetched_at is null or s.scoring_fetched_at <= excluded.scoring_fetched_at;
end $$;

-- Merge upstream responses by numeric team and athlete IDs. The game list is
-- authoritative for completion; missing boxes stay null even for a known final.
create function cbbd.apply_scouting(kind text, payload jsonb, season_year integer,
                                    fetched_at timestamptz, target_team text default null)
returns void language plpgsql security invoker set search_path = pg_catalog as $$
declare
  source_season integer := season_year - case when kind='previous_roster' then 1 else 0 end;
  affected text[];
begin
  if jsonb_typeof(payload) is distinct from 'array' then raise exception 'Expected a scouting array'; end if;
  if kind <> 'lineups' and exists(select from jsonb_array_elements(payload) p
       where p->'season' is distinct from to_jsonb(source_season)) then
    raise exception 'Unexpected scouting season';
  end if;

  if kind='ratings' then
    update public.teams t set cbbd_ratings=jsonb_build_object(
      'season', season_year, 'fetchedAt', fetched_at, 'rank', p#>'{rankings,net}',
      'offenseRank', p#>'{rankings,offense}', 'defenseRank', p#>'{rankings,defense}',
      'net', p->'netRating', 'offense', p->'offensiveRating','defense', p->'defensiveRating')
    from jsonb_array_elements(payload) p join cbbd.team_ids m on m.provider_id=(p->>'teamId')::integer
    where t.id=m.team_id and jsonb_typeof(p->'rankings')='object'
      and (t.cbbd_ratings is null or (t.cbbd_ratings->>'fetchedAt')::timestamptz <= fetched_at);

  elsif kind in ('roster','previous_roster') then
    if kind='roster' then
      update cbbd.team_ids m set provider_name=p->>'team' from jsonb_array_elements(payload) p
      where m.provider_id=(p->>'teamId')::integer and nullif(trim(p->>'team'),'') is not null
        and m.provider_name is distinct from p->>'team';
    end if;
    insert into public.team_scouting as s(team_id,season,roster,roster_fetched_at,
                                         previous_roster_ids,previous_roster_fetched_at)
    select m.team_id, season_year,
      case when kind='roster' then list.bio end, case when kind='roster' then fetched_at end,
      case when kind='previous_roster' then list.ids end, case when kind='previous_roster' then fetched_at end
    from jsonb_array_elements(payload) p
    join cbbd.team_ids m on m.provider_id=(p->>'teamId')::integer
    join public.teams t on t.id=m.team_id
    cross join lateral (
      select jsonb_agg(cbbd.fields(a,'id','name','jersey','position','height') order by a->'id') bio,
        jsonb_agg(a->'id' order by a->'id') ids
      from jsonb_array_elements(p->'players') a where jsonb_typeof(a->'id')='number'
    ) list
    where list.ids is not null
    on conflict (team_id,season) do update set
      roster=coalesce(excluded.roster,s.roster), roster_fetched_at=coalesce(excluded.roster_fetched_at,s.roster_fetched_at),
      previous_roster_ids=coalesce(excluded.previous_roster_ids,s.previous_roster_ids),
      previous_roster_fetched_at=coalesce(excluded.previous_roster_fetched_at,s.previous_roster_fetched_at)
    where coalesce(case when kind='roster' then s.roster_fetched_at else s.previous_roster_fetched_at end,
                   '-infinity'::timestamptz) <= fetched_at;

  elsif kind='players' then
    insert into public.team_scouting as s(team_id,season,players,players_fetched_at)
    select m.team_id,season_year,jsonb_agg(cbbd.fields(p,'athleteId','name','position','games','starts','minutes',
      'points','assists','rebounds','threePointFieldGoals') order by p->'athleteId'),fetched_at
    from jsonb_array_elements(payload) p
    join cbbd.team_ids m on m.provider_id=(p->>'teamId')::integer
    join public.teams t on t.id=m.team_id
    where jsonb_typeof(p->'athleteId')='number' group by m.team_id
    on conflict (team_id,season) do update set players=excluded.players, players_fetched_at=excluded.players_fetched_at
    where s.players_fetched_at is null or s.players_fetched_at <= fetched_at;

  elsif kind='lineups' then
    if not exists(select from cbbd.team_ids where team_id=target_team) or
      exists(select from jsonb_array_elements(payload) p where not exists(
        select from cbbd.team_ids m where m.team_id=target_team and to_jsonb(m.provider_id)=p->'teamId')) then
      raise exception 'Wrong team in lineup response';
    end if;
    insert into public.team_scouting as s(team_id,season,lineups,lineups_fetched_at)
    select target_team, season_year, coalesce(jsonb_agg(
      cbbd.fields(p,'idHash','athletes','totalSeconds','pace','offenseRating','defenseRating','netRating')
      || jsonb_build_object('teamStats',cbbd.fields(p->'teamStats','points','possessions','threePointers'),
                            'opponentStats',cbbd.fields(p->'opponentStats','points','possessions'))
      order by p->'totalSeconds' desc, p->'idHash'), '[]'), fetched_at
    from jsonb_array_elements(payload) p
    where jsonb_array_length(p->'athletes')=5 and
      (select count(distinct a->'id') from jsonb_array_elements(p->'athletes') a
        where jsonb_typeof(a->'id')='number')=5
    on conflict (team_id,season) do update set lineups=excluded.lineups,lineups_fetched_at=excluded.lineups_fetched_at
    where s.lineups_fetched_at is null or s.lineups_fetched_at <= fetched_at;
    delete from public.team_lineup_requests q where q.team_id=target_team and q.season=season_year;

  elsif kind in ('finals','boxes') then
    if kind='finals' then
      with changed as (
        insert into cbbd.scouting_games as g(team_id,season,game_id,tipped_at,opponent)
        select m.team_id,season_year,(p->>'id')::int,(p->>'startDate')::timestamptz,side.opponent
        from jsonb_array_elements(payload) p
        cross join lateral (values ((p->>'homeTeamId')::int,p->>'awayTeam'),
                                   ((p->>'awayTeamId')::int,p->>'homeTeam')) side(provider_id,opponent)
        join cbbd.team_ids m on m.provider_id=side.provider_id join public.teams t on t.id=m.team_id
        where p->>'status'='final'
        on conflict (team_id,season,game_id) do update set tipped_at=excluded.tipped_at,opponent=excluded.opponent
        returning team_id
      ) select array_agg(distinct team_id) into affected from changed;
    else
      with changed as (
        update cbbd.scouting_games g set players=box.players
        from jsonb_array_elements(payload) p join cbbd.team_ids m on m.provider_id=(p->>'teamId')::integer
        cross join lateral (select jsonb_agg(cbbd.fields(a,'athleteId','minutes','starter')
          order by a->'athleteId') players from jsonb_array_elements(p->'players') a
          where jsonb_typeof(a->'athleteId')='number') box
        where box.players is not null and g.team_id=m.team_id and g.season=season_year and g.game_id=(p->>'gameId')::int
        returning g.team_id
      ) select array_agg(distinct team_id) into affected from changed;
    end if;
    insert into public.team_scouting as s(team_id,season,recent_games,recent_games_fetched_at)
    select team_id,season_year,latest.games,fetched_at from unnest(affected) teams(team_id)
    cross join lateral (
      select jsonb_agg(jsonb_build_object('gameId',g.game_id,'startDate',g.tipped_at,'opponent',g.opponent,
        'players',g.players) order by g.tipped_at desc,g.game_id desc) games
      from (select * from cbbd.scouting_games x where x.team_id=teams.team_id and x.season=season_year
            order by tipped_at desc,game_id desc limit 5) g
    ) latest
    on conflict (team_id,season) do update set recent_games=excluded.recent_games,
      recent_games_fetched_at=excluded.recent_games_fetched_at;
  else
    raise exception 'Unknown scouting dataset';
  end if;
end $$;

-- One upstream request per transaction keeps retries independent. The cron
-- worker prioritizes queued sheets, then league-wide feeds, recent finals and
-- boxes, then the least recently checked lineups. No request depends on page
-- views being kept open. A targeted, owner-only call can warm a specific team.
create function cbbd.refresh_scouting(preferred_team text default null, run_background boolean default false)
returns text language plpgsql security invoker set search_path = pg_catalog as $$
declare
  started timestamptz := clock_timestamp();
  utc_now timestamp := started at time zone 'UTC';
  today date := utc_now::date;
  month_start date := date_trunc('month',utc_now)::date;
  season_year integer := extract(year from utc_now + interval '6 months');
  background boolean := run_background or utc_now::time >= time '10:30';
  kind_name text;
  scope_name text;
  lookup_team text;
  provider_team text;
  path text;
  day_to_load date;
  n_lineups integer;
  month_calls integer;
  lineup_budget boolean;
  days_left integer := (month_start + interval '1 month')::date - today;
  provider_remaining integer;
  api_key text;
  response extensions.http_response;
  payload jsonb;
  result text;
begin
  if not pg_try_advisory_xact_lock(732819,2) then return 'already running'; end if;
  if preferred_team is not null then
    result := public.request_team_lineups(preferred_team,season_year);
    if result <> 'queued' then return result; end if;
  end if;
  select count(*), count(*) filter (where day=today and kind='lineups') into month_calls,n_lineups
  from cbbd.scouting_calls where day>=month_start;
  if month_calls >= 800 then return 'monthly budget reached'; end if;
  select c.remaining into provider_remaining from cbbd.scouting_calls c
  where c.day>=month_start and c.remaining is not null order by c.requested_at desc limit 1;
  if provider_remaining is not null and provider_remaining <=
    days_left + 4 then return 'quota reserved for team stats'; end if;
  -- Two league feeds plus up to two days of finals and boxes each night.
  -- Weekly roster reads and the existing team job also keep their allowance.
  lineup_budget := 800-month_calls > 6*days_left + ceil(days_left/7.0) + 2
    and (provider_remaining is null or provider_remaining > 7*days_left + ceil(days_left/7.0) + 6);
  if exists(select from cbbd.scouting_calls where day=today and outcome in ('HTTP 401','HTTP 429')) then
    return 'provider paused'; end if;

  if lineup_budget and n_lineups < 21 then
    select m.team_id,m.provider_name into lookup_team,provider_team
    from public.team_lineup_requests q join cbbd.team_ids m on m.team_id=q.team_id
    where q.season=season_year and m.provider_name is not null
      and (preferred_team is null or q.team_id=preferred_team)
      and not exists(select from cbbd.scouting_calls c where c.season=season_year and c.kind='lineups'
                     and c.scope=q.team_id and c.day=today)
    order by q.requested_at,q.team_id limit 1;
  end if;
  if lookup_team is null and preferred_team is not null then return 'deferred'; end if;

  if lookup_team is null and background then
    select job.kind into kind_name from (values
      ('ratings',1,1),('players',1,2),('roster',7,3),('previous_roster',30,4)
    ) job(kind,days,priority)
    where not exists(select from cbbd.scouting_calls c where c.season=season_year and c.kind=job.kind and
      (c.day=today or (c.outcome='ok' and c.day > today-job.days)))
    order by job.priority limit 1;

    if kind_name is null then
      -- Daily slices stay below the provider's 1,000-row player-box cap even
      -- on busy slates. Recheck the two latest dates for late boxes and finals.
      -- At installation walk back four weeks; afterwards the stored history
      -- lets an eliminated/inactive team's final five remain available.
      select j.kind, d.game_day into kind_name,day_to_load
      from generate_series(0,27) age(n)
      cross join lateral (select least(today,make_date(season_year,4,30))-age.n as game_day) d
      cross join (values ('finals',1),('boxes',2)) j(kind,priority)
      where d.game_day >= make_date(season_year-1,10,1) and
        not exists(select from cbbd.scouting_calls c where c.kind=j.kind and c.season=season_year
          and c.scope=d.game_day::text and (c.day=today or (c.outcome='ok' and c.day>d.game_day)))
        and (j.kind='finals' or (exists(select from cbbd.scouting_calls c where c.kind='finals'
          and c.season=season_year and c.scope=d.game_day::text and c.outcome='ok'
          and (c.day=today or c.day>d.game_day))
          and exists(select from cbbd.scouting_games g where g.season=season_year
            and g.tipped_at >= (d.game_day::timestamp at time zone 'UTC')
            and g.tipped_at < ((d.game_day+1)::timestamp at time zone 'UTC'))))
      order by d.game_day desc,j.priority limit 1;
    end if;
    if kind_name is null and lineup_budget and n_lineups < 16 then
      select m.team_id,m.provider_name into lookup_team,provider_team
      from cbbd.team_ids m join public.teams t on t.id=m.team_id
      join public.team_scouting s on s.team_id=t.id and s.season=season_year
      where m.provider_name is not null and s.players is not null
        and (t.first_d1_season is null or t.first_d1_season<=season_year)
        and (t.last_d1_season is null or t.last_d1_season>=season_year)
        and (s.lineups_fetched_at is null or s.lineups_fetched_at<started-interval '7 days')
        and not exists(select from cbbd.scouting_calls c where c.season=season_year and c.kind='lineups'
                       and c.scope=t.id and c.day=today)
      order by s.lineups_fetched_at nulls first,t.id limit 1;
    end if;
  end if;

  if lookup_team is not null then
    kind_name := 'lineups';
    scope_name := lookup_team;
    path := '/lineups/team?season=' || season_year || '&team=' || extensions.urlencode(provider_team::varchar);
  elsif kind_name in ('roster','previous_roster') then
    path := '/teams/roster?season=' || (season_year - case when kind_name='roster' then 0 else 1 end);
  elsif kind_name='ratings' then
    path := '/ratings/adjusted?season=' || season_year;
  elsif kind_name='players' then
    path := '/stats/player/season?season=' || season_year;
  elsif day_to_load is not null then
    scope_name := day_to_load::text;
    path := (case when kind_name='finals' then '/games?status=final&' else '/games/players?' end)
      || 'season=' || season_year || '&startDateRange=' || day_to_load || 'T00:00:00Z&endDateRange='
      || day_to_load || 'T23:59:59.999Z';
  else
    return 'up to date';
  end if;
  select nullif(btrim(decrypted_secret),'') into api_key from vault.decrypted_secrets where name='CBBD_API_KEY';
  if api_key is null then return 'waiting for key'; end if;

  scope_name := coalesce(scope_name,'league');
  insert into cbbd.scouting_calls(season,kind,scope,day) values(season_year,kind_name,scope_name,today);
  provider_remaining := null;
  begin
    perform set_config('http.curlopt_timeout_ms','45000',true);
    select * into response from extensions.http((
      'GET','https://api.collegebasketballdata.com' || path,
      array[extensions.http_header('Authorization','Bearer ' || api_key)],null,null
    )::extensions.http_request);
    select h.value::integer into provider_remaining from unnest(response.headers) h
    where lower(h.field)='x-calllimit-remaining' and h.value ~ '^[0-9]{1,8}$' limit 1;
    if response.status=200 then
      payload := response.content::jsonb;
      if (kind_name='boxes' and jsonb_array_length(payload)>=1000)
         or (kind_name='finals' and jsonb_array_length(payload)>=3000) then
        result := 'response at row limit';
      elsif kind_name in ('roster','previous_roster','ratings','players') and jsonb_array_length(payload)=0 then
        result := 'empty league response';
      else
        perform cbbd.apply_scouting(kind_name,payload,season_year,started,lookup_team);
        result := 'ok';
      end if;
    else
      result := 'HTTP ' || response.status;
    end if;
  exception when others then result := 'error ' || sqlstate;
  end;
  update cbbd.scouting_calls set outcome=result,remaining=provider_remaining
  where season=season_year and kind=kind_name and scope=scope_name and day=today;
  return kind_name || ' ' || scope_name || ': ' || result;
end $$;

revoke all on all tables in schema cbbd from public, anon, authenticated, service_role;
revoke all on all functions in schema cbbd from public, anon, authenticated, service_role;
select cron.schedule('cbbd-team-scouting','*/2 * * * *','select cbbd.refresh_scouting()');
