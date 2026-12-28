-- Explicit authenticated Data API grants for the account foundation.
-- Row Level Security policies remain the actual tenant authorization boundary.
grant select, update on public.businesses to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.business_memberships to authenticated;
grant select, insert, update, delete on public.subscriptions to authenticated;
grant select, insert, update, delete on public.business_devices to authenticated;
