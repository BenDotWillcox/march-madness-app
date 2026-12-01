-- Load pgsql-http so PostgreSQL recognizes the 1.6 request timeout setting.
select extensions.urlencode('scouting'::varchar);

-- Allow season lineup calls to finish inside this worker's existing quota.
alter function cbbd.refresh_scouting(text, boolean) set http.timeout_msec = '45000';
