-- Install in the app's existing Supabase database. Only the scheduled owner
-- can access this schema; the web app reads the latest snapshot on teams.
create schema cbbd;
revoke all on schema cbbd from public, anon, authenticated, service_role;
alter default privileges in schema cbbd revoke execute on functions from public;
create extension if not exists http with schema extensions;
create extension if not exists pg_cron;

alter table public.teams add column cbbd_stats jsonb;

create table cbbd.team_ids (
  provider_id integer primary key,
  team_id text not null unique
);

create table cbbd.snapshots (
  team_id text not null references public.teams(id) on delete cascade,
  season integer not null,
  snapshot_date date not null,
  data jsonb not null,
  primary key (team_id, season, snapshot_date)
);

create table cbbd.runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default clock_timestamp(),
  season integer not null,
  status text not null,
  matched integer not null default 0,
  unmapped jsonb not null default '[]',
  detail text
);

-- Verified against https://www.collegebasketballdata.com/teams?season=2027
-- Only provider IDs and the corresponding pre-existing application IDs.


insert into cbbd.team_ids (provider_id, team_id) values
(1, 'abilene-christian'),
(2, 'air-force'),
(3, 'akron'),
(4, 'alabama-am'),
(5, 'alabama'),
(6, 'alabama-st'),
(7, 'alcorn-st'),
(8, 'american'),
(9, 'appalachian-st'),
(10, 'arizona-st'),
(11, 'arizona'),
(12, 'arkansas'),
(13, 'arkansas-st'),
(14, 'arkansas-pine-bluff'),
(15, 'army'),
(16, 'auburn'),
(17, 'austin-peay'),
(18, 'byu'),
(19, 'ball-st'),
(20, 'baylor'),
(21, 'bellarmine'),
(22, 'belmont'),
(23, 'bethune-cookman'),
(24, 'binghamton'),
(25, 'boise-st'),
(26, 'boston-college'),
(27, 'boston-university'),
(28, 'bowling-green'),
(29, 'bradley'),
(30, 'brown'),
(31, 'bryant'),
(32, 'bucknell'),
(33, 'buffalo'),
(34, 'butler'),
(35, 'cal-poly'),
(36, 'cal-st-bakersfield'),
(37, 'cal-st-fullerton'),
(38, 'cal-st-northridge'),
(39, 'california-baptist'),
(40, 'california'),
(41, 'campbell'),
(42, 'canisius'),
(43, 'central-arkansas'),
(44, 'central-connecticut'),
(45, 'central-michigan'),
(46, 'college-of-charleston'),
(47, 'charleston-southern'),
(48, 'charlotte'),
(49, 'chattanooga'),
(50, 'chicago-st'),
(51, 'cincinnati'),
(52, 'clemson'),
(53, 'cleveland-st'),
(54, 'coastal-carolina'),
(55, 'colgate'),
(56, 'colorado'),
(57, 'colorado-st'),
(58, 'columbia'),
(59, 'coppin-st'),
(60, 'cornell'),
(61, 'creighton'),
(62, 'dartmouth'),
(63, 'davidson'),
(64, 'dayton'),
(65, 'depaul'),
(66, 'delaware'),
(67, 'delaware-st'),
(68, 'denver'),
(69, 'detroit-mercy'),
(70, 'drake'),
(71, 'drexel'),
(72, 'duke'),
(73, 'duquesne'),
(74, 'east-carolina'),
(75, 'east-tennessee-st'),
(76, 'east-texas-am'),
(77, 'eastern-illinois'),
(78, 'eastern-kentucky'),
(79, 'eastern-michigan'),
(80, 'eastern-washington'),
(81, 'elon'),
(82, 'evansville'),
(83, 'fairfield'),
(84, 'fairleigh-dickinson'),
(85, 'florida-am'),
(86, 'florida-atlantic'),
(87, 'florida'),
(88, 'florida-gulf-coast'),
(89, 'florida-international'),
(90, 'florida-st'),
(91, 'fordham'),
(92, 'fresno-st'),
(93, 'furman'),
(94, 'gardner-webb'),
(95, 'george-mason'),
(96, 'george-washington'),
(97, 'georgetown'),
(98, 'georgia'),
(99, 'georgia-southern'),
(100, 'georgia-st'),
(101, 'georgia-tech'),
(102, 'gonzaga'),
(103, 'grambling'),
(104, 'grand-canyon'),
(105, 'green-bay'),
(106, 'hampton'),
(107, 'harvard'),
(108, 'hawaii'),
(109, 'high-point'),
(110, 'hofstra'),
(111, 'holy-cross'),
(112, 'houston-christian'),
(113, 'houston'),
(114, 'howard'),
(115, 'iu-indy'),
(116, 'idaho-st'),
(117, 'idaho'),
(118, 'illinois'),
(119, 'illinois-st'),
(120, 'incarnate-word'),
(121, 'indiana'),
(122, 'indiana-st'),
(123, 'iona'),
(124, 'iowa'),
(125, 'iowa-st'),
(126, 'jackson-st'),
(127, 'jacksonville'),
(128, 'jacksonville-st'),
(129, 'james-madison'),
(130, 'umkc'),
(131, 'kansas'),
(132, 'kansas-st'),
(133, 'kennesaw-st'),
(134, 'kent-st'),
(135, 'kentucky'),
(136, 'lsu'),
(137, 'la-salle'),
(138, 'lafayette'),
(139, 'lamar'),
(140, 'le-moyne'),
(141, 'lehigh'),
(142, 'liberty'),
(143, 'lipscomb'),
(144, 'arkansas-little-rock'),
(145, 'long-beach-st'),
(146, 'liu'),
(147, 'longwood'),
(148, 'louisiana'),
(149, 'louisiana-tech'),
(150, 'louisville'),
(151, 'loyola-chicago'),
(152, 'loyola-maryland'),
(153, 'loyola-marymount'),
(154, 'maine'),
(155, 'manhattan'),
(156, 'marist'),
(157, 'marquette'),
(158, 'marshall'),
(159, 'maryland-eastern-shore'),
(160, 'maryland'),
(161, 'massachusetts'),
(162, 'mcneese-st'),
(163, 'memphis'),
(164, 'mercer'),
(165, 'mercyhurst'),
(166, 'merrimack'),
(167, 'miami-oh'),
(168, 'miami-fl'),
(169, 'michigan-st'),
(170, 'michigan'),
(171, 'middle-tennessee'),
(172, 'milwaukee'),
(173, 'minnesota'),
(174, 'mississippi-st'),
(175, 'mississippi-valley-st'),
(176, 'missouri-st'),
(177, 'missouri'),
(178, 'monmouth'),
(179, 'montana'),
(180, 'montana-st'),
(181, 'morehead-st'),
(182, 'morgan-st'),
(183, 'mount-st-marys'),
(184, 'murray-st'),
(185, 'nc-st'),
(186, 'njit'),
(187, 'navy'),
(188, 'nebraska'),
(189, 'nevada'),
(190, 'new-hampshire'),
(191, 'new-mexico'),
(192, 'new-mexico-st'),
(193, 'new-orleans'),
(194, 'niagara'),
(195, 'nicholls-st'),
(196, 'norfolk-st'),
(197, 'north-alabama'),
(198, 'north-carolina-at'),
(199, 'north-carolina-central'),
(200, 'north-carolina'),
(201, 'north-dakota'),
(202, 'north-dakota-st'),
(203, 'north-florida'),
(204, 'north-texas'),
(205, 'northeastern'),
(206, 'northern-arizona'),
(207, 'northern-colorado'),
(208, 'northern-illinois'),
(209, 'northern-iowa'),
(210, 'northern-kentucky'),
(211, 'northwestern-st'),
(212, 'northwestern'),
(213, 'notre-dame'),
(214, 'oakland'),
(215, 'ohio'),
(216, 'ohio-st'),
(217, 'oklahoma'),
(218, 'oklahoma-st'),
(219, 'old-dominion'),
(220, 'ole-miss'),
(221, 'omaha'),
(222, 'oral-roberts'),
(223, 'oregon'),
(224, 'oregon-st'),
(225, 'pacific'),
(226, 'penn-st'),
(227, 'penn'),
(228, 'pepperdine'),
(229, 'pittsburgh'),
(230, 'portland'),
(231, 'portland-st'),
(232, 'prairie-view'),
(233, 'presbyterian'),
(234, 'princeton'),
(235, 'providence'),
(236, 'purdue'),
(237, 'purdue-fort-wayne'),
(238, 'quinnipiac'),
(239, 'radford'),
(240, 'rhode-island'),
(241, 'rice'),
(242, 'richmond'),
(243, 'rider'),
(244, 'robert-morris'),
(245, 'rutgers'),
(246, 'southeastern-louisiana'),
(247, 'siu-edwardsville'),
(248, 'smu'),
(249, 'sacramento-st'),
(250, 'sacred-heart'),
(251, 'saint-josephs'),
(252, 'saint-louis'),
(253, 'saint-marys-ca'),
(254, 'saint-peters'),
(255, 'sam-houston-st'),
(256, 'samford'),
(257, 'san-diego-st'),
(258, 'san-diego'),
(259, 'san-francisco'),
(260, 'san-jose-st'),
(261, 'santa-clara'),
(262, 'seattle'),
(263, 'seton-hall'),
(264, 'siena'),
(265, 'south-alabama'),
(266, 'south-carolina'),
(267, 'south-carolina-st'),
(268, 'usc-upst'),
(269, 'south-dakota'),
(270, 'south-dakota-st'),
(271, 'south-fla'),
(272, 'southeast-missouri-st'),
(273, 'southern-illinois'),
(274, 'southern'),
(275, 'southern-mississippi'),
(276, 'southern-utah'),
(277, 'st-bonaventure'),
(279, 'st-johns-ny'),
(280, 'st-thomas-mn'),
(281, 'stanford'),
(282, 'stephen-f-austin'),
(283, 'stetson'),
(284, 'stonehill'),
(285, 'stony-brook'),
(286, 'syracuse'),
(287, 'tcu'),
(288, 'tarleton-st'),
(289, 'temple'),
(290, 'tennessee-st'),
(291, 'tennessee-tech'),
(292, 'tennessee'),
(293, 'texas-am'),
(294, 'texas-am-corpus-christi'),
(295, 'texas'),
(296, 'texas-southern'),
(297, 'texas-st'),
(298, 'texas-tech'),
(299, 'the-citadel'),
(300, 'toledo'),
(301, 'towson'),
(302, 'troy'),
(303, 'tulane'),
(304, 'tulsa'),
(305, 'uab'),
(306, 'albany'),
(307, 'uc-davis'),
(308, 'uc-irvine'),
(309, 'uc-riverside'),
(310, 'uc-san-diego'),
(311, 'uc-santa-barbara'),
(312, 'ucf'),
(313, 'ucla'),
(314, 'uconn'),
(315, 'illinois-chicago'),
(316, 'louisiana-monroe'),
(317, 'umbc'),
(318, 'umass-lowell'),
(319, 'unc-asheville'),
(320, 'unc-greensboro'),
(321, 'unc-wilmington'),
(322, 'unlv'),
(323, 'usc'),
(324, 'ut-arlington'),
(325, 'tennessee-martin'),
(326, 'texas-rio-grande-valley'),
(327, 'utep'),
(328, 'utsa'),
(329, 'utah-st'),
(330, 'utah-tech'),
(331, 'utah'),
(332, 'utah-valley'),
(333, 'vcu'),
(334, 'vmi'),
(335, 'valparaiso'),
(336, 'vanderbilt'),
(337, 'vermont'),
(338, 'villanova'),
(339, 'virginia'),
(340, 'virginia-tech'),
(341, 'wagner'),
(342, 'wake-forest'),
(343, 'washington'),
(344, 'washington-st'),
(345, 'weber-st'),
(346, 'west-georgia'),
(347, 'west-virginia'),
(348, 'western-carolina'),
(349, 'western-illinois'),
(350, 'western-kentucky'),
(351, 'western-michigan'),
(352, 'wichita-st'),
(353, 'william-mary'),
(354, 'winthrop'),
(355, 'wisconsin'),
(356, 'wofford'),
(357, 'wright-st'),
(358, 'wyoming'),
(359, 'xavier'),
(360, 'yale'),
(361, 'youngstown-st'),
(362, 'queens'),
(365, 'southern-indiana'),
(366, 'lindenwood'),
(1507, 'new-haven');

