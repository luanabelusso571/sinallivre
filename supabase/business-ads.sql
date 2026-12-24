-- Execute after schema.sql, vip.sql and admin.sql in the Supabase SQL Editor.
begin;

create table if not exists public.zapnick_business_ads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  business_name text not null check (char_length(btrim(business_name)) between 2 and 80),
  description text not null check (char_length(btrim(description)) between 10 and 500),
  contact text not null check (char_length(btrim(contact)) between 3 and 120),
  website text not null default '' check (char_length(website) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);

alter table public.zapnick_business_ads enable row level security;
revoke all on public.zapnick_business_ads from public, anon, authenticated;
grant select (id, owner_id, business_name, description, contact, website, status, created_at)
  on public.zapnick_business_ads to authenticated;
grant insert (owner_id, business_name, description, contact, website)
  on public.zapnick_business_ads to authenticated;
grant delete on public.zapnick_business_ads to authenticated;

drop policy if exists "Business ads visible to members, owner and admins" on public.zapnick_business_ads;
create policy "Business ads visible to members, owner and admins"
  on public.zapnick_business_ads for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (status = 'approved' and exists (
      select 1 from public.zapnick_vip_memberships where user_id = (select auth.uid())
    ))
    or exists (select 1 from public.zapnick_admins where user_id = (select auth.uid()))
  );

drop policy if exists "Members submit their own business ads" on public.zapnick_business_ads;
create policy "Members submit their own business ads"
  on public.zapnick_business_ads for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and status = 'pending'
    and (
      exists (select 1 from public.zapnick_vip_memberships where user_id = (select auth.uid()))
      or exists (select 1 from public.zapnick_admins where user_id = (select auth.uid()))
    )
  );

drop policy if exists "Owners and admins remove business ads" on public.zapnick_business_ads;
create policy "Owners and admins remove business ads"
  on public.zapnick_business_ads for delete to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (select 1 from public.zapnick_admins where user_id = (select auth.uid()))
  );

create or replace function public.zapnick_review_business_ad(p_ad_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.zapnick_admins where user_id = auth.uid()
  ) then
    raise exception 'Acesso administrativo não autorizado.' using errcode = '42501';
  end if;
  if p_approve is null then
    raise exception 'Decisão inválida.' using errcode = '22023';
  end if;
  update public.zapnick_business_ads
  set status = case when p_approve then 'approved' else 'rejected' end,
      reviewed_at = now(),
      reviewed_by = auth.uid()
  where id = p_ad_id and status = 'pending';
  if not found then
    raise exception 'Divulgação não encontrada ou já revisada.' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.zapnick_review_business_ad(uuid, boolean) from public, anon, authenticated;
grant execute on function public.zapnick_review_business_ad(uuid, boolean) to authenticated;

commit;
