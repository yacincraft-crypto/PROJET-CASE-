-- Membership identity is immutable; only the server-side invite function may create memberships.
create or replace function private.prevent_membership_identity_change()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if new.business_id is distinct from old.business_id or new.user_id is distinct from old.user_id then
    raise exception 'A membership cannot be moved to another user or business' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists prevent_membership_identity_change on public.business_memberships;
create trigger prevent_membership_identity_change
before update on public.business_memberships
for each row execute function private.prevent_membership_identity_change();
revoke all on function private.prevent_membership_identity_change() from public, anon, authenticated;

revoke insert on public.business_memberships from authenticated;
revoke insert, delete on public.subscriptions from authenticated;
