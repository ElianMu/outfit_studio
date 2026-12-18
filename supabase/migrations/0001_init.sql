-- VESTIAIRE — initial schema
-- Run once in Supabase: Dashboard → SQL Editor → paste this file → Run.
-- Every table is private per user (Row Level Security: user_id = auth.uid()).

create extension if not exists "pgcrypto";
create extension if not exists vector;

-- ───────────────────────── helpers ─────────────────────────
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ───────────────────────── B. 用户知识库 ─────────────────────────
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create table public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  gender text,
  city text,
  latitude double precision,
  longitude double precision,
  timezone text,
  usual_size text,
  currency text default 'USD',
  locale text default 'zh',
  notes text,
  updated_at timestamptz not null default now()
);

create table public.body_measurements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  height_cm numeric,
  weight_kg numeric,
  waist_cm_min numeric,
  waist_cm_max numeric,
  shoe_eu text,
  shoe_us text,
  shoulder_cm numeric,
  inseam_cm numeric,
  other jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.style_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  colors text[] not null default '{}',
  cuts text[] not null default '{}',
  fabrics text[] not null default '{}',
  trousers text[] not null default '{}',
  aesthetics text[] not null default '{}',
  goals text[] not null default '{}',
  avoid text[] not null default '{}',
  -- learned weights for the outfit score (color, proportion, style, material, accessory, context, personal)
  score_weights jsonb not null default '{"color":20,"proportion":20,"style":15,"material":15,"accessory":10,"context":10,"personal":10}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.user_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'preference',   -- preference | fit | avoid | habit | item_note
  content text not null,
  source text not null default 'chat',       -- chat | feedback | manual | profile
  item_id uuid,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ───────────────────────── A. 商品知识库 ─────────────────────────
create table public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'owned',      -- owned | want | ordered | transit | returned | sold | idle
  processing_state text not null default 'ready', -- processing | ready | failed
  category text not null,                    -- second-level key, see src/lib/taxonomy.ts
  category_group text not null,              -- clothing | footwear | jewelry | accessories | bags | fragrance
  custom_tags text[] not null default '{}',
  name text not null,
  brand text,
  series text,
  model text,
  color_main text,                           -- hex
  color_secondary text,
  color_name text,
  size_label text,
  style_tags text[] not null default '{}',
  occasions text[] not null default '{}',
  seasons text[] not null default '{}',
  formality smallint,
  metal text,
  price_amount numeric,
  price_currency text,
  purchase_date date,
  purchase_channel text,
  wear_count integer not null default 0,
  favorite_count integer not null default 0,
  last_worn_on date,
  duplicate_of uuid references public.wardrobe_items(id) on delete set null,
  upload_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.wardrobe_items (user_id, status);

create table public.item_images (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid not null references public.wardrobe_items(id) on delete cascade,
  kind text not null,                        -- original | crop | cutout | onbody | sizechart
  storage_path text not null,
  width integer,
  height integer,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.item_images (item_id);

-- Every analysed attribute with where it came from and how sure we are.
-- source: confirmed (user / label visible) | web | ai | unknown
create table public.item_attributes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid not null references public.wardrobe_items(id) on delete cascade,
  attr_group text not null,                  -- basic | color | material | texture | fit | cut | structure | fabric | style | scene | size | pairing ...
  attr_key text not null,
  value text,
  source text not null default 'ai',
  confidence real,
  note text,
  updated_at timestamptz not null default now(),
  unique (item_id, attr_group, attr_key)
);

create table public.item_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid not null references public.wardrobe_items(id) on delete cascade,
  name text not null,                        -- 衣长 / 肩宽 / 腰围 / 裤长 ...
  value_cm numeric,
  value_text text,
  priority text,                             -- P0..P6 (see README)
  source text not null default 'ai',
  confidence real,
  created_at timestamptz not null default now()
);

create table public.item_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid not null references public.wardrobe_items(id) on delete cascade,
  url text,
  title text,
  kind text not null default 'web',          -- web | screenshot | link | user
  created_at timestamptz not null default now()
);

-- Reserved for Phase 2 (visual similarity search). Needs an image-embedding provider.
create table public.item_embeddings (
  item_id uuid primary key references public.wardrobe_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  model text not null,
  embedding vector(768),
  created_at timestamptz not null default now()
);

