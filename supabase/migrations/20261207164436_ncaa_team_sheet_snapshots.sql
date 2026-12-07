-- Each publication is one complete import. Later publications have their own
-- rows so a late upload cannot replace the current sheet for a season.
create table public.ncaa_team_sheet_snapshots (
  season integer not null,
  as_of date not null,
  source_file text not null check (length(source_file) > 0),
  source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
  imported_at timestamptz not null default now(),
  teams jsonb not null check (jsonb_typeof(teams) = 'object' and teams <> '{}'::jsonb),
  primary key (season, as_of),
  check (season = extract(year from as_of + interval '6 months')::integer)
);
comment on column public.ncaa_team_sheet_snapshots.as_of is 'NCAA report publication date, supplied with the export.';
alter table public.ncaa_team_sheet_snapshots enable row level security;
revoke all on public.ncaa_team_sheet_snapshots from public, anon, authenticated, service_role;
grant select, insert on public.ncaa_team_sheet_snapshots to service_role;
grant update (source_file, source_sha256, imported_at, teams) on public.ncaa_team_sheet_snapshots to service_role;
