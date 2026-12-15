-- Historical timestamps may represent either onset or reporting. Do not infer onset.
alter table public.hanta_cases add column onset_date date;
comment on column public.hanta_cases.onset_date is 'Optional event date supplied at intake. Null for unknown or legacy records.';
