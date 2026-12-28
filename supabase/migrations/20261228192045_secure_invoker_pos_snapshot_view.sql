-- Role-filtered snapshot reads without a SECURITY DEFINER view.
create or replace function private.get_visible_pos_snapshot(target_business uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  member_role text;
  raw_payload jsonb;
begin
  if actor is null then return null; end if;
  select s.payload into raw_payload
  from public.business_pos_state s
  where s.business_id = target_business;
  if not found then return null; end if;

  if private.is_platform_admin() then return raw_payload; end if;

  select bm.role into member_role
  from public.business_memberships bm
  join public.businesses b on b.id = bm.business_id
  where bm.business_id = target_business
    and bm.user_id = actor
    and bm.active = true
    and b.status = 'active'
  limit 1;

  if member_role is null then return null; end if;
  if member_role in ('owner','manager') then return raw_payload; end if;
  if member_role = 'kitchen' then
    return jsonb_build_object('orders', coalesce(raw_payload->'orders','[]'::jsonb));
  end if;
  return jsonb_build_object(
    'orders', coalesce(raw_payload->'orders','[]'::jsonb),
    'tables', coalesce(raw_payload->'tables','[]'::jsonb)
  );
end;
$$;

revoke all on function private.get_visible_pos_snapshot(uuid) from public, anon;
grant execute on function private.get_visible_pos_snapshot(uuid) to authenticated;

drop view if exists public.business_pos_state_visible;
create view public.business_pos_state_visible
with (security_barrier = true, security_invoker = true)
as
select s.business_id,
       private.get_visible_pos_snapshot(s.business_id) as payload,
       s.version,
       s.updated_at
from public.business_pos_state s
where private.is_platform_admin() or private.is_business_member(s.business_id);

drop policy if exists "Members can read own POS state" on public.business_pos_state;
create policy "Members and platform admins can read POS version" on public.business_pos_state
for select to authenticated
using (private.is_platform_admin() or private.is_business_member(business_id));

revoke all on public.business_pos_state_visible from public, anon;
grant select on public.business_pos_state_visible to authenticated;