-- The app expresses its radar metrics as percentages. Read the underlying
-- box-score counts because the season API uses different definitions for
-- fourFactors.turnoverRatio and fourFactors.offensiveReboundPct.
create or replace function cbbd.box_count(box jsonb, variadic path text[])
returns numeric
language plpgsql immutable parallel safe
set search_path = pg_catalog
as $$
declare
  item jsonb := box;
  field text;
  n numeric;
begin
  foreach field in array path loop
    if item is null or item = 'null'::jsonb then return null; end if;
    if jsonb_typeof(item) <> 'object' then
      raise exception 'CBBD % has an invalid container', array_to_string(path, '.') using errcode = '22023';
    end if;
    item := item -> field;
  end loop;
  if item is null or item = 'null'::jsonb then return null; end if;
  if jsonb_typeof(item) <> 'number' then
    raise exception 'CBBD % must be numeric', array_to_string(path, '.') using errcode = '22023';
  end if;
  n := item::numeric;
  if n < 0 or (field <> 'possessions' and n <> trunc(n)) then
    raise exception 'CBBD % is an invalid count', array_to_string(path, '.') using errcode = '22023';
  end if;
  return n;
end
$$;

create or replace function cbbd.percent_of(n numeric, denominator numeric)
returns numeric
language sql immutable strict parallel safe
set search_path = pg_catalog
as $$ select round(100 * n / nullif(denominator, 0), 1) $$;

