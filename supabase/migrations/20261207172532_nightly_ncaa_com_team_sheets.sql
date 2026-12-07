-- NCAA.com publishes two server-rendered tables with the same through-games date.
-- Keep each pair atomic and keep manually verified same-date publications authoritative.
create schema ncaa;
revoke all on schema ncaa from public, anon, authenticated, service_role;

alter table public.ncaa_team_sheet_snapshots add column games_through date;
comment on column public.ncaa_team_sheet_snapshots.games_through is
  'Through Games date printed on both NCAA.com tables. Null for undated Excel exports.';
comment on column public.ncaa_team_sheet_snapshots.as_of is
  'Report date supplied for a workbook. For NCAA.com, daily report key = printed games_through + 1 day.';
grant update (games_through) on public.ncaa_team_sheet_snapshots to service_role;

create function ncaa.name_key(label text) returns text
language sql immutable strict parallel safe set search_path = pg_catalog as $$
  select regexp_replace(lower(normalize(label, NFKD)), '[^a-z0-9]', '', 'g')
$$;

-- Non-identical names verified against the NCAA workbook importer's active roster.
create table ncaa.team_aliases (
  ncaa_name text primary key,
  team_id text not null references public.teams(id)
);
insert into ncaa.team_aliases(ncaa_name, team_id) values
  ('A&M-Corpus Christi', 'texas-am-corpus-christi'),
  ('Alcorn', 'alcorn-st'),
  ('App State', 'appalachian-st'),
  ('Ark.-Pine Bluff', 'arkansas-pine-bluff'),
  ('Army West Point', 'army'),
  ('Boston U.', 'boston-university'),
  ('CSU Bakersfield', 'cal-st-bakersfield'),
  ('CSUN', 'cal-st-northridge'),
  ('Central Ark.', 'central-arkansas'),
  ('Central Conn. St.', 'central-connecticut'),
  ('Central Mich.', 'central-michigan'),
  ('Charleston So.', 'charleston-southern'),
  ('Col. of Charleston', 'college-of-charleston'),
  ('ETSU', 'east-tennessee-st'),
  ('Eastern Ill.', 'eastern-illinois'),
  ('Eastern Ky.', 'eastern-kentucky'),
  ('Eastern Mich.', 'eastern-michigan'),
  ('Eastern Wash.', 'eastern-washington'),
  ('FDU', 'fairleigh-dickinson'),
  ('FGCU', 'florida-gulf-coast'),
  ('FIU', 'florida-international'),
  ('Fla. Atlantic', 'florida-atlantic'),
  ('Ga. Southern', 'georgia-southern'),
  ('Kansas City', 'umkc'),
  ('LMU (CA)', 'loyola-marymount'),
  ('LSU New Orleans', 'new-orleans'),
  ('Lamar University', 'lamar'),
  ('Little Rock', 'arkansas-little-rock'),
  ('McNeese', 'mcneese-st'),
  ('Middle Tenn.', 'middle-tennessee'),
  ('Mississippi Val.', 'mississippi-valley-st'),
  ('N.C. A&T', 'north-carolina-at'),
  ('N.C. Central', 'north-carolina-central'),
  ('NC State', 'nc-st'),
  ('NIU', 'northern-illinois'),
  ('Nicholls', 'nicholls-st'),
  ('North Ala.', 'north-alabama'),
  ('Northern Ariz.', 'northern-arizona'),
  ('Northern Colo.', 'northern-colorado'),
  ('Northern Ky.', 'northern-kentucky'),
  ('Queens (NC)', 'queens'),
  ('SFA', 'stephen-f-austin'),
  ('SIUE', 'siu-edwardsville'),
  ('Sam Houston', 'sam-houston-st'),
  ('Seattle U', 'seattle'),
  ('Southeast Mo. St.', 'southeast-missouri-st'),
  ('Southeastern La.', 'southeastern-louisiana'),
  ('Southern California', 'usc'),
  ('Southern Ill.', 'southern-illinois'),
  ('Southern Ind.', 'southern-indiana'),
  ('Southern Miss.', 'southern-mississippi'),
  ('Southern U.', 'southern'),
  ('UAlbany', 'albany'),
  ('UIC', 'illinois-chicago'),
  ('UIW', 'incarnate-word'),
  ('ULM', 'louisiana-monroe'),
  ('UMES', 'maryland-eastern-shore'),
  ('UNCW', 'unc-wilmington'),
  ('UNI', 'northern-iowa'),
  ('USC Upstate', 'usc-upst'),
  ('UT Martin', 'tennessee-martin'),
  ('UTRGV', 'texas-rio-grande-valley'),
  ('West Ga.', 'west-georgia'),
  ('Western Caro.', 'western-carolina'),
  ('Western Ill.', 'western-illinois'),
  ('Western Ky.', 'western-kentucky'),
  ('Western Mich.', 'western-michigan');

