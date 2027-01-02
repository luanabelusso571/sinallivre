-- Run after schema.sql, admin.sql, and vip-pacotes.sql.
-- Community and group features require active VIP; group messages are E2EE envelopes.
begin;

alter table public.profiles add column if not exists adult_confirmed_at timestamptz;

create or replace function public.zn_is_vip(p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select p.is_vip or p.vip_until > now()
    from public.profiles p where p.id = p_user
  ), false) or exists(
    select 1 from public.zapnick_admins a where a.user_id = p_user
  );
$$;
revoke all on function public.zn_is_vip(uuid) from public, anon, authenticated;
grant execute on function public.zn_is_vip(uuid) to authenticated;

create table if not exists public.zn_communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,48}$'),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  category text not null check (char_length(btrim(category)) between 2 and 40),
  description text not null default '' check (char_length(description) <= 500),
  is_adult boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.zn_community_posts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.zn_communities(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 20000),
  created_at timestamptz not null default now()
);
create index if not exists zn_community_posts_feed on public.zn_community_posts(community_id, created_at desc);

create table if not exists public.zn_community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.zn_community_posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index if not exists zn_community_comments_post on public.zn_community_comments(post_id, created_at);

create table if not exists public.zn_community_likes (
  post_id uuid not null references public.zn_community_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(post_id, user_id)
);

alter table public.zn_communities enable row level security;
alter table public.zn_community_posts enable row level security;
alter table public.zn_community_comments enable row level security;
alter table public.zn_community_likes enable row level security;
revoke all on public.zn_communities, public.zn_community_posts, public.zn_community_comments, public.zn_community_likes from public, anon, authenticated;

insert into public.zn_communities(slug,name,category,description,is_adult) values
 ('amizade','Amizade','Relacionamentos','Conheça pessoas e converse com respeito.',false),
 ('mente-brilhante','Mentes Brilhantes','Estudos e ideias','Perguntas, ideias, aprendizado e projetos.',false),
 ('tecnologia','Tecnologia','Tecnologia','Dúvidas, novidades e criação.',false),
 ('musica-arte','Música e Arte','Cultura','Música, desenho, fotografia e outras artes.',false),
 ('natureza','Natureza e Animais','Natureza','Natureza, animais e cuidado ambiental.',false),
 ('jogos','Jogos','Lazer','Jogos, dicas e partidas.',false),
 ('culinaria','Culinária','Cotidiano','Receitas, técnicas e ideias para cozinhar.',false),
 ('livros','Livros e Histórias','Cultura','Leituras, resenhas e escrita.',false),
 ('autismo-neurodiversidade','Autismo e Neurodiversidade','Neurodiversidade','Convivência, experiências e interesses. Espaço de apoio e interação, não substitui orientação profissional.',false),
 ('alienigenas-vida-extraterrestre','Alienígenas e Vida Extraterrestre','Ciência e ficção','Hipóteses, astronomia, ficção científica e conversas respeitosas.',false),
 ('hiperfocos-interesses','Hiperfocos e Interesses','Interesses e hiperfocos','Compartilhe interesses intensos, projetos, descobertas e dicas.',false),
 ('ajuda','Ajuda e Conversa','Comunidade','Peça ajuda e compartilhe experiências sem dados sensíveis.',false),
 ('namoro-18','Namoro e Relacionamentos 18+','Relacionamentos','Espaço para adultos. Não compartilhe dados pessoais nem dinheiro.',true)
on conflict(slug) do update set name=excluded.name, category=excluded.category,
  description=excluded.description, is_adult=excluded.is_adult;

create or replace function public.zn_confirm_adult()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Entre na conta para confirmar.' using errcode='42501'; end if;
  update public.profiles set adult_confirmed_at=now() where id=auth.uid();
  if not found then raise exception 'Perfil não encontrado.'; end if;
end;
$$;

create or replace function public.zn_list_communities(p_show_adult boolean default false)
returns table(id uuid, slug text, name text, category text, description text, is_adult boolean, post_count bigint)
language sql stable security definer set search_path = ''
as $$
  select c.id,c.slug,c.name,c.category,c.description,c.is_adult,count(p.id)
  from public.zn_communities c
  left join public.zn_community_posts p on p.community_id=c.id
  where auth.uid() is not null and public.zn_is_vip(auth.uid()) and (not c.is_adult or (
    p_show_adult and auth.uid() is not null
    and exists(select 1 from public.profiles u where u.id=auth.uid() and u.adult_confirmed_at is not null)
  ))
  group by c.id
  order by c.is_adult,c.category,c.name
  limit 100;
