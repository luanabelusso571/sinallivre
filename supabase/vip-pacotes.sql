-- Pacotes VIP e Semi VIP (1, 3, 6, 12 e 24 meses).
-- Execute uma vez no Supabase: SQL Editor > New query > Run.

alter table public.profiles add column if not exists vip_until timestamptz;
alter table public.profiles add column if not exists semi_until timestamptz;
alter table public.payment_requests add column if not exists plan text not null default 'lifetime';
alter table public.payment_requests drop constraint if exists payment_requests_plan_check;
alter table public.payment_requests add constraint payment_requests_plan_check
  check (plan ~ '^(lifetime|(vip|semi)-(1|3|6|12|24))$');

-- O usuário só pode gravar o próprio apelido, nunca o VIP.
revoke insert, update on public.profiles from anon, authenticated;
grant insert (id, nickname), update (id, nickname) on public.profiles to authenticated;

create or replace function public.zapnick_review_plan(p_request_id text, p_approved boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid;
  chosen text;
  duration interval;
begin
  if not exists (select 1 from public.zapnick_admins where user_id = auth.uid()) then
    raise exception 'Acesso restrito ao ADM.';
  end if;

  update public.payment_requests
     set status = case when p_approved then 'approved' else 'rejected' end
   where id::text = p_request_id and status = 'pending' and plan <> 'lifetime'
  returning user_id, plan into target, chosen;

  if target is null then
    raise exception 'Pedido de pacote pendente não encontrado.';
  end if;

  if p_approved then
    duration := make_interval(months => split_part(chosen, '-', 2)::int);
    update public.profiles
       set vip_until = case when chosen like 'vip-%'
             then greatest(coalesce(vip_until, now()), now()) + duration else vip_until end,
           semi_until = case when chosen like 'semi-%'
             then greatest(coalesce(semi_until, now()), now()) + duration else semi_until end
     where id = target;
    if not found then
      raise exception 'Perfil do pagador não encontrado.';
    end if;
  end if;
end;
$$;

revoke all on function public.zapnick_review_plan(text, boolean) from public, anon;
grant execute on function public.zapnick_review_plan(text, boolean) to authenticated;

-- Liberação automática do Mercado Pago: só a função do servidor pode executar.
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
