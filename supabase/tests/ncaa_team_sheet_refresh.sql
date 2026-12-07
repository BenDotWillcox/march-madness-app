-- Exercise real database functions against generated pages, with no network access.
-- Fixtures and snapshot inserts are visible only to this transaction.
begin;
do $$
declare
  net_html text;
  wab_html text;
  first_id text;
  total integer;
  outcome text;
  saved public.ncaa_team_sheet_snapshots%rowtype;
  rejected boolean;
  test_date date := '2099-01-04';
begin
  with ranked as (
    select id, replace(name,'&','&amp;') as label, row_number() over (order by id) as r
    from public.teams where coalesce(first_d1_season,2099)<=2099 and coalesce(last_d1_season,2099)>=2099
  )
  select min(id), count(*),
    'Through Games Jan. 03 2099 <article class="rankings-content"><table><tr><th>School</th><th>Rank</th><th>Quad 1</th><th>Quad 2</th><th>Quad 3</th><th>Quad 4</th></tr>'||
    string_agg(format('<tr><td>%s</td><td>%s</td><td>1-2</td><td>3-4</td><td>5-6</td><td>7-8</td></tr>',label,r),'' order by r)||'</table>',
    'Through Games Jan. 03 2099 <article class="rankings-content"><table><tr><th>School</th><th>Rank</th><th>WAB</th></tr>'||
    string_agg(format('<tr><td>%s</td><td>%s</td><td>%s</td></tr>',label,r,2-r),'' order by r)||'</table>'
    into first_id,total,net_html,wab_html from ranked;
  if total<2 then raise exception 'Fixture requires an active roster'; end if;

  perform ncaa.save_pages(net_html,wab_html,test_date);
  select * into strict saved from public.ncaa_team_sheet_snapshots where season=2099 and as_of=test_date;
  if saved.games_through is distinct from test_date-1 or saved.teams#>>array[first_id,'netRank'] <> '1' or
     saved.teams#>>array[first_id,'q4Losses'] <> '8' or saved.teams#>>array[first_id,'wab'] <> '1' then
    raise exception 'Unexpected publication date, rank, record or WAB';
  end if;
  outcome := ncaa.save_pages(net_html,wab_html,test_date);
  if outcome <> 'Verified existing NCAA report 2099-01-04' then raise exception 'Identical reports must be idempotent'; end if;

  rejected := false;
  begin
    perform ncaa.save_pages(net_html,replace(wab_html,'Jan. 03','Jan. 02'),test_date);
  exception when others then rejected := sqlerrm like '%dates disagree%'; end;
  if not rejected then raise exception 'Mismatched games-through dates accepted'; end if;

  rejected := false;
  begin
    perform ncaa.save_pages(net_html,regexp_replace(wab_html,'<tr><td>[^<]+</td><td>1</td><td>1</td></tr>',''),test_date);
  exception when others then rejected := sqlerrm like 'Incomplete NCAA WAB table%'; end;
  if not rejected then raise exception 'A partial report was accepted'; end if;
  if ncaa.save_pages(replace(net_html,'Jan. 03','Jan. 02'),replace(wab_html,'Jan. 03','Jan. 02'),test_date) <> 'Retained newer NCAA report' then
    raise exception 'Older report did not yield to the newer one';
  end if;

  update public.ncaa_team_sheet_snapshots set source_file='manual-test.xlsx', games_through=null,
    teams=jsonb_set(teams,array[first_id,'wab'],'1.50'::jsonb) where season=2099 and as_of=test_date;
  rejected := false;
  begin
    perform ncaa.save_pages(net_html,wab_html,test_date);
  exception when others then rejected := sqlerrm like '%manual values retained%'; end;
  if not rejected then raise exception 'A manual publication was overwritten'; end if;
end $$;
rollback;
