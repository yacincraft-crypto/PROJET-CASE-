# Account system foundation

This branch adds the database foundation for the Café Comptoir reseller account model.

## Account hierarchy

- **Platform admin**: the reseller/platform operator. Access is granted only by setting the trusted Supabase Auth user's `app_metadata.platform_role` to `platform_admin` from a trusted admin environment. Never set this from the client.
- **Business owner**: created automatically by `create_business_for_current_user`; owns one café/restaurant workspace.
- **Workers**: manager, cashier, waiter and kitchen memberships, scoped to a business.

## Tenant isolation

The migration enables Row Level Security on all account tables. Membership-based policies restrict business data to active members. Platform admin privileges are read from trusted JWT app_metadata. Do not use user-editable user_metadata for platform privileges.

## Setup still required

1. The connected Supabase project `bqvmditywpngqhrrfhkv` has the account schema, tenant POS snapshot table, realtime publication, minimized Data API grants, and hardened authorization helper functions applied.
2. The client loads `supabase-client-config.js` and `account-auth.js` for email/password sign-in. First-business creation runs through the JWT-protected `create-business` Edge Function; the old SECURITY DEFINER RPC has been moved into the private schema and revoked from client roles.
3. Assign the reseller owner claim only after that owner has registered in Supabase Auth. In the Supabase SQL Editor, replace the placeholder with the exact owner login email and run:
   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
       || jsonb_build_object('platform_role', 'platform_admin')
   where lower(email) = lower('OWNER_LOGIN_EMAIL');
   ```
   Then sign out and back in so the JWT refreshes. Never set this claim from client-side user metadata.
4. The `invite-worker` Edge Function is deployed with JWT verification. It validates the signed-in owner's/manager's membership before using the server-side Auth admin API to invite workers; the service-role key remains inside the Supabase function environment and is never shipped to clients.
5. `business_pos_state` stores one JSONB POS workspace per business. RLS restricts rows to active members. The `business_pos_state_visible` SECURITY INVOKER view calls a private, auth.uid()-checked helper to filter reads: owners/managers receive the full workspace, kitchen receives orders only, and cashiers/waiters receive orders and tables. Base-table payload SELECT is revoked from clients. The app polls the filtered view every 2.5 seconds; it no longer relies on direct Realtime payload delivery.
6. The existing POS data shape (products, orders, expenses, tables and printers) is synchronized as one JSONB workspace snapshot. On first setup, the app asks whether to import this device's existing local POS data. This is whole-snapshot synchronization, not conflict-safe record-level merging.
7. The team page lists memberships and sends invitations for manager/cashier/waiter/kitchen roles. The UI hides pages outside each worker role; database policies restrict who can create/promote memberships, and a database trigger restricts worker writes to orders/tables (kitchen: orders only). Owners/managers can edit all POS sections.
8. `register-device` is deployed with JWT verification. Each app installation registers a persistent local fingerprint; the function checks active membership, business status, subscription status/expiry and device limit before allowing entry. Device fingerprints are stored per app installation and revalidated every five minutes; they are not hardware-attested and concurrent first-time registration still needs a transactional database constraint for strict licensing.
9. Business display name, currency, logo symbol and theme colors are stored in the business settings JSON and shared across the café's devices. The reseller administration screen can list businesses, change plans/subscription status/device limits, activate or suspend businesses, and enable/disable registered devices. It is visible only to a user whose trusted Auth `app_metadata.platform_role` is `platform_admin`. A one-time bootstrap claim has been provisioned in the database. After creating the owner account and café workspace, open Settings, enter the one-time activation code supplied with this handoff, and sign back in. The code is stored only as a SHA-256 hash in the database and can be claimed once.

## Important

This is still a staged foundation, not a production-ready multi-tenant POS. Authentication, first-business onboarding and tenant-scoped cloud POS snapshot synchronization are wired. Authorization helpers have been moved out of the exposed public schema, anonymous Data API grants have been removed, and manager permissions cannot create or promote manager accounts. Local storage remains a device cache/offline fallback. Worker invitations and basic role navigation are now implemented. Business switching is supported for accounts with multiple memberships. Snapshot writes use optimistic version checks; on a conflict the local copy is preserved for export rather than silently overwriting remote data. Remaining before commercial release: assign the platform-admin claim to the reseller owner, add per-field permission granularity inside order records, implement an interactive conflict merge workflow, transactional device-limit enforcement, backups/restore and run live end-to-end multi-device and installer tests. Do not use it for live multi-café sales yet. The account tables currently contain no business/user rows until the owner creates an account and workspace. The platform dashboard is implemented but remains hidden until the reseller owner's trusted `app_metadata.platform_role` is set to `platform_admin`. The SECURITY ADVISOR no longer reports an exposed SECURITY DEFINER function or view; business creation is handled by the JWT-protected server function.
