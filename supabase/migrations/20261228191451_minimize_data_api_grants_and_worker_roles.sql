-- Minimize Data API grants; RLS remains the row-level boundary.
revoke all on table public.businesses, public.profiles, public.business_memberships,
  public.subscriptions, public.business_devices, public.business_pos_state
from anon, authenticated;

grant select, update on public.businesses to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.business_memberships to authenticated;
grant select, insert, update, delete on public.subscriptions to authenticated;
grant select, insert, update, delete on public.business_devices to authenticated;
grant select, insert, update on public.business_pos_state to authenticated;

-- Owners may appoint managers; managers can manage only non-manager worker roles.
drop policy if exists memberships_manage_workers on public.business_memberships;
create policy memberships_manage_workers on public.business_memberships
for all to authenticated
using (
  private.is_platform_admin()
  or (
    role <> 'owner'
    and private.has_business_role(business_id, array['owner','manager']::text[])
  )
)
with check (
  private.is_platform_admin()
  or (
    role in ('manager','cashier','waiter','kitchen')
    and (
      private.has_business_role(business_id, array['owner']::text[])
      or (
        role in ('cashier','waiter','kitchen')
        and private.has_business_role(business_id, array['manager']::text[])
      )
    )
  )
);
