-- Execute after schema.sql, vip.sql, and admin.sql in the Supabase SQL Editor.
begin;

create table if not exists public.zapnick_payment_settings (
  id smallint primary key default 1 check (id = 1),
  pix_key text not null default '',
  cash_instructions text not null default 'Informe um telefone ou e-mail para combinarmos o pagamento em dinheiro. O acesso é liberado após a confirmação.',
  updated_at timestamptz not null default now()
);

insert into public.zapnick_payment_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.zapnick_payment_settings enable row level security;
revoke all on public.zapnick_payment_settings from public, anon, authenticated;
grant select (pix_key, cash_instructions) on public.zapnick_payment_settings to authenticated;

drop policy if exists "Authenticated users can view payment instructions" on public.zapnick_payment_settings;
create policy "Authenticated users can view payment instructions"
  on public.zapnick_payment_settings for select to authenticated
  using (true);

create table if not exists public.zapnick_payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  method text not null check (method in ('pix', 'cash')),
  amount_cents integer not null check (amount_cents = 2990),
  contact_reference text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  constraint zapnick_payment_contact_reference_valid check (
    char_length(contact_reference) between 3 and 160
    or (status in ('approved', 'rejected') and contact_reference = '')
  )
);

create unique index if not exists zapnick_one_pending_payment_per_user
  on public.zapnick_payment_requests (user_id)
  where status = 'pending';

alter table public.zapnick_payment_requests enable row level security;
revoke all on public.zapnick_payment_requests from public, anon, authenticated;
grant select (id, user_id, method, amount_cents, contact_reference, status, created_at)
  on public.zapnick_payment_requests to authenticated;

drop policy if exists "Users and admins can view payment requests" on public.zapnick_payment_requests;
create policy "Users and admins can view payment requests"
  on public.zapnick_payment_requests for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.zapnick_admins
      where user_id = (select auth.uid())
    )
  );

create or replace function public.zapnick_save_payment_settings(
  p_pix_key text,
  p_cash_instructions text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.zapnick_admins where user_id = auth.uid()
  ) then
    raise exception 'Acesso administrativo não autorizado.' using errcode = '42501';
  end if;
  if p_pix_key is null or char_length(p_pix_key) > 200 or
     p_cash_instructions is null or char_length(trim(p_cash_instructions)) not between 3 and 500 then
    raise exception 'Configuração de pagamento inválida.' using errcode = '22023';
  end if;

  insert into public.zapnick_payment_settings (id, pix_key, cash_instructions, updated_at)
  values (1, trim(p_pix_key), trim(p_cash_instructions), now())
  on conflict (id) do update
    set pix_key = excluded.pix_key,
        cash_instructions = excluded.cash_instructions,
        updated_at = excluded.updated_at;
end;
$$;

create or replace function public.zapnick_request_payment(
  p_method text,
  p_contact_reference text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  request_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para solicitar o acesso.' using errcode = '42501';
  end if;
  if p_method is null or p_method not in ('pix', 'cash') or p_contact_reference is null or
     char_length(trim(p_contact_reference)) not between 3 and 160 then
    raise exception 'Forma de pagamento ou contato inválido.' using errcode = '22023';
  end if;
  if p_method = 'pix' and not exists (
    select 1 from public.zapnick_payment_settings
    where id = 1 and char_length(trim(pix_key)) > 0
  ) then
    raise exception 'O Pix ainda não foi configurado. Escolha dinheiro ou tente mais tarde.' using errcode = '22023';
  end if;

  insert into public.zapnick_payment_requests (
    user_id, method, amount_cents, contact_reference
  )
  values (auth.uid(), p_method, 2990, trim(p_contact_reference))
  on conflict (user_id) where status = 'pending'
  do update set
    method = excluded.method,
    contact_reference = excluded.contact_reference
  returning id into request_id;

  return request_id;
end;
$$;

create or replace function public.zapnick_approve_payment_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  payment_request public.zapnick_payment_requests%rowtype;
begin
  if auth.uid() is null or not exists (
    select 1 from public.zapnick_admins where user_id = auth.uid()
  ) then
    raise exception 'Acesso administrativo não autorizado.' using errcode = '42501';
  end if;

  select * into payment_request
  from public.zapnick_payment_requests
  where id = p_request_id
  for update;
  if not found or payment_request.status <> 'pending' then
    raise exception 'Pedido não encontrado ou já revisado.' using errcode = '22023';
  end if;

  insert into public.zapnick_vip_memberships (user_id)
  values (payment_request.user_id)
  on conflict (user_id) do nothing;

  update public.zapnick_payment_requests
  set status = 'approved',
      contact_reference = '',
      reviewed_at = now(),
      reviewed_by = auth.uid()
  where id = p_request_id;
end;
$$;

create or replace function public.zapnick_reject_payment_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.zapnick_admins where user_id = auth.uid()
  ) then
    raise exception 'Acesso administrativo não autorizado.' using errcode = '42501';
  end if;

  update public.zapnick_payment_requests
  set status = 'rejected',
      contact_reference = '',
      reviewed_at = now(),
      reviewed_by = auth.uid()
  where id = p_request_id and status = 'pending';
  if not found then
    raise exception 'Pedido não encontrado ou já revisado.' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.zapnick_save_payment_settings(text, text) from public, anon;
revoke all on function public.zapnick_request_payment(text, text) from public, anon;
revoke all on function public.zapnick_approve_payment_request(uuid) from public, anon;
revoke all on function public.zapnick_reject_payment_request(uuid) from public, anon;
grant execute on function public.zapnick_save_payment_settings(text, text) to authenticated;
grant execute on function public.zapnick_request_payment(text, text) to authenticated;
grant execute on function public.zapnick_approve_payment_request(uuid) to authenticated;
grant execute on function public.zapnick_reject_payment_request(uuid) to authenticated;

commit;
