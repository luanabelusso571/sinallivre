-- Planos VIP, VIP Lite (semi-*) e vitalício, liberados pelo Mercado Pago.
-- Execute no Supabase: SQL Editor > New query > Run (pode repetir sem problema).

-- Também inicializa os campos mínimos de perfil em um projeto de testes novo.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null unique,
  is_vip boolean not null default false,
  vip_until timestamptz,
  semi_until timestamptz
);
alter table public.profiles add column if not exists is_vip boolean not null default false;
alter table public.profiles add column if not exists vip_until timestamptz;
alter table public.profiles add column if not exists semi_until timestamptz;
alter table public.profiles enable row level security;

-- O usuário só pode gravar o próprio apelido, nunca o VIP.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, nickname), update (id, nickname) on public.profiles to authenticated;

drop policy if exists "zapnick_profiles_read" on public.profiles;
create policy "zapnick_profiles_read" on public.profiles for select to authenticated using (true);
drop policy if exists "zapnick_profiles_insert_own" on public.profiles;
create policy "zapnick_profiles_insert_own" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
drop policy if exists "zapnick_profiles_update_own" on public.profiles;
create policy "zapnick_profiles_update_own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Liberação automática: só a função do servidor pode executar.
create table if not exists public.zapnick_mp_payments (
  payment_id text primary key,
  user_id uuid not null,
  plan text not null,
  created_at timestamptz not null default now()
);
alter table public.zapnick_mp_payments enable row level security;
revoke all on public.zapnick_mp_payments from anon, authenticated;

create or replace function public.zapnick_apply_mp_payment(p_payment_id text, p_user uuid, p_plan text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  duration interval;
begin
  insert into public.zapnick_mp_payments (payment_id, user_id, plan)
  values (p_payment_id, p_user, p_plan)
  on conflict (payment_id) do nothing;
  if not found then
    return; -- aviso repetido
  end if;

  if p_plan = 'lifetime' then
    update public.profiles set is_vip = true where id = p_user;
  else
    duration := make_interval(months => split_part(p_plan, '-', 2)::int);
    update public.profiles
       set vip_until = case when p_plan like 'vip-%'
             then greatest(coalesce(vip_until, now()), now()) + duration else vip_until end,
           semi_until = case when p_plan like 'semi-%'
             then greatest(coalesce(semi_until, now()), now()) + duration else semi_until end
     where id = p_user;
  end if;
  if not found then
    raise exception 'Perfil do pagador não encontrado.';
  end if;
end;
$$;

revoke all on function public.zapnick_apply_mp_payment(text, uuid, text) from public, anon, authenticated;
grant execute on function public.zapnick_apply_mp_payment(text, uuid, text) to service_role;
