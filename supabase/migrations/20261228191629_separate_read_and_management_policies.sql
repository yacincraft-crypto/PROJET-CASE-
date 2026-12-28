-- Keep read policies separate from management policies to avoid overlapping permissive SELECT rules.
drop policy if exists devices_manage on public.business_devices;
create policy devices_insert on public.business_devices
for insert to authenticated
with check (private.is_platform_admin() or private.has_business_role(business_id,array['owner','manager']::text[]));
create policy devices_update on public.business_devices
for update to authenticated
using (private.is_platform_admin() or private.has_business_role(business_id,array['owner','manager']::text[]))
with check (private.is_platform_admin() or private.has_business_role(business_id,array['owner','manager']::text[]));
create policy devices_delete on public.business_devices
for delete to authenticated
using (private.is_platform_admin() or private.has_business_role(business_id,array['owner','manager']::text[]));

drop policy if exists memberships_manage_workers on public.business_memberships;
create policy memberships_insert_workers on public.business_memberships
for insert to authenticated
with check (
  private.is_platform_admin()
  or (
    role in ('manager','cashier','waiter','kitchen')
    and (
      private.has_business_role(business_id,array['owner']::text[])
      or (role in ('cashier','waiter','kitchen') and private.has_business_role(business_id,array['manager']::text[]))
    )
  )
);
create policy memberships_update_workers on public.business_memberships
for update to authenticated
using (
  private.is_platform_admin()
  or (role <> 'owner' and private.has_business_role(business_id,array['owner','manager']::text[]))
)
with check (
  private.is_platform_admin()
  or (
    role in ('manager','cashier','waiter','kitchen')
    and (
      private.has_business_role(business_id,array['owner']::text[])
      or (role in ('cashier','waiter','kitchen') and private.has_business_role(business_id,array['manager']::text[]))
    )
  )
);
create policy memberships_delete_workers on public.business_memberships
for delete to authenticated
using (
  private.is_platform_admin()
  or (role <> 'owner' and private.has_business_role(business_id,array['owner','manager']::text[]))
);

drop policy if exists subscriptions_admin_all on public.subscriptions;
create policy subscriptions_insert_admin on public.subscriptions
for insert to authenticated with check (private.is_platform_admin());
create policy subscriptions_update_admin on public.subscriptions
for update to authenticated using (private.is_platform_admin())
with check (private.is_platform_admin());
create policy subscriptions_delete_admin on public.subscriptions
for delete to authenticated using (private.is_platform_admin());