create or replace function cbbd.radar_side(row_data jsonb, side_key text)
returns table (
  two_fg numeric, three_fg numeric, ft_pct numeric, effective_fg numeric,
  ft_rate numeric, three_rate numeric, assist_rate numeric, turnover_pct numeric,
  offensive_rebounds numeric, defensive_rebounds numeric
)
language plpgsql immutable parallel safe
set search_path = pg_catalog
as $$
declare
  fgm numeric := cbbd.box_count(row_data, side_key, 'fieldGoals', 'made');
  fga numeric := cbbd.box_count(row_data, side_key, 'fieldGoals', 'attempted');
  two_pm numeric := cbbd.box_count(row_data, side_key, 'twoPointFieldGoals', 'made');
  two_pa numeric := cbbd.box_count(row_data, side_key, 'twoPointFieldGoals', 'attempted');
  three_pm numeric := cbbd.box_count(row_data, side_key, 'threePointFieldGoals', 'made');
  three_pa numeric := cbbd.box_count(row_data, side_key, 'threePointFieldGoals', 'attempted');
  ftm numeric := cbbd.box_count(row_data, side_key, 'freeThrows', 'made');
  fta numeric := cbbd.box_count(row_data, side_key, 'freeThrows', 'attempted');
begin
  if fgm > fga or two_pm > two_pa or three_pm > three_pa or ftm > fta
    or two_pm > fgm or three_pm > fgm or two_pa > fga or three_pa > fga then
    raise exception 'CBBD % has inconsistent shooting totals', side_key using errcode = '22023';
  end if;
  return query select
    cbbd.percent_of(two_pm, two_pa), cbbd.percent_of(three_pm, three_pa),
    cbbd.percent_of(ftm, fta), cbbd.percent_of(fgm + 0.5 * three_pm, fga),
    cbbd.percent_of(fta, fga), cbbd.percent_of(three_pa, fga),
    cbbd.percent_of(cbbd.box_count(row_data, side_key, 'assists'), fgm),
    cbbd.percent_of(cbbd.box_count(row_data, side_key, 'turnovers', 'total'),
                    cbbd.box_count(row_data, side_key, 'possessions')),
    cbbd.box_count(row_data, side_key, 'rebounds', 'offensive'),
    cbbd.box_count(row_data, side_key, 'rebounds', 'defensive');
