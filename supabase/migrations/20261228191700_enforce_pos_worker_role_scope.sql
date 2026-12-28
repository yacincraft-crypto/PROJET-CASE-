-- Enforce worker write scopes at the database boundary, not only in the UI.
create or replace function private.enforce_pos_role_scope()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  actor uuid := auth.uid();
  member_role text;
  allowed_keys text[];
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select bm.role into member_role
  from public.business_memberships bm
  where bm.business_id = new.business_id
    and bm.user_id = actor
    and bm.active = true
  limit 1;

  if member_role is null then
    raise exception 'Active business membership required' using errcode = '42501';
  end if;

  if member_role in ('owner','manager') then
    if tg_op = 'UPDATE' then new.version := old.version + 1; end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    raise exception 'Only owners or managers can initialize POS workspace data' using errcode = '42501';
  end if;

  if member_role = 'kitchen' then
    allowed_keys := array['orders'];
  elsif member_role in ('cashier','waiter') then
    allowed_keys := array['orders','tables'];
  else
    raise exception 'Role is not allowed to edit POS data' using errcode = '42501';
  end if;

  if (new.payload - allowed_keys) is distinct from (old.payload - allowed_keys) then
    raise exception 'Your role cannot modify products, expenses, printers or other protected POS data' using errcode = '42501';
  end if;

  new.version := old.version + 1;
  return new;
end;
$$;

drop trigger if exists enforce_pos_role_scope on public.business_pos_state;
create trigger enforce_pos_role_scope
before insert or update on public.business_pos_state
for each row execute function private.enforce_pos_role_scope();

revoke all on function private.enforce_pos_role_scope() from public, anon, authenticated;
