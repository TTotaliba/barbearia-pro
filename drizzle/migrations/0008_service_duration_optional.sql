-- Booking slots come from each professional's interval; service duration is informational only.
alter table public.services alter column duration_min drop not null;
comment on column public.services.duration_min is 'Optional, informational only. Never used to compute booking slots.';