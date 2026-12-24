-- Run once from the SQL Editor of a dedicated Supabase project.
begin;

create table public.holiday_messages (
  id uuid primary key,
  name text not null check (
    char_length(name) between 1 and 12
    and name ~ '[^[:space:]]' and name !~ '[[:cntrl:]]'
  ),
  text text not null check (
    char_length(text) between 1 and 60
    and text ~ '[^[:space:]]' and text !~ '[[:cntrl:]]'
  ),
  created_at timestamptz not null default clock_timestamp()
);

create index holiday_latest on public.holiday_messages (created_at desc, id desc);
alter table public.holiday_messages enable row level security;
revoke all on public.holiday_messages from public, anon, authenticated;
grant select, insert (id, name, text) on public.holiday_messages to anon;

create policy read_recent on public.holiday_messages for select to anon
  using (created_at > now() - interval '24 hours');
create policy post_message on public.holiday_messages for insert to anon
  with check (created_at between now() and clock_timestamp());

-- Keep maintenance inaccessible to REST callers. No IP or device IDs are recorded.
create schema holiday_private;
revoke all on schema holiday_private from public, anon, authenticated;
create function holiday_private.check_post()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  -- Serialize the small rate-limit check, including multi-row inserts.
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
  delete from public.holiday_messages where created_at <= now() - interval '24 hours';
  return new;
end;
$$;
revoke all on function holiday_private.check_post() from public, anon, authenticated;
create trigger check_holiday_post before insert on public.holiday_messages
  for each row execute function holiday_private.check_post();

commit;
