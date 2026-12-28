# Account system foundation

This branch adds the database foundation for the Café Comptoir reseller account model.

## Account hierarchy

- **Platform admin**: the reseller/platform operator. Access is granted only by setting the trusted Supabase Auth user's `app_metadata.platform_role` to `platform_admin` from a trusted admin environment. Never set this from the client.
- **Business owner**: created automatically by `create_business_for_current_user`; owns one café/restaurant workspace.
- **Workers**: manager, cashier, waiter and kitchen memberships, scoped to a business.

## Tenant isolation

The migration enables Row Level Security on all account tables. Membership-based policies restrict business data to active members. Platform admin privileges are read from trusted JWT app_metadata. Do not use user-editable user_metadata for platform privileges.

## Setup still required

1. The connected Supabase project `bqvmditywpngqhrrfhkv` has the account schema and authenticated table grants applied.
2. The client now loads `supabase-client-config.js` and `account-auth.js` for email/password sign-in and first-business creation.
3. Configure the platform operator's `app_metadata.platform_role = platform_admin` from a trusted admin environment. Never set this from the client.
4. Deploy a server-side invitation function using the Supabase server-side secret key to invite worker email addresses. Never ship that key in Windows, Android, Arch, or browser code.
5. `business_pos_state` now stores one JSONB POS workspace per business. RLS restricts each row to active members of that business; authenticated devices can load, save and receive realtime updates for that business only.
6. The existing POS data shape (products, orders, expenses, tables and printers) is synchronized as a single versioned workspace snapshot. The first login starts with an empty cloud workspace; existing browser demo data is not automatically migrated.
7. Finish worker invitations, role-aware controls, reseller subscription/device enforcement, business switching, conflict-safe offline queue, backup/restore and end-to-end multi-device tests.

## Important

This is still a staged foundation, not a production-ready multi-tenant POS. Authentication, first-business onboarding and tenant-scoped cloud POS snapshot synchronization are wired. Local storage remains a device cache/offline fallback. This is not yet production-ready: worker invitations, strict per-role action authorization, concurrent-edit conflict resolution, reseller administration, business switching, device enforcement, backups and end-to-end cross-device tests remain unfinished. Do not use it for live multi-café sales yet.
