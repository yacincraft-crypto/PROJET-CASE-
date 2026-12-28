# Account system foundation

This branch adds the database foundation for the Café Comptoir reseller account model.

## Account hierarchy

- **Platform admin**: the reseller/platform operator. Access is granted only by setting the trusted Supabase Auth user's `app_metadata.platform_role` to `platform_admin` from a trusted admin environment. Never set this from the client.
- **Business owner**: created automatically by `create_business_for_current_user`; owns one café/restaurant workspace.
- **Workers**: manager, cashier, waiter and kitchen memberships, scoped to a business.

## Tenant isolation

The migration enables Row Level Security on all account tables. Membership-based policies restrict business data to active members. Platform admin privileges are read from trusted JWT app_metadata. Do not use user-editable user_metadata for platform privileges.

## Setup still required

1. Connect the Supabase account that contains the intended Café Comptoir project.
2. Apply `supabase/migrations/202612280001_account_system.sql` to that project.
3. Configure the platform operator's app_metadata from a trusted admin environment.
4. Deploy a server-side invitation function using the Supabase service role to invite worker email addresses. Never ship the service-role key in Windows, Android, Arch, or browser code.
5. Configure the public Supabase URL and anon/publishable key in the client build.
6. Integrate sign-in, business selection, worker invitations and role-aware POS screens.
7. Add tenant_id/business_id to operational tables (orders, products, tables, expenses, stock, tickets) and enable RLS before migrating real customer data.

## Important

This is a secure schema foundation, not a completed production account application. The existing POS demo still stores operational data in browser localStorage. Do not use it for multiple paying businesses until the operational data migration, auth UI, invitation function, device enforcement, backups and cross-device tests are complete.
