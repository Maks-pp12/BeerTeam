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
-- 5) Права доступу до таблиць для Data API.
--     У нових проєктах Supabase таблиці, створені в SQL Editor, можуть не отримувати їх автоматично
--     (тоді помилка «permission denied for table»). Захист даних усе одно забезпечує RLS вище.
-- =====================================================================
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on public.profiles       to authenticated;
grant select, insert, update, delete on public.tasks          to authenticated;
