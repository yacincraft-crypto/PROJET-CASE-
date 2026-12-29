-- Explicitly expose only the account tables needed by the authenticated client.
-- RLS remains the row-level boundary for every grant below.
grant usage on schema public to authenticated;
grant select on public.businesses to authenticated;
grant select on public.business_memberships to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.subscriptions to authenticated;
grant select on public.business_devices to authenticated;
