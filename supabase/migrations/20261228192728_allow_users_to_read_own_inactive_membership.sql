drop policy if exists memberships_read on public.business_memberships;
create policy memberships_read on public.business_memberships
for select to authenticated
using (
  user_id = (select auth.uid())
  or private.is_platform_admin()
  or private.is_business_member(business_id)
);