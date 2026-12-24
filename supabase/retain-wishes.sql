-- Upgrade the original read_recent policy once. Existing rows stay in place.
begin;
alter policy read_recent on public.holiday_messages using (true);
alter policy read_recent on public.holiday_messages rename to read_wishes;
create or replace function holiday_private.check_post()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(844216, 25);
  if exists (
    select from public.holiday_messages
    where name = new.name and created_at > now() - interval '2 seconds'
  ) or (
    select count(*) from public.holiday_messages
    where created_at > now() - interval '5 seconds'
  ) >= 20 then
    raise sqlstate 'PT429' using message = 'Please wait before posting again';
  end if;
  return new;
end;
$$;
commit;
