-- Execute after schema.sql in the Supabase SQL Editor.
begin;

create table if not exists public.zapnick_vip_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);

alter table public.zapnick_vip_memberships enable row level security;
revoke all on public.zapnick_vip_memberships from public, anon, authenticated;
grant select (user_id) on public.zapnick_vip_memberships to authenticated;

drop policy if exists "Users can view their own VIP membership" on public.zapnick_vip_memberships;
create policy "Users can view their own VIP membership"
  on public.zapnick_vip_memberships for select to authenticated
  using ((select auth.uid()) = user_id);

commit;
