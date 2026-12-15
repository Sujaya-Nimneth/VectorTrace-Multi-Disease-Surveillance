-- Aggregate only the existing public projection. Details have their own shorter window.
create view public.daily_report_counts with (security_invoker = true) as
select (reported_at at time zone 'UTC')::date as date, region, disease_slug, status, count(*) as total
from public.hanta_cases_public
where reported_at <= now()
  and reported_at >= (date_trunc('day', now() at time zone 'UTC') - interval '365 days') at time zone 'UTC'
group by 1, 2, 3, 4;
grant select on public.daily_report_counts to anon, authenticated;
