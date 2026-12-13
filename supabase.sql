-- ЗдайВчасно: схема бази даних для Supabase.
-- Запуск: Supabase → SQL Editor → New query → вставити весь файл → Run.

-- 1) Профілі користувачів: ім'я, прізвище, Telegram username
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  first_name  text not null,
  last_name   text not null,
  telegram    text not null unique,
  created_at  timestamptz not null default now()
);

-- 2) Роботи користувача: назва — дедлайн (+ предмет, тип, пріоритет, бали, нотатки)
create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (length(btrim(name)) > 0),
  subject     text not null default '',
  type        text not null default 'Лабораторна' check (type in ('Лабораторна', 'Практична', 'Інше')),
  due_date    date not null,
  due_time    text not null default '23:59',
  status      text not null default 'В процесі' check (status in ('В процесі', 'Виконано')),
  priority    text not null default 'Середній' check (priority in ('Низький', 'Середній', 'Високий')),
  score       numeric check (score >= 0),
  max_score   numeric check (max_score > 0),
  notes       text not null default '',
  created_at  timestamptz not null default now(),
  check (score is null or max_score is null or score <= max_score)
);
create index if not exists tasks_user_idx on public.tasks (user_id);

-- 3) Профіль створюється автоматично при реєстрації (дані беруться з метаданих signUp)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, first_name, last_name, telegram)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'first_name', ''),
    coalesce(new.raw_user_meta_data->>'last_name', ''),
    coalesce(new.raw_user_meta_data->>'telegram', '')
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4) Захист: кожен бачить і змінює ТІЛЬКИ свої дані (Row Level Security)
alter table public.profiles enable row level security;
alter table public.tasks    enable row level security;

drop policy if exists "profiles: читати свій"  on public.profiles;
drop policy if exists "profiles: змінити свій" on public.profiles;
drop policy if exists "profiles: створити свій" on public.profiles;
drop policy if exists "tasks: свої роботи"     on public.tasks;

create policy "profiles: читати свій"  on public.profiles for select using (id = auth.uid());
create policy "profiles: змінити свій" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles: створити свій" on public.profiles for insert with check (id = auth.uid());
create policy "tasks: свої роботи"     on public.tasks    for all    using (user_id = auth.uid()) with check (user_id = auth.uid());


-- =====================================================================
-- Telegram-бот і синхронізація сайту з ботом (можна запускати повторно)
-- =====================================================================

-- 5) Нагадування для роботи: за скільки днів до дедлайну (0 = у день дедлайну, NULL = не нагадувати)
alter table public.tasks add column if not exists remind_days smallint check (remind_days between 0 and 30);

-- 6) Прив'язка акаунта до Telegram-чату. Клієнт може лише ЧИТАТИ свій рядок;
--    змінюють його тільки функції нижче та бот (через service_role).
create table if not exists public.telegram_links (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  chat_id       bigint unique,
  link_code     text unique,
  link_expires  timestamptz
);
alter table public.telegram_links enable row level security;
drop policy if exists "telegram_links: читати свій" on public.telegram_links;
create policy "telegram_links: читати свій" on public.telegram_links for select using (user_id = auth.uid());

-- 7) Журнал надісланих нагадувань, щоб бот не дублював повідомлення (доступний лише боту)
create table if not exists public.reminders_sent (
  task_id  uuid not null references public.tasks(id) on delete cascade,
  kind     text not null check (kind in ('lead', 'due')),
  sent_at  timestamptz not null default now(),
  primary key (task_id, kind)
);
alter table public.reminders_sent enable row level security;

-- Якщо змінили дедлайн або «нагадати за» — нагадування плануються заново
create or replace function public.reset_reminders()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.reminders_sent where task_id = new.id;
  return new;
end $$;

drop trigger if exists tasks_reset_reminders on public.tasks;
create trigger tasks_reset_reminders
  after update of due_date, remind_days on public.tasks
  for each row
  when (old.due_date is distinct from new.due_date or old.remind_days is distinct from new.remind_days)
  execute function public.reset_reminders();

-- 8) Одноразовий код для підключення бота (дійсний 15 хв). Викликається з сайту.
create or replace function public.create_link_code()
returns text language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  code := replace(gen_random_uuid()::text, '-', '');
  insert into public.telegram_links (user_id, link_code, link_expires)
  values (auth.uid(), code, now() + interval '15 minutes')
  on conflict (user_id) do update set link_code = excluded.link_code, link_expires = excluded.link_expires;
  return code;
end $$;

-- Відключення бота з сайту
create or replace function public.unlink_telegram()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  update public.telegram_links set chat_id = null, link_code = null, link_expires = null where user_id = auth.uid();
end $$;

revoke all on function public.create_link_code() from public, anon;
revoke all on function public.unlink_telegram() from public, anon;
grant execute on function public.create_link_code() to authenticated;
grant execute on function public.unlink_telegram() to authenticated;

-- 9) Realtime: сайт миттєво бачить зміни, зроблені ботом (і навпаки через базу)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tasks') then
    alter publication supabase_realtime add table public.tasks;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'telegram_links') then
    alter publication supabase_realtime add table public.telegram_links;
  end if;
end $$;


-- =====================================================================
-- 10) Права доступу до таблиць для Data API.
--     У нових проєктах Supabase таблиці, створені в SQL Editor, можуть не отримувати їх автоматично
--     (тоді помилка «permission denied for table»). Захист даних усе одно забезпечує RLS вище.
-- =====================================================================
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on public.profiles       to authenticated;
grant select, insert, update, delete on public.tasks          to authenticated;
grant select                         on public.telegram_links to authenticated;

-- Бот працює з service_role
grant all on public.profiles, public.tasks, public.telegram_links, public.reminders_sent to service_role;