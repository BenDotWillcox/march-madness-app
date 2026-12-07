-- Self-contained parser regression checks. No requests or database writes.
do $$
declare
  season_year integer := extract(year from (now() at time zone 'UTC') + interval '6 months')::integer;
  header text := 'rank,team,conf,record,adjoe,oe Rank,adjde,de Rank,barthag,rank';
  rows text[];
  bad text;
  report jsonb;
  rejected boolean;
begin
  if torvik.csv_fields('1,"Example, ""State""",') is distinct from array['1','Example, "State"',''] or
     torvik.csv_fields('1,"unterminated,123') is not null then
    raise exception 'CSV quoting failed';
  end if;
  select array_agg(format('%s,"%s",A,0-0,118.75,%s,91.12,%s,0.9,%s',
      r,replace(name,'"','""'),r,r,r) order by r) into rows
    from (
      select name,row_number() over (order by id) as r from public.teams
      where (first_d1_season is null or first_d1_season <= season_year)
        and (last_d1_season is null or last_d1_season >= season_year)
    ) t;
  report := torvik.parse_csv(header || E'\r\n' || array_to_string(rows,E'\r\n'),season_year);
  if (select count(*) from jsonb_each(report)) <> cardinality(rows)
     or exists (select 1 from jsonb_each(report) t where (value->>'adjoe')::numeric<>118.75
                  or (value->>'adjde')::numeric<>91.12 or value->>'offenseRank'<>value->>'rank') then
    raise exception 'Ratings or rank mismatch';
  end if;
  foreach bad in array array[
    '<html>rate limited</html>',
    header || E'\n' || array_to_string(rows[2:],E'\n'),
    header || E'\n' || array_to_string(rows || rows[1],E'\n'),
    header || E'\n' || replace(array_to_string(rows,E'\n'),',118.75,',',,'),
    header || E'\n' || regexp_replace(array_to_string(rows,E'\n'),'^1,"[^"]*"','1,"New Unknown Team"')
  ] loop
    rejected := false;
    begin
      perform torvik.parse_csv(bad,season_year);
    exception when raise_exception then
      rejected := true;
    end;
    if not rejected then raise exception 'Invalid Torvik export was accepted'; end if;
  end loop;
end $$;
