-- The app names seasons by their ending year and rolls over on July 1 UTC.
-- Deriving this from creation time also classifies older note imports correctly.
alter table public.notes
  add column season integer generated always as (
    extract(year from (created_at at time zone 'UTC') + interval '6 months')::integer
  ) stored not null;
