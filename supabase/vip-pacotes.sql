-- Pacotes VIP e Semi VIP (1, 3, 6, 12 e 24 meses).
-- Execute uma vez no Supabase: SQL Editor > New query > Run.

alter table public.profiles add column if not exists vip_until timestamptz;
alter table public.profiles add column if not exists semi_until timestamptz;
alter table public.payment_requests add column if not exists plan text not null default 'lifetime';
alter table public.payment_requests drop constraint if exists payment_requests_plan_check;
alter table public.payment_requests add constraint payment_requests_plan_check
  check (plan ~ '^(lifetime|(vip|semi)-(1|3|6|12|24))$');

alter table public.app_settings add column if not exists mp_link text;
alter table public.app_settings add column if not exists paypal_link text;
alter table public.payment_requests drop constraint if exists payment_requests_method_check;
alter table public.payment_requests add constraint payment_requests_method_check
  check (method in ('pix', 'cash', 'mercadopago', 'paypal')) not valid;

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
