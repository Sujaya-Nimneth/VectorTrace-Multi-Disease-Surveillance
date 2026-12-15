-- Null keys retain independent manual and historical alerts.
alter table public.hanta_alerts add column event_key text unique;