create table public.purchase_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid references public.wardrobe_items(id) on delete set null,
  amount numeric,
  currency text,
  purchased_on date,
  channel text,
  order_ref text,
  created_at timestamptz not null default now()
);

create table public.wishlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid references public.wardrobe_items(id) on delete cascade,
  verdict jsonb,                             -- AI shopping report
  created_at timestamptz not null default now()
);

-- Upload queue: one row per photo / screenshot / text / link the user drops in.
create table public.uploads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'image',        -- image | text | link
  storage_path text,
  text_input text,
  default_status text not null default 'owned',
  state text not null default 'queued',      -- queued | processing | done | failed
  error text,
  attempts integer not null default 0,
  result_item_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.uploads (user_id, state);

-- ───────────────────────── C. 穿搭知识库 ─────────────────────────
create table public.outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  style_tags text[] not null default '{}',
  slots jsonb not null default '{}'::jsonb,  -- {slot: item_id}
  scores jsonb not null default '{}'::jsonb, -- {color: 0-100, ...}
  total_score smallint,
  analysis jsonb not null default '{}'::jsonb, -- why, strengths, risks, styling, swaps
  context jsonb not null default '{}'::jsonb,  -- weather, occasion, request
  source text not null default 'ai',         -- ai | manual
  batch_id uuid,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.outfits (user_id, created_at desc);

create table public.outfit_items (
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  item_id uuid not null references public.wardrobe_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  slot text not null,
  primary key (outfit_id, item_id)
);

create table public.outfit_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  outfit_id uuid references public.outfits(id) on delete set null,
  kind text not null,                        -- like | dislike | favorite | unfavorite | wear | swap | delete
  note text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.wear_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  worn_on date not null,
  outfit_id uuid references public.outfits(id) on delete set null,
  item_ids uuid[] not null default '{}',
  comfort smallint,
  rating smallint,
  note text,
  photo_path text,
  planned boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.wear_history (user_id, worn_on desc);

create table public.daily_briefs (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  weather jsonb,
  outfit_ids uuid[] not null default '{}',
  plan text,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table public.inspiration_images (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null,
  analysis jsonb,
  created_at timestamptz not null default now()
);

-- ───────────────────────── 对话 ─────────────────────────
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null,                        -- user | assistant
  content text not null,
  image_paths text[] not null default '{}',
  payload jsonb not null default '{}'::jsonb, -- item_ids, outfit_ids, memories saved
  created_at timestamptz not null default now()
);
create index on public.messages (conversation_id, created_at);

-- ───────────────────────── Phase 3 ─────────────────────────
create table public.travel_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  request text,
  starts_on date,
  ends_on date,
  plan jsonb,
  created_at timestamptz not null default now()
);

create table public.packing_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  travel_plan_id uuid references public.travel_plans(id) on delete cascade,
  item_id uuid references public.wardrobe_items(id) on delete cascade,
  label text,
  packed boolean not null default false
);

-- ───────────────────────── triggers ─────────────────────────
create trigger t_items_upd before update on public.wardrobe_items for each row execute function public.touch_updated_at();
create trigger t_uploads_upd before update on public.uploads for each row execute function public.touch_updated_at();
create trigger t_mem_upd before update on public.user_memories for each row execute function public.touch_updated_at();
create trigger t_prof_upd before update on public.user_profiles for each row execute function public.touch_updated_at();
create trigger t_body_upd before update on public.body_measurements for each row execute function public.touch_updated_at();
create trigger t_pref_upd before update on public.style_preferences for each row execute function public.touch_updated_at();

-- new auth user → users row
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, email) values (new.id, new.email) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ───────────────────────── Row Level Security ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'user_profiles','body_measurements','style_preferences','user_memories','wardrobe_items','item_images',
    'item_attributes','item_measurements','item_sources','item_embeddings','purchase_records','wishlist','uploads',
    'outfits','outfit_items','outfit_feedback','wear_history','daily_briefs','inspiration_images','conversations',
    'messages','travel_plans','packing_lists'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;
alter table public.users enable row level security;
create policy "own row" on public.users for all using (id = auth.uid()) with check (id = auth.uid());

-- ───────────────────────── Storage (private bucket) ─────────────────────────
insert into storage.buckets (id, name, public) values ('wardrobe', 'wardrobe', false) on conflict do nothing;
create policy "own files read"   on storage.objects for select using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own files write"  on storage.objects for insert with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own files update" on storage.objects for update using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own files delete" on storage.objects for delete using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);