end
$$;

create or replace function cbbd.radar_metrics(row_data jsonb)
returns jsonb
language sql immutable parallel safe
set search_path = pg_catalog
as $$
  select jsonb_build_object(
    'twoFgPct', t.two_fg, 'threeFgPct', t.three_fg, 'ftPct', t.ft_pct,
    'eFgPct', t.effective_fg, 'ftRate', t.ft_rate, 'threePRate', t.three_rate,
    'aRate', t.assist_rate, 'toPct', t.turnover_pct,
    'twoFgPctD', o.two_fg, 'threeFgPctD', o.three_fg,
    'eFgPctD', o.effective_fg, 'ftRateD', o.ft_rate, 'threePRateD', o.three_rate,
    'aRateD', o.assist_rate, 'toPctD', o.turnover_pct,
    'orPct', cbbd.percent_of(t.offensive_rebounds, t.offensive_rebounds + o.defensive_rebounds),
    -- In this app DR% means the fraction of available rebounds the opponent wins on offense.
    'drPct', cbbd.percent_of(o.offensive_rebounds, o.offensive_rebounds + t.defensive_rebounds)
  )
  from cbbd.radar_side(row_data, 'teamStats') t
  cross join cbbd.radar_side(row_data, 'opponentStats') o;
$$;


-- Applying a complete provider response is one transaction. A partial slate
-- leaves absent schools alone; duplicate identities or malformed records
-- abort the batch. Null statistics have a different meaning from zero.
create function cbbd.apply_snapshot(payload jsonb, season_year integer, fetched_at timestamptz)
returns table (matched integer, unmapped jsonb)
language plpgsql security invoker
set search_path = pg_catalog
as $$
declare
  result_count integer;
  missing_ids jsonb;
