-- Run on a test database after the scouting migration. All changes roll back.
begin;
insert into public.teams(id,name,conference,record,predictive_metrics,resume_metrics,tags,updated_at)
values('scout-test','Fixture','Test','{}','{}','{}','{}',now());
insert into cbbd.team_ids(provider_id,team_id) values(2000000031,'scout-test');
do $$
declare
  ts timestamptz := '2042-02-18T12:00:00Z';
  base jsonb := '{"season":2042,"team":"Provider Fixture","teamId":2000000031}';
  row_data public.team_scouting%rowtype;
  data jsonb;
begin
  perform cbbd.apply_snapshot(jsonb_build_array(base || '{"games":2,"wins":1,"losses":1,"pace":70.3,
    "teamStats":{"points":{"inPaint":14,"fastBreak":5,"offTurnovers":3,"total":49}},
    "opponentStats":{"points":{"total":56}}}'),2042,ts);
  perform cbbd.apply_scouting('ratings',jsonb_build_array(base || '{"rankings":{"net":7,"offense":2,"defense":11},
    "offensiveRating":121,"defensiveRating":98,"netRating":23}'),2042,ts);
  perform cbbd.apply_scouting('roster',jsonb_build_array(base || '{"players":[{"id":15,"name":"A",
    "height":78,"dateOfBirth":"2000-01-01","hometown":{}},{"id":16,"name":"B"}]}'),2042,ts);
  perform cbbd.apply_scouting('previous_roster',jsonb_build_array(base ||
    '{"season":2041,"players":[{"id":15,"name":"A"}]}'),2042,ts);
  perform cbbd.apply_scouting('players',jsonb_build_array(base || '{"athleteId":15,"name":"A",
    "games":8,"minutes":90,"points":32,"rebounds":{"total":19},"threePointFieldGoals":{"made":2,"attempted":7},
    "freeThrows":{"made":3,"attempted":4}}'),2042,ts);
  perform cbbd.apply_scouting('finals','[
    {"id":18,"season":2042,"homeTeamId":2000000031,"awayTeamId":9999999,"awayTeam":"Visitor","status":"final","startDate":"2042-02-18T01:00Z"},
    {"id":19,"season":2042,"awayTeamId":2000000031,"homeTeamId":9999999,"homeTeam":"Home","status":"final","startDate":"2042-02-19T01:00Z"},
    {"id":20,"season":2042,"awayTeamId":2000000031,"homeTeamId":9999999,"status":"scheduled","startDate":"2042-02-20T01:00Z"}]',2042,ts);
  perform cbbd.apply_scouting('boxes',jsonb_build_array(base || '{"gameId":19,"players":[{"athleteId":15,"minutes":18,"starter":true}]}'),2042,ts);
  data := '[{"teamId":2000000031,"athletes":[{"id":1},{"id":2},{"id":3},{"id":4},{"id":5}],
            "totalSeconds":60,"pace":75,"netRating":-11.7,"teamStats":{"points":62,"possessions":81,"threePointers":{"made":4,"attempted":12}},
            "opponentStats":{"points":15,"possessions":15}}]';
  perform cbbd.apply_scouting('lineups',data,2042,ts,'scout-test');
  perform cbbd.apply_scouting('lineups','[]',2042,ts-interval '1 day','scout-test');
  select * into strict row_data from public.team_scouting where team_id='scout-test' and season=2042;
  if row_data.scoring#>'{teamStats,points,fastBreak}' <> '5' or row_data.previous_roster_ids <> '[15]'
    or row_data.roster::text ~ 'hometown|dateOfBirth' or jsonb_array_length(row_data.roster)<>2
    or row_data.recent_games#>'{0,players,0,starter}' is distinct from 'true'::jsonb
    or row_data.recent_games#>'{1,players}' is distinct from 'null'::jsonb
    or row_data.recent_games#>'{0,gameId}' is distinct from '19'::jsonb
    or row_data.lineups#>'{0,opponentStats,points}' is distinct from '15'::jsonb
    or row_data.players#>'{0,threePointFieldGoals,attempted}' is distinct from '7'::jsonb
    or row_data.players#>'{0,freeThrows,made}' is distinct from '3'::jsonb
    or row_data.players#>'{0,freeThrows,attempted}' is distinct from '4'::jsonb then
    raise exception 'Scouting projections lost a source or mixed identities';
  end if;
  if not exists(select from public.teams where id='scout-test' and cbbd_ratings->>'rank'='7'
    and cbbd_ratings->>'offense'='121' and cbbd_stats#>>'{metrics,pace}'='70.3') then
    raise exception 'Wrong rating or pace';
  end if;
  if has_function_privilege('authenticated','public.request_team_lineups(text,integer)','execute')
    or has_function_privilege('anon','public.request_team_lineups(text,integer)','execute')
    or has_table_privilege('anon','public.team_scouting','select')
    or has_table_privilege('authenticated','public.team_scouting','select')
    or has_table_privilege('service_role','public.team_scouting','insert')
    or not has_table_privilege('service_role','public.team_scouting','select')
    or not has_function_privilege('service_role','public.request_team_lineups(text,integer)','execute') then
    raise exception 'Unexpected scouting access grants';
  end if;
end $$;
rollback;
