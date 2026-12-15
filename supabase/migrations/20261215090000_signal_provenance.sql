-- Preserve legacy data for audit. No legacy value is verified by this migration.
alter table public.disease_nowcast_signals
  add column source_version text not null default 'legacy-unverified',
  alter column forecast_cases_14d drop not null, alter column forecast_cases_14d drop default,
  alter column forecast_cases_7d drop not null, alter column forecast_cases_7d drop default,
  alter column lag_correlation_r drop not null, alter column lag_correlation_r drop default,
  alter column optimal_lead_days drop not null, alter column optimal_lead_days drop default;
