-- Execute no SQL Editor do projeto Supabase antes de publicar o mural.
begin;

create table if not exists public.zapnick_live_wall (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  url text not null check (char_length(url) <= 2048 and url ~* '^https://[^[:space:]]+$'),
  created_at timestamptz not null default now()
);

create index if not exists zapnick_live_wall_created_idx
  on public.zapnick_live_wall (created_at desc, id desc);

alter table public.zapnick_live_wall enable row level security;
revoke all on public.zapnick_live_wall from public, anon, authenticated;
grant select (id, author_id, title, url, created_at) on public.zapnick_live_wall to anon, authenticated;
grant insert (title, url) on public.zapnick_live_wall to authenticated;
grant delete on public.zapnick_live_wall to authenticated;

drop policy if exists "Anyone can view live links" on public.zapnick_live_wall;
create policy "Anyone can view live links"
  on public.zapnick_live_wall for select to anon, authenticated using (true);

drop policy if exists "Users can add their own live links" on public.zapnick_live_wall;
create policy "Users can add their own live links"
  on public.zapnick_live_wall for insert to authenticated
  with check (author_id = (select auth.uid()));

drop policy if exists "Users can remove their own live links" on public.zapnick_live_wall;
create policy "Users can remove their own live links"
  on public.zapnick_live_wall for delete to authenticated
  using (author_id = (select auth.uid()));

commit;
