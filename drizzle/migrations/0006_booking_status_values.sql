-- 'scheduled' is shown as "Pendente de confirmação"; new value for client cancellation requests.
alter type public.appointment_status add value if not exists 'cancel_requested';