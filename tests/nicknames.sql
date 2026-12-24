-- Run against an isolated PostgreSQL database after schema.sql.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values
 ('11111111-1111-4111-8111-111111111111'),
 ('22222222-2222-4222-8222-222222222222');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
insert into public.zapnick_profiles(id, nickname) values (auth.uid(), 'alice');
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$
begin
  begin
    insert into public.zapnick_profiles(id, nickname) values (auth.uid(), 'alice');
    raise exception 'Duplicate nickname accepted';
  exception when unique_violation then null; end;
  begin
    insert into public.zapnick_profiles(id, nickname) values (auth.uid(), 'Alice');
    raise exception 'Noncanonical nickname accepted';
  exception when check_violation then null; end;
  begin
    update public.zapnick_profiles set nickname = 'changed' where id = '11111111-1111-4111-8111-111111111111';
    if found then raise exception 'Another user profile was changed'; end if;
  end;
end $$;
insert into public.zapnick_profiles(id, nickname) values (auth.uid(), 'bruno');
rollback;
