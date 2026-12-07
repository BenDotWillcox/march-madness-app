-- Bart Torvik's unauthenticated season CSV supplies T-Rank and adjusted
-- efficiencies. The scheduled owner fetches it; the app only reads snapshots.
create schema torvik;
revoke all on schema torvik from public, anon, authenticated, service_role;

create table public.torvik_team_snapshots (
  season integer not null,
  as_of date not null,
  fetched_at timestamptz not null default now(),
  source_modified_at timestamptz,
  teams jsonb not null check (jsonb_typeof(teams) = 'object' and teams <> '{}'::jsonb),
  primary key (season, as_of)
);
comment on column public.torvik_team_snapshots.as_of is
  'UTC date of the source Last-Modified header, or retrieval for an undated change.';
alter table public.torvik_team_snapshots enable row level security;
revoke all on public.torvik_team_snapshots from public, anon, authenticated, service_role;
grant select on public.torvik_team_snapshots to service_role;

create table torvik.runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  season integer not null,
  status text not null,
  teams integer,
  detail text
);

-- Only labels which differ after ignoring punctuation, case and spaces.
create table torvik.aliases (
  source_name text primary key,
  team_id text not null references public.teams(id)
);
insert into torvik.aliases (source_name, team_id) values
  ('St. John''s', 'st-johns-ny'),
  ('Connecticut', 'uconn'),
  ('Mississippi', 'ole-miss'),
  ('N.C. State', 'nc-st'),
  ('Saint Mary''s', 'saint-marys-ca'),
  ('South Florida', 'south-fla'),
  ('Charleston', 'college-of-charleston'),
  ('St. Thomas', 'st-thomas-mn'),
  ('Texas A&M Corpus Chris', 'texas-am-corpus-christi'),
  ('FIU', 'florida-international'),
  ('UT Rio Grande Valley', 'texas-rio-grande-valley'),
  ('Southern Miss', 'southern-mississippi'),
  ('Little Rock', 'arkansas-little-rock'),
  ('Cal Baptist', 'california-baptist'),
  ('Nebraska Omaha', 'omaha'),
  ('Grambling St.', 'grambling'),
  ('Prairie View A&M', 'prairie-view'),
  ('USC Upstate', 'usc-upst'),
  ('Loyola MD', 'loyola-maryland');

create function torvik.name_key(value text) returns text
language sql immutable strict parallel safe set search_path = pg_catalog as $$
  select regexp_replace(lower(value), '[^a-z0-9]', '', 'g')
$$;

-- The export is one record per line. Ensure the tokens reconstruct the entire
-- line so a malformed quote cannot silently shift which field represents OE.
create function torvik.csv_fields(line text) returns text[]
language sql immutable strict parallel safe set search_path = pg_catalog as $$
  select case when string_agg(token || ',', '' order by idx) = line || ',' then
    array_agg(case when left(token, 1) = '"' then replace(substr(token, 2, length(token)-2), '""', '"')
                   else token end order by idx) end
  from (select parts[1] as token, idx
    from regexp_matches(line || ',', '("(?:[^"]|"")*"|[^",]*),', 'g') with ordinality as r(parts,idx)
  ) as tokens
$$;

create function torvik.parse_csv(body text, season_year integer) returns jsonb
language plpgsql stable strict set search_path = pg_catalog as $$
declare
  lookup jsonb;
  roster_size integer;
  ambiguous text;
  lines text[] := string_to_array(body, E'\n');
  header text[];
  fields text[];
  item text;
  team_id text;
  ranking integer;
  oe numeric;
  de numeric;
  oe_rank integer;
  de_rank integer;
  seen_ranks integer[] := '{}';
  teams jsonb := '{}';
