create table if not exists public.zapnick_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.zapnick_admins enable row level security;
revoke all on public.zapnick_admins from public, anon, authenticated;
grant select on public.zapnick_admins to authenticated;

drop policy if exists "Users can check only their own admin access" on public.zapnick_admins;
create policy "Users can check only their own admin access"
  on public.zapnick_admins for select to authenticated
  using (user_id = (select auth.uid()));

-- In the Supabase SQL Editor, run this separately after replacing the email with
-- the owner account's Supabase Auth email. Never grant INSERT/UPDATE/DELETE to app users.
-- insert into public.zapnick_admins (user_id)
-- select id from auth.users where lower(email) = lower('OWNER_SUPABASE_EMAIL')
-- on conflict (user_id) do nothing;