create function ncaa.through_date(page text) returns date
language plpgsql immutable strict set search_path = pg_catalog as $$
declare
  printed text := substring(page from '(?i)Through Games[[:space:]]+([a-z]{3,9}\.?[[:space:]]+[0-9]{1,2},?[[:space:]]+[0-9]{4})');
begin
  if printed is null then raise exception 'NCAA page has no Through Games date'; end if;
  return translate(printed, '.,', '')::date;
end $$;

-- Read only the ranking article. A missing header, empty field, extra value or
-- layout change fails validation; labels determine the selected column positions.
create function ncaa.page_rows(page text, required_columns text[]) returns setof jsonb
language plpgsql immutable strict set search_path = pg_catalog as $$
declare
  body text := split_part(split_part(page, '<article class="rankings-content', 2), '</table>', 1);
  headings text[];
  cells text[];
  fragment text;
begin
  if body = '' then raise exception 'NCAA rankings table not found'; end if;
  for fragment in select part from regexp_split_to_table(body, '<tr(?:[[:space:]][^>]*)?>','i')
                 with ordinality as rows(part,n) where n > 1 order by n
  loop
    select array_agg(btrim(replace(replace(replace(replace(m[1], '&amp;', '&'), '&#039;', ''''), '&#39;', ''''), '&nbsp;', ' ')) order by i)
      into cells from regexp_matches(fragment, '<t[dh](?:[[:space:]][^>]*)?>([^<]*)</t[dh]>', 'gi') with ordinality as vals(m,i);
    if headings is null then
      if cells is null or not required_columns <@ cells or cardinality(cells) <> (select count(distinct v) from unnest(cells) v) then
        raise exception 'Missing or duplicate NCAA table headings: %', cells;
      end if;
      headings := cells;
    else
      if cardinality(cells) is distinct from cardinality(headings) then raise exception 'Invalid NCAA table row width'; end if;
      return next jsonb_object(headings, cells);
    end if;
  end loop;
  if headings is null then raise exception 'Empty NCAA table'; end if;
end $$;

create function ncaa.team_stats(net_page text, wab_page text, season_year integer) returns jsonb
language plpgsql stable strict set search_path = pg_catalog as $$
declare
  ids jsonb;
  team_count integer;
  net_count integer := 0;
  wab_count integer := 0;
  doc jsonb := '{}'::jsonb;
  row_data jsonb;
  team_id text;
  stats jsonb;
  rank_value integer;
  q integer;
  record_parts text[];
begin
  with active as (
    select id,name from public.teams where coalesce(first_d1_season,season_year) <= season_year and coalesce(last_d1_season,season_year) >= season_year
  ), names as (
    select ncaa.name_key(name) as name_key,id from active
    union
    select ncaa.name_key(a.ncaa_name),t.id from ncaa.team_aliases a join active t on t.id=a.team_id
  )
  select jsonb_object_agg_unique(name_key,id), (select count(*) from active) into ids,team_count from names;
  if team_count=0 then raise exception 'Active NCAA roster is empty'; end if;
  for row_data in select * from ncaa.page_rows(net_page,array['Rank','School','Quad 1','Quad 2','Quad 3','Quad 4'])
  loop
    team_id := ids ->> ncaa.name_key(row_data->>'School');
    if team_id is null or doc ? team_id then raise exception 'Unknown or duplicate NCAA NET school: %', row_data->>'School'; end if;
    rank_value := (row_data->>'Rank')::integer;
    if rank_value not between 1 and team_count then raise exception 'Invalid NET rank for %',team_id; end if;
    stats := jsonb_build_object('netRank',rank_value);
    for q in 1..4 loop
      record_parts := regexp_match(row_data->>('Quad '||q), '^([0-9]+)\s*[-–]\s*([0-9]+)$');
      if record_parts is null then raise exception 'Invalid Q% for %',q,team_id; end if;
      stats := stats || jsonb_build_object('q'||q||'Wins',record_parts[1]::integer,'q'||q||'Losses',record_parts[2]::integer);
    end loop;
    doc := doc || jsonb_build_object(team_id,stats);
    net_count := net_count+1;
  end loop;
  if net_count <> team_count or (select count(distinct (value->>'netRank')::integer) from jsonb_each(doc)) <> team_count then
    raise exception 'Incomplete NCAA NET table or repeated ranks: % rows for % active teams',net_count,team_count;
  end if;
  for row_data in select * from ncaa.page_rows(wab_page,array['Rank','School','WAB'])
  loop
    team_id := ids ->> ncaa.name_key(row_data->>'School');
    if team_id is null or not (doc ? team_id) or (doc->team_id) ? 'wab' then raise exception 'Unknown or duplicate NCAA WAB school: %',row_data->>'School'; end if;
    rank_value := (row_data->>'Rank')::integer;
    if rank_value not between 1 and team_count or (row_data->>'WAB') !~ '^[+-]?[0-9]+(\.[0-9]+)?$' then
      raise exception 'Invalid NCAA WAB value or rank for %',team_id;
    end if;
    doc := jsonb_set(doc,array[team_id],(doc->team_id)||jsonb_build_object('wabRank',rank_value,'wab',(row_data->>'WAB')::numeric));
    wab_count := wab_count+1;
  end loop;
  if wab_count <> team_count then raise exception 'Incomplete NCAA WAB table: %/% active teams',wab_count,team_count; end if;
  if exists (
    select 1 from (
      select r,w, lag(w) over (order by r,w desc) previous_w, lag(r) over (order by r,w desc) previous_r
      from (select (value->>'wabRank')::int r,(value->>'wab')::numeric w from jsonb_each(doc)) stats
    ) ordered where w > previous_w or (r=previous_r and w<>previous_w)
  ) then raise exception 'NCAA WAB ranks disagree with published values'; end if;
  return doc;
end $$;

create function ncaa.save_pages(net_page text,wab_page text,today date) returns text
language plpgsql set search_path = pg_catalog as $$
declare
  played date := ncaa.through_date(net_page);
  report_day date := played+1;
  season_year integer := extract(year from (report_day+interval '6 months'))::integer;
  teams_doc jsonb;
  prior public.ncaa_team_sheet_snapshots%rowtype;
begin
  if played is distinct from ncaa.through_date(wab_page) then raise exception 'NCAA NET/WAB Through Games dates disagree'; end if;
  if report_day > today then raise exception 'Future NCAA report (through %)',played; end if;
  if season_year <> extract(year from (today+interval '6 months'))::integer then return 'Waiting for current-season NCAA rankings'; end if;
  if exists(select from public.ncaa_team_sheet_snapshots where season=season_year and as_of>report_day) then return 'Retained newer NCAA report'; end if;
  select * into prior from public.ncaa_team_sheet_snapshots where season=season_year and as_of=report_day;
  if played < today-7 then
    if prior.as_of is not null then return 'No new NCAA report'; end if;
    raise exception 'Stale NCAA report (through %)',played;
  end if;
  teams_doc := ncaa.team_stats(net_page,wab_page,season_year);
  if prior.teams = teams_doc then return 'Verified existing NCAA report '||report_day; end if;
  if prior.as_of is not null and prior.games_through is null then raise exception 'NCAA.com differs from manual report on %; manual values retained',report_day; end if;
  insert into public.ncaa_team_sheet_snapshots as saved (season,as_of,games_through,source_file,source_sha256,teams)
    values (season_year,report_day,played,'NCAA.com NET and WAB rankings',encode(sha256(convert_to(net_page||wab_page,'UTF8')),'hex'),teams_doc)
    on conflict (season,as_of) do update set source_sha256=excluded.source_sha256, teams=excluded.teams, imported_at=clock_timestamp()
    where saved.games_through is not null and saved.teams is distinct from excluded.teams;
  if not found then return 'Retained existing NCAA report'; end if;
  return 'Saved NCAA.com report through '||played;
end $$;

create function ncaa.refresh_team_sheets() returns text language plpgsql set search_path = pg_catalog as $$
declare
  today date := (now() at time zone 'America/New_York')::date;
  base constant text := 'https://www.ncaa.com/rankings/basketball-men/d1/ncaa-mens-basketball-';
  net_result extensions.http_response;
  wab_result extensions.http_response;
begin
  if extract(month from today) between 5 and 11 then return 'Outside NCAA rankings season'; end if;
  if not pg_try_advisory_xact_lock(hashtextextended('ncaa.refresh_team_sheets',0)) then return 'Already running'; end if;
  if exists(select from public.ncaa_team_sheet_snapshots where as_of=today and games_through=today-1) then return 'Current NCAA.com report already stored'; end if;
  perform set_config('http.curlopt_timeout_ms','10000',true);
  net_result := extensions.http_get(base||'net-rankings');
  if net_result.status<>200 then raise exception 'NCAA NET returned HTTP %',net_result.status; end if;
  wab_result := extensions.http_get(base||'wab-ranking');
  if wab_result.status<>200 then raise exception 'NCAA WAB returned HTTP %',wab_result.status; end if;
  return ncaa.save_pages(net_result.content,wab_result.content,today);
end $$;

revoke all on all functions in schema ncaa from public, anon, authenticated, service_role;
revoke all on all tables in schema ncaa from public, anon, authenticated, service_role;
select cron.schedule('ncaa-nightly-team-sheets','45 10,16 * * *','select ncaa.refresh_team_sheets()');