begin
  with roster as (
    select id, name from public.teams
    where (first_d1_season is null or first_d1_season <= season_year)
      and (last_d1_season is null or last_d1_season >= season_year)
  ), labels as (
    select torvik.name_key(name) as key, id from roster
    union
    select torvik.name_key(a.source_name), a.team_id from torvik.aliases a join roster r on r.id=a.team_id
  ), names as (
    select key, min(id) as id, count(*) as matches from labels group by key
  )
  select jsonb_object_agg(key,id), (select count(*) from roster), min(key) filter (where matches <> 1)
  into lookup, roster_size, ambiguous from names;
  if roster_size=0 or ambiguous is not null then raise exception 'Empty or ambiguous Torvik roster: %', ambiguous; end if;

  -- The source also has a second "rank" column after Barthag. The leading
  -- "rank" is the published T-Rank. Reject a changed layout for review.
  header := torvik.csv_fields(btrim(lines[1], E'\r')::text);
  if header[1:8] is distinct from array['rank','team','conf','record','adjoe','oe Rank','adjde','de Rank'] then
    raise exception 'Unrecognized Torvik CSV header';
  end if;

  foreach item in array lines[2:] loop
    item := btrim(item, E' \t\r');
    if item='' then continue; end if;
    fields := torvik.csv_fields(item);
    if cardinality(fields) is distinct from cardinality(header) then raise exception 'Malformed Torvik CSV row'; end if;
    team_id := lookup->>torvik.name_key(fields[2]);
    if team_id is null then raise exception 'Unknown Torvik team: %', fields[2]; end if;
    if teams ? team_id then raise exception 'Duplicate Torvik team: %', team_id; end if;
    if fields[1] !~ '^[0-9]+$' or fields[6] !~ '^[0-9]+$' or fields[8] !~ '^[0-9]+$'
      or fields[5] !~ '^[0-9]+(\.[0-9]+)?$' or fields[7] !~ '^[0-9]+(\.[0-9]+)?$' then
      raise exception 'Invalid Torvik numeric fields for %', team_id;
    end if;
    ranking := fields[1]::integer; oe := fields[5]::numeric; oe_rank := fields[6]::integer;
    de := fields[7]::numeric; de_rank := fields[8]::integer;
    if ranking not between 1 and roster_size or ranking = any(seen_ranks)
      or oe_rank not between 1 and roster_size or de_rank not between 1 and roster_size or oe<=0 or de<=0 then
      raise exception 'Invalid Torvik efficiency or rank for %', team_id;
    end if;
    seen_ranks := array_append(seen_ranks, ranking);
    teams := teams || jsonb_build_object(team_id, jsonb_build_object(
      'rank', ranking, 'adjoe', oe, 'adjde', de, 'offenseRank', oe_rank, 'defenseRank', de_rank));
  end loop;
  if cardinality(seen_ranks) <> roster_size then
    raise exception 'Incomplete Torvik CSV: % of % active teams', cardinality(seen_ranks), roster_size;
  end if;
  return teams;
end $$;

-- Load pgsql-http before declaring its transaction-local timeout.
select extensions.urlencode('torvik'::varchar);

create function torvik.refresh() returns text
language plpgsql security invoker set search_path = pg_catalog
set http.timeout_msec = '20000' as $$
declare
  today date := (now() at time zone 'UTC')::date;
  season_year integer := extract(year from today + interval '6 months')::integer;
  res extensions.http_response;
  modified timestamptz;
  report_day date;
  payload jsonb;
  last_report public.torvik_team_snapshots%rowtype;
  run_id bigint;
  outcome text;
begin
  if not pg_try_advisory_xact_lock(732819, 7) then return 'already running'; end if;
  insert into torvik.runs(season,status) values (season_year,'running') returning id into run_id;
  begin
    select * into res from extensions.http_get(format('https://barttorvik.com/%s_team_results.csv',season_year));
    if res.status is distinct from 200 then raise exception 'Torvik HTTP %',res.status; end if;
    if res.content is null or res.content='' then raise exception 'Empty Torvik download'; end if;
    payload := torvik.parse_csv(res.content, season_year);
    select h.value::timestamptz into modified from unnest(res.headers) h
      where lower(h.field)='last-modified' limit 1;
    report_day := coalesce((modified at time zone 'UTC')::date, today);
    if report_day > today then raise exception 'Torvik source date is in the future: %', report_day; end if;
    select * into last_report from public.torvik_team_snapshots
      where season=season_year order by as_of desc limit 1;
    if last_report.as_of > report_day or last_report.source_modified_at > modified then
      raise exception 'Source is older than the saved Torvik report';
    end if;
    if last_report.teams=payload and (modified is null or last_report.source_modified_at=modified) then
      outcome := 'unchanged';
    else
      insert into public.torvik_team_snapshots(season,as_of,source_modified_at,teams)
        values (season_year,report_day,modified,payload)
        on conflict (season,as_of) do update set teams=excluded.teams,
          source_modified_at=excluded.source_modified_at, fetched_at=excluded.fetched_at;
      outcome := 'success';
    end if;
    update torvik.runs set status=outcome, teams=(select count(*) from jsonb_object_keys(payload))
      where id=run_id;
    return outcome;
  exception when others then
    update torvik.runs set status='failed', detail=left(sqlerrm,400) where id=run_id;
    return 'failed: '||sqlerrm;
  end;
end $$;

revoke all on all tables in schema torvik from public, anon, authenticated, service_role;
revoke all on all functions in schema torvik from public, anon, authenticated, service_role;
select cron.schedule('torvik-nightly-team-ratings','35 10 * * *','select torvik.refresh()');
