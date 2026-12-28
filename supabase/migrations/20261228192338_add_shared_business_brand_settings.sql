alter table public.businesses
  add column if not exists settings jsonb not null default '{}'::jsonb;
alter table public.businesses
  add constraint businesses_settings_object check (jsonb_typeof(settings) = 'object');
drop policy if exists businesses_update on public.businesses;
create policy businesses_update on public.businesses for update to authenticated
using (private.is_platform_admin() or private.has_business_role(id,array['owner','manager']::text[]))
with check (private.is_platform_admin() or private.has_business_role(id,array['owner','manager']::text[]));