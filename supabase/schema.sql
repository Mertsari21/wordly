-- Wordly PostgreSQL / Supabase Schema
-- Kullanıcı bazlı veri izolasyonu için Row Level Security (RLS) kuralları ve indeksler içerir.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Öğrenci',
  email text not null default '',
  daily_goal integer not null default 15 check (daily_goal >= 1 and daily_goal <= 200),
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  color text not null default '#0D9488',
  created_at timestamptz not null default now()
);

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null default '#0D9488',
  created_at timestamptz not null default now()
);

create table if not exists public.words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  english text not null,
  turkish text not null,
  word_type text not null default 'Other',
  example_en text not null default '',
  example_tr text not null default '',
  note text not null default '',
  category_id uuid references public.categories(id) on delete set null,
  status text not null default 'new' check (status in ('new', 'learning', 'learned')),
  repetitions integer not null default 0,
  ease_factor numeric(4,2) not null default 2.50,
  interval_days integer not null default 0,
  next_review_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  unknown_count integer not null default 0,
  hard_count integer not null default 0,
  known_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.word_tags (
  word_id uuid not null references public.words(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (word_id, tag_id)
);

create table if not exists public.study_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id uuid not null references public.words(id) on delete cascade,
  rating text not null check (rating in ('unknown', 'hard', 'known')),
  studied_at timestamptz not null default now()
);

-- Performans İndeksleri
create index if not exists idx_categories_user_id on public.categories(user_id);
create index if not exists idx_tags_user_id on public.tags(user_id);
create index if not exists idx_words_user_id on public.words(user_id);
create index if not exists idx_words_next_review on public.words(user_id, next_review_at);
create index if not exists idx_word_tags_user_id on public.word_tags(user_id);
create index if not exists idx_study_logs_user_date on public.study_logs(user_id, studied_at desc);

-- Row Level Security (RLS) Aktifleştirme
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.tags enable row level security;
alter table public.words enable row level security;
alter table public.word_tags enable row level security;
alter table public.study_logs enable row level security;

-- Güvenlik Politikaları (Tekrar çalıştırmaya uyumlu)
drop policy if exists "Users manage own profile" on public.profiles;
create policy "Users manage own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Users manage own categories" on public.categories;
create policy "Users manage own categories" on public.categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own tags" on public.tags;
create policy "Users manage own tags" on public.tags
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own words" on public.words;
create policy "Users manage own words" on public.words
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = category_id and c.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users manage own word_tags" on public.word_tags;
create policy "Users manage own word_tags" on public.word_tags
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.words w
      where w.id = word_id and w.user_id = auth.uid()
    )
    and exists (
      select 1 from public.tags t
      where t.id = tag_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "Users manage own study_logs" on public.study_logs;
create policy "Users manage own study_logs" on public.study_logs
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.words w
      where w.id = word_id and w.user_id = auth.uid()
    )
  );
