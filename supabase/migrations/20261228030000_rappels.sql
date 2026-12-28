-- Reminder service: which iPhone to notify, and when. No name, exercise or health information is stored here.
-- Everything is closed to the public API: only the `rappels` function and the scheduler touch these tables.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  times text[] not null default '{}',
  enabled boolean[] not null default '{}',
  days int[] not null default '{}',
  tz text not null,
  done_date date,
  done_slots int[] not null default '{}',
  updated_at timestamptz not null default now(),
  constraint times_valid check (cardinality(times) between 0 and 6 and cardinality(times) = cardinality(enabled)),
  constraint days_valid check (days <@ array[0,1,2,3,4,5,6])
);

-- One row per reminder sent: the primary key is what prevents sending the same one twice.
create table public.sent (
  device_id uuid not null references public.devices(id) on delete cascade,
  local_date date not null,
  slot int not null,
  sent_at timestamptz not null default now(),
  primary key (device_id, local_date, slot)
);

create table public.config (
  only_row boolean primary key default true check (only_row),
  cron_secret text not null,
  vapid_public text,
  vapid_private text
);
insert into public.config (cron_secret) values (encode(extensions.gen_random_bytes(32), 'hex'));

alter table public.devices enable row level security;
alter table public.sent enable row level security;
alter table public.config enable row level security;
revoke all on public.devices, public.sent, public.config from anon, authenticated;

-- A wrong time or time zone must be refused here: it would break the reminders of every device below.
create function public.check_device() returns trigger language plpgsql set search_path = '' as $$
declare t text;
begin
  perform now() at time zone new.tz;
  foreach t in array new.times loop
    if t !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'invalid time'; end if;
  end loop;
  return new;
end $$;
create trigger check_device before insert or update on public.devices for each row execute function public.check_device();

-- Reminders to send now. The 10 minutes let a failed send be tried again.
create function public.due_reminders(p_now timestamptz default now())
returns table (device_id uuid, slot int, at_time text, local_date date)
language sql stable set search_path = '' as $$
  select d.id, (s.n - 1)::int, s.t, l.at::date
  from public.devices d
  cross join lateral (select p_now at time zone d.tz as at) l
  cross join lateral unnest(d.times) with ordinality s(t, n)
  where d.enabled[s.n]
    and extract(dow from l.at)::int = any (d.days)
    and l.at >= l.at::date + s.t::time
    and l.at < l.at::date + s.t::time + interval '10 minutes'
    and not (d.done_date is not distinct from l.at::date and (s.n - 1) = any (d.done_slots))
    and not exists (select 1 from public.sent x where x.device_id = d.id and x.local_date = l.at::date and x.slot = s.n - 1)
$$;
revoke execute on function public.due_reminders(timestamptz) from public, anon, authenticated;
revoke execute on function public.check_device() from public, anon, authenticated;
grant execute on function public.due_reminders(timestamptz) to service_role;

-- Every minute; the function is called only when there is something to send.
select cron.schedule('rappels', '* * * * *', $$
  select net.http_post(
    url := 'https://wvaydecfwdnyebafpmub.supabase.co/functions/v1/rappels',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', c.cron_secret),
    body := '{"action":"tick"}'::jsonb,
    timeout_milliseconds := 20000)
  from public.config c
  where exists (select 1 from public.due_reminders())
$$);
select cron.schedule('rappels-menage', '17 4 * * *', $$ delete from public.sent where sent_at < now() - interval '7 days' $$);
