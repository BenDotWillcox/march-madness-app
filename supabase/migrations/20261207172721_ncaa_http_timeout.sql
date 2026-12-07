-- Load pgsql-http so Postgres registers the timeout GUC before validating it.
select extensions.urlencode('ncaa'::varchar);
create or replace function ncaa.refresh_team_sheets() returns text language plpgsql set search_path = pg_catalog set http.timeout_msec = '10000' as $$
declare
  today date := (now() at time zone 'America/New_York')::date;
  base constant text := 'https://www.ncaa.com/rankings/basketball-men/d1/ncaa-mens-basketball-';
  net_result extensions.http_response;
  wab_result extensions.http_response;
begin
  if extract(month from today) between 5 and 11 then return 'Outside NCAA rankings season'; end if;
  if not pg_try_advisory_xact_lock(hashtextextended('ncaa.refresh_team_sheets',0)) then return 'Already running'; end if;
  if exists(select from public.ncaa_team_sheet_snapshots where as_of=today and games_through=today-1) then return 'Current NCAA.com report already stored'; end if;
  net_result := extensions.http_get(base||'net-rankings');
  if net_result.status<>200 then raise exception 'NCAA NET returned HTTP %',net_result.status; end if;
  wab_result := extensions.http_get(base||'wab-ranking');
  if wab_result.status<>200 then raise exception 'NCAA WAB returned HTTP %',wab_result.status; end if;
  return ncaa.save_pages(net_result.content,wab_result.content,today);
end $$;