begin
  if jsonb_typeof(payload) is distinct from 'array' then
    raise exception 'Expected an array of CBBD statistics' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_array_elements(payload) p(row_data)
    where jsonb_typeof(row_data->'teamId') is distinct from 'number'
       or (row_data->>'teamId') !~ '^[1-9][0-9]*$'
       or row_data->'season' is distinct from to_jsonb(season_year)
  ) or exists (
    select 1 from jsonb_array_elements(payload) p(row_data)
    group by row_data->'teamId' having count(*) > 1
  ) then
    raise exception 'Unexpected season or duplicate/invalid CBBD team ID' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.row_data->'teamId', 'team', p.row_data->>'team'
  ) order by (p.row_data->>'teamId')::integer), '[]'::jsonb)
  into missing_ids
  from jsonb_array_elements(payload) p(row_data)
  left join cbbd.team_ids m on m.provider_id = (p.row_data->>'teamId')::integer
  left join public.teams t on t.id = m.team_id
  where t.id is null;

  if exists (
    select 1
    from jsonb_array_elements(payload) p(row_data)
    join cbbd.team_ids m on m.provider_id = (row_data->>'teamId')::integer
    join public.teams t on t.id = m.team_id
    where jsonb_typeof(row_data->'wins') is distinct from 'number'
       or jsonb_typeof(row_data->'losses') is distinct from 'number'
       or jsonb_typeof(row_data->'games') is distinct from 'number'
       or (row_data->>'wins') !~ '^[0-9]+$' or (row_data->>'losses') !~ '^[0-9]+$'
       or (row_data->>'games') !~ '^[0-9]+$'
       or (row_data->>'wins')::numeric + (row_data->>'losses')::numeric > (row_data->>'games')::numeric
       or jsonb_typeof(row_data->'teamStats') is distinct from 'object'
       or jsonb_typeof(row_data->'opponentStats') is distinct from 'object'
  ) then
    raise exception 'Invalid CBBD season record or box score' using errcode = '22023';
  end if;

  with fresh as materialized (
    select m.team_id, jsonb_build_object(
      'season', season_year, 'fetchedAt', fetched_at,
      'record', jsonb_build_object('wins', row_data->'wins', 'losses', row_data->'losses'),
      'metrics', cbbd.radar_metrics(row_data)
    ) as data
    from jsonb_array_elements(payload) p(row_data)
    join cbbd.team_ids m on m.provider_id = (row_data->>'teamId')::integer
    where (row_data->>'games')::integer > 0
  ), updated as (
    update public.teams t set cbbd_stats = f.data from fresh f
    where t.id = f.team_id and (t.cbbd_stats is null
      or (t.cbbd_stats->>'fetchedAt')::timestamptz <= fetched_at)
    returning t.id, t.cbbd_stats
  )
  insert into cbbd.snapshots(team_id, season, snapshot_date, data)
  select id, season_year, (fetched_at at time zone 'UTC')::date, cbbd_stats from updated
  on conflict (team_id, season, snapshot_date) do update set data = excluded.data;
  get diagnostics result_count = row_count;

  return query select result_count, missing_ids;