$$;

create or replace function public.zn_community_feed(p_community_id uuid, p_show_adult boolean default false)
returns table(id uuid, community_id uuid, title text, body text, author_id uuid, nickname text,
  created_at timestamptz, likes bigint, comments bigint, liked_by_me boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.zn_is_vip(auth.uid()) or
    not exists(select 1 from public.zn_communities c where c.id=p_community_id and (
    not c.is_adult or (p_show_adult and auth.uid() is not null and
      exists(select 1 from public.profiles u where u.id=auth.uid() and u.adult_confirmed_at is not null))
  )) then raise exception 'Comunidade não encontrada ou exige VIP.' using errcode='P0002'; end if;
  return query
    select p.id,p.community_id,p.title,p.body,p.author_id,coalesce(u.nickname,'membro'),
      p.created_at,
      (select count(*) from public.zn_community_likes l where l.post_id=p.id),
      (select count(*) from public.zn_community_comments c where c.post_id=p.id),
      auth.uid() is not null and exists(select 1 from public.zn_community_likes l where l.post_id=p.id and l.user_id=auth.uid())
    from public.zn_community_posts p
    left join public.profiles u on u.id=p.author_id
    where p.community_id=p_community_id
    order by p.created_at desc,p.id desc limit 100;
end;
$$;

create or replace function public.zn_community_comments(p_post_id uuid, p_show_adult boolean default false)
returns table(id uuid, body text, author_id uuid, nickname text, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.zn_is_vip(auth.uid()) or
    not exists(select 1 from public.zn_community_posts p join public.zn_communities c on c.id=p.community_id
    where p.id=p_post_id and (not c.is_adult or (p_show_adult and auth.uid() is not null and
      exists(select 1 from public.profiles u where u.id=auth.uid() and u.adult_confirmed_at is not null)))
  ) then raise exception 'Publicação não encontrada ou exige VIP.' using errcode='P0002'; end if;
  return query select c.id,c.body,c.author_id,coalesce(u.nickname,'membro'),c.created_at
    from public.zn_community_comments c left join public.profiles u on u.id=c.author_id
    where c.post_id=p_post_id order by c.created_at,c.id limit 200;
end;
$$;

create or replace function public.zn_create_community_post(p_community_id uuid,p_title text,p_body text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare new_id uuid;
begin
  if auth.uid() is null or not public.zn_is_vip(auth.uid()) then
    raise exception 'Publicar exige VIP ativo.' using errcode='42501';
  end if;
  if p_title is null or char_length(btrim(p_title)) not between 2 and 160
    or p_body is null or char_length(btrim(p_body)) not between 1 and 20000 then
    raise exception 'Título (2–160) e texto (até 20.000 caracteres) são obrigatórios.' using errcode='22023';
  end if;
  if not exists(select 1 from public.zn_communities c where c.id=p_community_id and (
    not c.is_adult or exists(select 1 from public.profiles u where u.id=auth.uid() and u.adult_confirmed_at is not null)
  )) then raise exception 'Comunidade não encontrada.' using errcode='P0002'; end if;
  insert into public.zn_community_posts(community_id,author_id,title,body)
    values(p_community_id,auth.uid(),btrim(p_title),btrim(p_body)) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.zn_comment_community_post(p_post_id uuid,p_body text,p_show_adult boolean default false)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare new_id uuid;
begin
  if auth.uid() is null or not public.zn_is_vip(auth.uid()) then
    raise exception 'Comentar exige VIP ativo.' using errcode='42501';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 5000 then
    raise exception 'O comentário deve ter de 1 a 5.000 caracteres.' using errcode='22023';
  end if;
  if not exists(select 1 from public.zn_community_posts p join public.zn_communities c on c.id=p.community_id
    where p.id=p_post_id and (not c.is_adult or (p_show_adult and
      exists(select 1 from public.profiles u where u.id=auth.uid() and u.adult_confirmed_at is not null)))
  ) then raise exception 'Publicação não encontrada.' using errcode='P0002'; end if;
  insert into public.zn_community_comments(post_id,author_id,body)
    values(p_post_id,auth.uid(),btrim(p_body)) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.zn_toggle_community_like(p_post_id uuid,p_show_adult boolean default false)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.zn_is_vip(auth.uid()) then raise exception 'Curtir exige VIP ativo.' using errcode='42501'; end if;
  if not exists(select 1 from public.zn_community_posts p join public.zn_communities c on c.id=p.community_id
    where p.id=p_post_id and (not c.is_adult or (p_show_adult and
      exists(select 1 from public.profiles u where u.id=auth.uid() and u.adult_confirmed_at is not null)))
  ) then raise exception 'Publicação não encontrada.' using errcode='P0002'; end if;
  delete from public.zn_community_likes where post_id=p_post_id and user_id=auth.uid();
  if found then return false; end if;
  insert into public.zn_community_likes(post_id,user_id) values(p_post_id,auth.uid()) on conflict do nothing;
  return true;
end;
$$;

-- Public/ private group chats. Messages contain only the app's encrypted envelope.
create table if not exists public.zn_chat_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check(char_length(btrim(name)) between 2 and 80),
  category text not null check(char_length(btrim(category)) between 2 and 40),
  is_public boolean not null default true,
  is_adult boolean not null default false,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.zn_chat_group_members (
  group_id uuid not null references public.zn_chat_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(group_id,user_id)
);
create table if not exists public.zn_chat_group_invites (
  group_id uuid not null references public.zn_chat_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key(group_id,user_id)
);
create table if not exists public.zn_e2ee_identities (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  public_key jsonb not null,
  key_backup jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.zn_chat_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.zn_chat_groups(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  ciphertext jsonb not null constraint zn_chat_group_messages_e2ee_v2
    check(octet_length(ciphertext::text)<=2097152 and ciphertext->>'v' is not distinct from '2'),
  created_at timestamptz not null default now()
);
create index if not exists zn_chat_group_messages_time on public.zn_chat_group_messages(group_id,created_at,id);
do $$
begin
  if not exists(select 1 from pg_constraint
    where conname='zn_chat_group_messages_e2ee_v2'
      and conrelid='public.zn_chat_group_messages'::regclass) then
    alter table public.zn_chat_group_messages
      add constraint zn_chat_group_messages_e2ee_v2
        check(ciphertext->>'v' is not distinct from '2') not valid;
  end if;
end $$;

alter table public.zn_chat_groups enable row level security;
alter table public.zn_chat_groups alter column owner_id drop not null;
alter table public.zn_chat_group_members enable row level security;
alter table public.zn_chat_group_invites enable row level security;
alter table public.zn_chat_group_messages enable row level security;
alter table public.zn_e2ee_identities enable row level security;
revoke all on public.zn_chat_groups,public.zn_chat_group_members,public.zn_chat_group_invites,public.zn_chat_group_messages from public,anon,authenticated;
revoke all on public.zn_e2ee_identities from public,anon,authenticated;
grant select on public.zn_chat_group_messages to authenticated;
grant insert(group_id,sender_id,ciphertext) on public.zn_chat_group_messages to authenticated;

create or replace function public.zn_is_chat_group_member(p_group_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and exists(
    select 1 from public.zn_chat_group_members m
    where m.group_id=p_group_id and m.user_id=auth.uid()
  );
$$;
revoke all on function public.zn_is_chat_group_member(uuid) from public,anon,authenticated;
grant execute on function public.zn_is_chat_group_member(uuid) to authenticated;

drop policy if exists "zn group messages read" on public.zn_chat_group_messages;
create policy "zn group messages read" on public.zn_chat_group_messages for select to authenticated
using(public.zn_is_vip(auth.uid()) and public.zn_is_chat_group_member(group_id));
drop policy if exists "zn group messages insert" on public.zn_chat_group_messages;
create policy "zn group messages insert" on public.zn_chat_group_messages for insert to authenticated
with check(sender_id=auth.uid() and public.zn_is_vip(auth.uid()) and public.zn_is_chat_group_member(group_id));

insert into public.zn_chat_groups(name,category,is_public,is_adult,owner_id)
select v.name,v.category,true,v.is_adult,null
from (values
 ('Amizade','Amizade',false),('Mentes Brilhantes','Estudos e ideias',false),
 ('Tecnologia','Tecnologia',false),('Música e Arte','Cultura',false),
 ('Natureza e Animais','Natureza',false),('Jogos','Lazer',false),
 ('Culinária','Cotidiano',false),('Livros e Histórias','Cultura',false),
 ('Autismo e Neurodiversidade','Neurodiversidade',false),
 ('Alienígenas e Vida Extraterrestre','Ciência e ficção',false),
 ('Hiperfocos e Interesses','Interesses e hiperfocos',false),
 ('Namoro e Relacionamentos 18+','Relacionamentos',true)
) as v(name,category,is_adult)
where not exists(select 1 from public.zn_chat_groups g where lower(g.name)=lower(v.name));

drop function if exists public.zn_list_chat_groups(boolean);
create function public.zn_list_chat_groups(p_show_adult boolean default false)
returns table(id uuid,name text,category text,is_public boolean,is_adult boolean,is_member boolean,invited boolean,is_owner boolean)
language sql stable security definer set search_path = ''
as $$
  select g.id,g.name,g.category,g.is_public,g.is_adult,
    exists(select 1 from public.zn_chat_group_members m where m.group_id=g.id and m.user_id=auth.uid()),
    exists(select 1 from public.zn_chat_group_invites i where i.group_id=g.id and i.user_id=auth.uid()),
    g.owner_id=auth.uid()
  from public.zn_chat_groups g
  where auth.uid() is not null and public.zn_is_vip(auth.uid())
    and (not g.is_adult or (p_show_adult and exists(select 1 from public.profiles p where p.id=auth.uid() and p.adult_confirmed_at is not null)))
    and (g.is_public or exists(select 1 from public.zn_chat_group_members m where m.group_id=g.id and m.user_id=auth.uid())
      or exists(select 1 from public.zn_chat_group_invites i where i.group_id=g.id and i.user_id=auth.uid()))
  order by g.is_public desc,g.category,g.name limit 200;
$$;

create or replace function public.zn_create_chat_group(p_name text,p_category text,p_is_public boolean default true,p_is_adult boolean default false)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare new_id uuid;
begin
  if auth.uid() is null or not public.zn_is_vip(auth.uid()) then raise exception 'Criar grupos exige VIP ativo.' using errcode='42501'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 2 and 80
    or p_category is null or char_length(btrim(p_category)) not between 2 and 40 then
    raise exception 'Nome ou categoria inválidos.' using errcode='22023';
  end if;
  if p_is_adult and not exists(select 1 from public.profiles p where p.id=auth.uid() and p.adult_confirmed_at is not null) then
    raise exception 'Confirme que tem 18 anos ou mais.' using errcode='42501';
  end if;
  insert into public.zn_chat_groups(name,category,is_public,is_adult,owner_id)
    values(btrim(p_name),btrim(p_category),coalesce(p_is_public,true),coalesce(p_is_adult,false),auth.uid()) returning id into new_id;
  insert into public.zn_chat_group_members(group_id,user_id) values(new_id,auth.uid());
  return new_id;
end;
$$;

create or replace function public.zn_join_chat_group(p_group_id uuid,p_show_adult boolean default false)
returns void language plpgsql security definer set search_path = ''
as $$
declare requester uuid:=auth.uid();
begin
  if requester is null or not public.zn_is_vip(requester) then raise exception 'Entrar em grupos exige VIP ativo.' using errcode='42501'; end if;
  if not exists(select 1 from public.zn_chat_groups g where g.id=p_group_id and
    (not g.is_adult or (p_show_adult and exists(select 1 from public.profiles p where p.id=requester and p.adult_confirmed_at is not null)))
    and (g.is_public or exists(select 1 from public.zn_chat_group_invites i where i.group_id=g.id and i.user_id=requester)
      or exists(select 1 from public.zn_chat_group_members m where m.group_id=g.id and m.user_id=requester))
  ) then raise exception 'Entrada não autorizada.' using errcode='42501'; end if;
  insert into public.zn_chat_group_members(group_id,user_id) values(p_group_id,requester) on conflict do nothing;
  delete from public.zn_chat_group_invites where group_id=p_group_id and user_id=requester;
end;
$$;

create or replace function public.zn_invite_chat_group_member(p_group_id uuid,p_nickname text)
returns void language plpgsql security definer set search_path = ''
as $$
declare recipient uuid;
begin
  if auth.uid() is null or not public.zn_is_vip(auth.uid())
    or not exists(select 1 from public.zn_chat_groups g where g.id=p_group_id and not g.is_public and g.owner_id=auth.uid()) then
    raise exception 'Somente o criador VIP pode convidar para grupo privado.' using errcode='42501';
  end if;
  select p.id into recipient from public.profiles p where p.nickname=lower(btrim(p_nickname));
  if recipient is null then raise exception 'Nickname não encontrado.' using errcode='22023'; end if;
  insert into public.zn_chat_group_invites(group_id,user_id) values(p_group_id,recipient) on conflict do nothing;
end;
$$;

create or replace function public.zn_get_my_e2ee_identity()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare identity jsonb;
begin
  if auth.uid() is null then raise exception 'Entre na conta.' using errcode='42501'; end if;
  select jsonb_build_object('public_key',i.public_key,'backup',i.key_backup)
    into identity from public.zn_e2ee_identities i where i.user_id=auth.uid();
  return coalesce(identity,jsonb_build_object('public_key',null,'backup',null));
end;
$$;

create or replace function public.zn_save_e2ee_identity(p_public_key jsonb,p_backup jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare saved_id uuid;
begin
  if auth.uid() is null then raise exception 'Entre na conta.' using errcode='42501'; end if;
  if jsonb_typeof(p_public_key) <> 'object'
    or p_public_key->>'kty' <> 'EC' or p_public_key->>'crv' <> 'P-256'
    or p_public_key ? 'd'
    or coalesce(p_public_key->>'x','') !~ '^[A-Za-z0-9_-]{43}$'
    or coalesce(p_public_key->>'y','') !~ '^[A-Za-z0-9_-]{43}$'
    or jsonb_typeof(p_backup) <> 'object'
    or p_backup->>'v' <> '1'
    or coalesce(p_backup->>'salt','') !~ '^[A-Za-z0-9+/]{22}==$'
    or coalesce(p_backup->>'iv','') !~ '^[A-Za-z0-9+/]{16}$'
    or char_length(coalesce(p_backup->>'ciphertext','')) not between 100 and 4096 then
    raise exception 'Backup E2EE inválido.' using errcode='22023';
  end if;
  insert into public.zn_e2ee_identities(user_id,public_key,key_backup)
    values(auth.uid(),p_public_key,p_backup)
    on conflict(user_id) do update
      set key_backup=excluded.key_backup,updated_at=now()
      where public.zn_e2ee_identities.public_key=excluded.public_key
    returning user_id into saved_id;
  if saved_id is null then
    raise exception 'A identidade E2EE existente não pode ser substituída automaticamente.' using errcode='42501';
  end if;
end;
$$;

create or replace function public.zn_list_chat_group_e2ee_keys(p_group_id uuid)
returns table(user_id uuid,public_key jsonb)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.zn_is_vip(auth.uid()) or
    not exists(select 1 from public.zn_chat_group_members m
      where m.group_id=p_group_id and m.user_id=auth.uid()) then
    raise exception 'Acesso ao grupo não autorizado.' using errcode='42501';
  end if;
  if exists(select 1 from public.zn_chat_group_members m
    left join public.zn_e2ee_identities i on i.user_id=m.user_id
    where m.group_id=p_group_id and i.user_id is null) then
    raise exception 'Cada participante precisa entrar uma vez para ativar a criptografia do grupo.' using errcode='55000';
  end if;
  return query
    select m.user_id,i.public_key
    from public.zn_chat_group_members m
    join public.zn_e2ee_identities i on i.user_id=m.user_id
    where m.group_id=p_group_id
    order by m.user_id;
end;
$$;

do $$
declare fn text;
begin
  foreach fn in array array[
    'zn_confirm_adult()','zn_list_communities(boolean)','zn_community_feed(uuid,boolean)',
    'zn_community_comments(uuid,boolean)','zn_create_community_post(uuid,text,text)',
    'zn_comment_community_post(uuid,text,boolean)','zn_toggle_community_like(uuid,boolean)',
    'zn_list_chat_groups(boolean)','zn_create_chat_group(text,text,boolean,boolean)',
    'zn_join_chat_group(uuid,boolean)','zn_invite_chat_group_member(uuid,text)',
    'zn_get_my_e2ee_identity()','zn_save_e2ee_identity(jsonb,jsonb)',
    'zn_list_chat_group_e2ee_keys(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated',fn);
  end loop;
end $$;
grant execute on function public.zn_list_communities(boolean) to authenticated;
grant execute on function public.zn_community_feed(uuid,boolean) to authenticated;
grant execute on function public.zn_community_comments(uuid,boolean) to authenticated;
grant execute on function public.zn_confirm_adult() to authenticated;
grant execute on function public.zn_create_community_post(uuid,text,text) to authenticated;
grant execute on function public.zn_comment_community_post(uuid,text,boolean) to authenticated;
grant execute on function public.zn_toggle_community_like(uuid,boolean) to authenticated;
grant execute on function public.zn_list_chat_groups(boolean) to authenticated;
grant execute on function public.zn_create_chat_group(text,text,boolean,boolean) to authenticated;
grant execute on function public.zn_join_chat_group(uuid,boolean) to authenticated;
grant execute on function public.zn_invite_chat_group_member(uuid,text) to authenticated;
grant execute on function public.zn_get_my_e2ee_identity() to authenticated;
grant execute on function public.zn_save_e2ee_identity(jsonb,jsonb) to authenticated;
grant execute on function public.zn_list_chat_group_e2ee_keys(uuid) to authenticated;

commit;
