-- Run against an isolated PostgreSQL database after the Supabase schema and groups.sql.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values
 ('11111111-1111-4111-8111-111111111111'),
 ('22222222-2222-4222-8222-222222222222'),
 ('33333333-3333-4333-8333-333333333333');
insert into public.zapnick_profiles(id, nickname) values
 ('11111111-1111-4111-8111-111111111111', 'alice'),
 ('22222222-2222-4222-8222-222222222222', 'bruno'),
 ('33333333-3333-4333-8333-333333333333', 'carla');
insert into public.zapnick_friendships(user_low, user_high)
 values ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');
insert into public.zapnick_vip_memberships(user_id) values
 ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');

set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
do $$
begin
  if exists (select 1 from public.zapnick_list_groups()) then raise exception 'Unpaid user listed groups'; end if;
  begin
    perform public.zapnick_join_group('e44ff4cb-24ab-4bdf-b390-65f34ba00001');
    raise exception 'Unpaid user joined a group';
  exception when insufficient_privilege then null; end;
  begin
    perform public.zapnick_create_private_group('Sem acesso');
    raise exception 'Unpaid user created a group';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into public.zapnick_vip_memberships(user_id) values ('33333333-3333-4333-8333-333333333333');
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('test.group_id', public.zapnick_create_private_group('Grupo de teste')::text, true);
insert into public.zapnick_group_messages(group_id, sender_id, ciphertext)
 values (current_setting('test.group_id')::uuid, auth.uid(), '{"version":1,"ciphertext":"cipher"}');
select public.zapnick_invite_group_member(current_setting('test.group_id')::uuid, 'bruno');
do $$
begin
  begin
    perform public.zapnick_leave_group(current_setting('test.group_id')::uuid);
    raise exception 'Owner left their private group';
  exception when invalid_parameter_value then null; end;
end $$;

select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
do $$
begin
  if exists (select 1 from public.zapnick_list_groups() where id = current_setting('test.group_id')::uuid)
    or exists (select 1 from public.zapnick_group_messages where group_id = current_setting('test.group_id')::uuid) then
    raise exception 'Uninvited user can see a private group or its messages';
  end if;
  begin
    perform public.zapnick_join_group(current_setting('test.group_id')::uuid);
    raise exception 'Uninvited user joined private group';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.zapnick_group_messages(group_id, sender_id, ciphertext)
      values (current_setting('test.group_id')::uuid, auth.uid(), '{}');
    raise exception 'Nonmember sent a message';
  exception when insufficient_privilege then null; end;
end $$;
select public.zapnick_join_group('e44ff4cb-24ab-4bdf-b390-65f34ba00001');
insert into public.zapnick_group_messages(group_id, sender_id, ciphertext)
 values ('e44ff4cb-24ab-4bdf-b390-65f34ba00001', auth.uid(), '{"version":1,"ciphertext":"public-cipher"}');

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$
begin
  if not exists (select 1 from public.zapnick_list_groups() where id = current_setting('test.group_id')::uuid and invited and not is_member) then
    raise exception 'Invite not visible';
  end if;
  if exists (select 1 from public.zapnick_group_messages where group_id = current_setting('test.group_id')::uuid) then
    raise exception 'Invitee can read messages before joining';
  end if;
end $$;
select public.zapnick_join_group(current_setting('test.group_id')::uuid);
do $$
begin
  if not exists (select 1 from public.zapnick_group_messages where group_id = current_setting('test.group_id')::uuid) then
    raise exception 'Member cannot read messages';
  end if;
  if not exists (select 1 from public.zapnick_list_groups() where id = current_setting('test.group_id')::uuid and is_member and not invited) then
    raise exception 'Membership or invite state incorrect';
  end if;
  begin
    insert into public.zapnick_group_messages(group_id, sender_id, ciphertext)
      values (current_setting('test.group_id')::uuid, '11111111-1111-4111-8111-111111111111', '{}');
    raise exception 'Member spoofed another sender';
  exception when insufficient_privilege then null; end;
  begin
    perform public.zapnick_invite_group_member(current_setting('test.group_id')::uuid, 'carla');
    raise exception 'Non-owner issued an invite';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
delete from public.zapnick_vip_memberships where user_id = '22222222-2222-4222-8222-222222222222';
set local role authenticated;
do $$
begin
  if exists (select 1 from public.zapnick_group_messages where group_id = current_setting('test.group_id')::uuid) then
    raise exception 'Former paid member can read group messages';
  end if;
  begin
    insert into public.zapnick_group_messages(group_id, sender_id, ciphertext)
      values (current_setting('test.group_id')::uuid, auth.uid(), '{}');
    raise exception 'Unpaid member sent a message';
  exception when insufficient_privilege then null; end;
end $$;
select public.zapnick_leave_group(current_setting('test.group_id')::uuid);
reset role;
insert into public.zapnick_vip_memberships(user_id) values ('22222222-2222-4222-8222-222222222222');
set local role authenticated;
do $$
begin
  if exists (select 1 from public.zapnick_group_messages where group_id = current_setting('test.group_id')::uuid) then
    raise exception 'Former member can still read group messages';
  end if;
end $$;
rollback;