end;
$$;

create function cbbd.refresh()
returns text
language plpgsql security invoker
set search_path = pg_catalog
as $$
declare
  started timestamptz := clock_timestamp();
  season_year integer := extract(year from (started at time zone 'UTC') + interval '6 months');
  run_id bigint;
  api_key text;
  response extensions.http_response;
  payload jsonb;
  batch record;
  state text;
  reason text;
  phase text := 'reading configuration';
begin
  if not pg_try_advisory_xact_lock(732819, 1) then return 'already running'; end if;
  insert into cbbd.runs(started_at, season, status)
  values (started, season_year, 'running') returning id into run_id;

  begin
    select nullif(btrim(decrypted_secret), '') into api_key
    from vault.decrypted_secrets where name = 'CBBD_API_KEY';
    if api_key is null then
      state := 'waiting_for_key';
    else
      phase := 'contacting CBBD';
      select * into response from extensions.http((
        'GET',
        'https://api.collegebasketballdata.com/stats/team/season?season=' || season_year,
        array[extensions.http_header('Authorization', 'Bearer ' || api_key)],
        null, null
      )::extensions.http_request);
      if response.status <> 200 then
        state := 'failed';
        reason := format('CBBD returned HTTP %s', response.status);
      else
        phase := 'validating and saving the season response';
        payload := response.content::jsonb;
        select * into batch from cbbd.apply_snapshot(payload, season_year, started);
        if batch.matched > 0 then
          state := 'refreshed';
        elsif jsonb_array_length(payload) = 0 then
          state := 'no_data';
        else
          state := 'no_matches';
        end if;
        update cbbd.runs set matched = batch.matched, unmapped = batch.unmapped where id = run_id;
      end if;
    end if;
  exception when others then
    -- Never persist a credential, request headers, response body or driver error text.
    state := 'failed';
    reason := format('Error %s while %s', sqlstate, phase);
  end;
  update cbbd.runs set status = state, detail = reason where id = run_id;
  return state;
end;
$$;

revoke all on all functions in schema cbbd from public, anon, authenticated, service_role;
revoke all on all tables in schema cbbd from public, anon, authenticated, service_role;
select cron.schedule('cbbd-nightly-team-stats', '17 10 * * *', 'select cbbd.refresh()');
