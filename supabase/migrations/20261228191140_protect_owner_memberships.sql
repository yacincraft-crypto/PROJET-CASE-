-- Prevent managers from modifying owner memberships while still allowing
-- owners/managers to manage worker accounts.
drop policy if exists memberships_manage on public.business_memberships;
create policy memberships_manage_workers on public.business_memberships
for all to authenticated
using (
  public.is_platform_admin()
  or (
    role <> 'owner'
    and public.has_business_role(business_id,array['owner','manager']::text[])
  )
)
with check (
  public.is_platform_admin()
  or (
    role in ('manager','cashier','waiter','kitchen')
    and public.has_business_role(business_id,array['owner','manager']::text[])
  )
);
