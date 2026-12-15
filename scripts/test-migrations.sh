#!/bin/sh
# Exercise the release delta against a disposable pre-upgrade contract.
set -eu
db=$(docker run --rm -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine)
trap 'docker rm -f "$db" >/dev/null' EXIT
attempts=0
until docker exec "$db" pg_isready -U postgres >/dev/null 2>&1; do
  attempts=$((attempts+1))
  test "$attempts" -lt 40
  sleep 1
done
# Wait for the final server, after the image has finished initialization.
until docker exec "$db" sh -c 'test "$(cat /proc/1/comm)" = postgres'; do
  attempts=$((attempts+1))
  test "$attempts" -lt 40
  sleep 1
done
{
cat <<'SQL'
create role anon;
create role authenticated;
create table hanta_cases(case_id text unique,region text,reported_at timestamptz,disease_slug text,status text);
create view hanta_cases_public as select * from hanta_cases;
grant select on hanta_cases_public to anon, authenticated;
create table hanta_alerts(id uuid default gen_random_uuid(), title text);
create table disease_nowcast_signals(optimal_lead_days int not null default 0,lag_correlation_r numeric not null default 0,forecast_cases_7d numeric not null default 0,forecast_cases_14d numeric not null default 0);
insert into disease_nowcast_signals default values;
SQL
for migration in supabase/migrations/20261215*.sql; do cat "$migration"; done
cat <<'SQL'
insert into hanta_cases(case_id,region,reported_at,disease_slug,status)
select i::text,'A',now()-interval '1 hour','example','Pending' from generate_series(1,501) i;
insert into hanta_cases(case_id,reported_at) values ('future',now()+interval '1 day');
insert into hanta_alerts(event_key,title) values ('daily:test','first');
insert into hanta_alerts(event_key,title) values ('daily:test','retry') on conflict(event_key) do update set title=excluded.title;
insert into disease_nowcast_signals(source_version) values ('experimental-v1');
do $$ begin
 assert (select count(*) from hanta_alerts)=1;
 assert (select count(*) from disease_nowcast_signals where source_version='legacy-unverified')=1;
 assert (select optimal_lead_days is null from disease_nowcast_signals where source_version='experimental-v1');
 assert (select count(onset_date) from hanta_cases)=0;
end $$;
set role anon;
do $$ begin assert (select sum(total) from daily_report_counts)=501; end $$;
SQL
} | docker exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U postgres
