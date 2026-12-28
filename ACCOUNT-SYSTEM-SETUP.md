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
5. Add tenant_id/business_id to operational tables (orders, products, tables, expenses, stock, tickets) and enable RLS before migrating real customer data.
6. Finish business switching, role-aware POS navigation, device enrollment/limits, reseller subscription controls and backup/restore.

## Important

This is still a staged foundation, not a production-ready multi-tenant POS. Authentication and initial business onboarding are wired, but operational POS data still lives in browser localStorage and is not synchronized between devices. Worker invitations, reseller administration, business switching, device enforcement, tenant-scoped operational tables, backups and cross-device tests remain unfinished. Do not use it for live multi-café sales yet.
