-- AİT TeamHub veritabanı şeması
-- Supabase Dashboard > SQL Editor bölümünde tamamını çalıştırın.
-- Yeni kayıtlar varsayılan olarak pending durumundadır. Yönetici onayı gerekir.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  role text not null default 'member' check (role in ('admin','member')),
  status text not null default 'pending' check (status in ('pending','active')),
  created_at timestamptz not null default now()
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'Genel',
  content text not null,
  author_id uuid not null references public.profiles(id),
  author_email text,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  assignee text,
  due_date date,
  completed boolean not null default false,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  event_date date not null,
  description text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  author_id uuid not null references public.profiles(id),
  author_email text,
  created_at timestamptz not null default now()
);

-- Yeni auth kullanıcısı oluşunca bekleyen profil kaydı aç.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- RLS politikalarında kullanılacak yardımcı fonksiyonlar.
create or replace function public.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and status = 'active'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and status = 'active' and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.notes enable row level security;
alter table public.tasks enable row level security;
alter table public.events enable row level security;
alter table public.announcements enable row level security;

-- Profiller: kullanıcı kendi profilini görebilir; aktif yöneticiler tüm profilleri görebilir.
drop policy if exists "profile read own or admin" on public.profiles;
create policy "profile read own or admin" on public.profiles
for select to authenticated
using (id = (select auth.uid()) or public.is_admin());

drop policy if exists "admin update profiles" on public.profiles;
create policy "admin update profiles" on public.profiles
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

-- Ortak içerik: sadece aktif üyeler okuyabilir; aktif üyeler ekleyip güncelleyip silebilir.
do $$
declare t text;
begin
  foreach t in array array['notes','tasks','events','announcements'] loop
    execute format('drop policy if exists "active members read %I" on public.%I', t, t);
    execute format('create policy "active members read %I" on public.%I for select to authenticated using (public.is_active_member())', t, t);

    execute format('drop policy if exists "active members insert %I" on public.%I', t, t);
    execute format('create policy "active members insert %I" on public.%I for insert to authenticated with check (public.is_active_member())', t, t);

    execute format('drop policy if exists "active members update %I" on public.%I', t, t);
    execute format('create policy "active members update %I" on public.%I for update to authenticated using (public.is_active_member()) with check (public.is_active_member())', t, t);

    execute format('drop policy if exists "active members delete %I" on public.%I', t, t);
    execute format('create policy "active members delete %I" on public.%I for delete to authenticated using (public.is_active_member())', t, t);
  end loop;
end $$;

-- İlk yöneticiyi oluşturma:
-- 1) Önce uygulamadan kendi hesabını oluştur.
-- 2) Supabase > Authentication > Users bölümünden hesabının UUID değerini kopyala.
-- 3) Aşağıdaki sorguda UUID'yi değiştirip SQL Editor'de çalıştır.
-- update public.profiles set role='admin', status='active' where id='BURAYA-USER-UUID';
--
-- Sonraki üyeleri uygulamadaki Üye Yönetimi sayfasından onaylayabilirsin.
