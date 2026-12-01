-- Load pgsql-http before setting the worker's request timeout.
select extensions.urlencode('scouting'::varchar);

CREATE OR REPLACE FUNCTION cbbd.refresh_scouting(preferred_team text DEFAULT NULL::text, run_background boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
 SET "http.timeout_msec" TO '45000'
AS $function$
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
  -- Charge attempts without a quota header against the most recent reported balance.
  select c.remaining
    - (select count(*) from cbbd.scouting_calls later
       where later.day >= month_start and later.requested_at > c.requested_at)
    - (select count(*) from cbbd.runs r where r.started_at > c.requested_at)
  into provider_remaining from cbbd.scouting_calls c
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
    where not exists(select from cbbd.scouting_calls c where c.season=season_year and c.kind=job.kind and (job.kind <> 'players' or c.scope = 'league-shooting') and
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
  end if;

  -- Spare worker ticks fill missing team-season caches any time of day. Once a
  -- team has been checked (including an empty response), only the regular
  -- stale-cache schedule or an ordinary queued request can refresh it.
  if lookup_team is null and kind_name is null and lineup_budget then
    select m.team_id,m.provider_name into lookup_team,provider_team
    from cbbd.team_ids m join public.teams t on t.id=m.team_id
    join public.team_scouting s on s.team_id=t.id and s.season=season_year
    left join public.team_lineup_requests q on q.team_id=t.id and q.season=season_year
    where m.provider_name is not null and s.players is not null
      and (t.first_d1_season is null or t.first_d1_season<=season_year)
      and (t.last_d1_season is null or t.last_d1_season>=season_year)
      and (
        (s.lineups_fetched_at is null and provider_remaining is not null)
        or (background and n_lineups < 16 and
            (s.lineups_fetched_at is null or s.lineups_fetched_at < started - interval '7 days'))
      )
      and not exists(select from cbbd.scouting_calls c where c.season=season_year
                     and c.kind='lineups' and c.scope=t.id and c.day=today)
    order by s.lineups_fetched_at nulls first,q.requested_at nulls last,t.id limit 1;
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

  scope_name := coalesce(scope_name, case when kind_name = 'players' then 'league-shooting' else 'league' end);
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
end $function$;
