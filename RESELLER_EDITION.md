# Reseller edition: productization plan

## Goal

Turn the current Café Comptoir prototype into a configurable point-of-sale product that can be installed and licensed separately for many independent cafés, coffee shops, bakeries and small restaurants. Each customer must have its own name, logo, currency, language, menu, tables, staff, devices and data.

## Current implementation status (2026-12-30)

The current application has moved beyond the original single-device prototype. The repository and connected Supabase project now include:

- Supabase email/password accounts, business workspaces and tenant-scoped staff memberships.
- Database row-level security and role-scoped access for owners, managers, cashiers, waiters and kitchen staff.
- Shared cloud POS state with version checks, queued offline changes and a local conflict-export fallback.
- Device registration and server-side subscription/device-limit checks.
- Reseller controls for business status, plan, device limits and registered terminals.
- Worker invitations, worker listing and activation/deactivation.
- Tenant-scoped product image storage; owners and managers can upload product photos shared by the web and Windows clients.
- Windows installer and portable builds, GitHub releases and in-app update checks; a Cloudflare Pages web/PWA deployment.

These are implemented foundations, not a certification that every workflow is production-ready.

### Release blockers and validation still required

- End-to-end tests with separate owner, manager, cashier, waiter and kitchen accounts on multiple physical devices.
- Concurrent order-entry and conflict-recovery tests under real network interruptions.
- A verified automated Cloudflare deployment credential for GitHub Actions; web deployments currently require a manual publish until that is configured.
- Backup/restore drills, operational monitoring and a documented customer support process.
- Hardware qualification for each target receipt/kitchen printer and cash-drawer model. Current printing uses browser/Electron print dialogs, not a certified direct ESC/POS integration.
- A normalized transaction/audit model and a tested LAN/offline mode. Current offline queuing is per device; it is not a shared local-LAN server.
- Customer-specific setup for floors, tables, tax/receipt rules, and legal invoice requirements.
- Payment collection, subscription invoicing and a clear reseller/customer contract if subscriptions will be sold.

Do not advertise untested integrations or promise uninterrupted offline multi-device operation. Run the release checklist with each pilot customer before taking payment for a production deployment.

## Commercial product model

Recommended model: one shared product codebase, with an isolated tenant workspace for each paying café.

- **Your role — reseller / platform owner:** create customer accounts, issue or suspend licenses, manage plans, and provide support.
- **Café owner:** controls only their own café, menu, prices, staff, tables, stock and reports.
- **Staff:** cashier, waiter, kitchen and manager permissions; no access to platform-owner controls.
- **Devices:** each installed device is registered to one tenant and one venue.

Do not create a separate source-code fork for every customer. Use configuration and feature entitlements so fixes can be shipped once without overwriting each café's data.

## Required architecture before commercial launch

1. **Tenant identity and isolation**
   - Every business record must have a server-issued `tenant_id`.
   - Enforce tenant isolation in the database with row-level security and server-side authorization; never trust a tenant ID supplied only by the client.
   - A user can belong to one or more tenants, with roles scoped to each tenant.
   - Automated tests must prove that Café A cannot read, update, export or delete Café B's data.

2. **Central data layer**
   - Migrate menu, orders, order lines, payments, tables, floors, staff, stock movements, expenses, shifts and audit logs out of `localStorage`.
   - Use the local restaurant server as the operational source of truth for offline LAN mode.
   - Add authenticated cloud synchronization, idempotent writes, conflict handling, retry queues and backups.
   - Do not enable public API routes until authentication, authorization, validation and rate limits are in place.

3. **Branding and setup**
   - First-run setup asks for business name, logo, language, currency, tax settings, floors, tables, service modes and receipt details.
   - Load a validated tenant configuration; never bake a customer's data or credentials into the installer.
   - The example config defaults to DZD / DA and French, Arabic and English, but each tenant can choose its own settings.

4. **Licensing and plans**
   - Issue signed licenses from the reseller control plane. Do not put a signing secret in desktop or mobile apps.
   - License claims should include tenant, plan, expiry, allowed devices and enabled features.
   - Support periodic online validation and a bounded offline grace period; never erase café data when a license expires.
   - Device registration, transfer, renewal, suspension and audit history must be available to the reseller.
   - Keep license enforcement server-side for cloud functions and locally verifiable with a public key for offline startup.

5. **Operations and trust**
   - Role-based access, secure password handling, audit trail, backup/restore drills, update/rollback process and error reporting.
   - Printer testing for kitchen and receipt printers (ESC/POS), cash drawer support where required, and duplicate-ticket protection.
   - Test a two-floor café with simultaneous waiter, kitchen and cashier actions, network loss, restart and recovery.
   - Provide a customer data export and account closure process.

## Suggested packages (commercial decisions to validate)

| Plan | Intended customer | Suggested entitlements |
|---|---|---|
| Starter | Small coffee shop | 1 location, cashier + menu + basic sales, up to 3 devices |
| Pro | Busy café | Multiple staff roles, tables, kitchen tickets, stock, expenses and reports, up to 10 devices |
| Multi-site | Small chain | Multiple locations, central reporting, centralized menu and managed devices |

Prices, billing frequency, taxes, support response times and contract terms must be set by the reseller and reviewed for local legal requirements. These are packaging suggestions, not existing enabled features.

## Per-customer onboarding checklist

- [ ] Create tenant and owner account.
- [ ] Configure café name, logo, receipt header/footer and support contact.
- [ ] Set currency, language, timezone and tax rules.
- [ ] Configure floors, tables, kitchen stations and service modes.
- [ ] Import and verify menu, modifiers, prices and stock opening balances.
- [ ] Create staff accounts with least-privilege roles.
- [ ] Register each device and test printer routing.
- [ ] Test backup and restore.
- [ ] Run a simulated service with concurrent orders and network interruption.
- [ ] Obtain customer sign-off before live operation.

## Release gates — do not skip

A commercial release is blocked until tenant isolation tests, authentication/roles, central persistence, LAN multi-device synchronization, offline recovery, printer tests, backup/restore and license validation all pass. Build artifacts alone are not proof of production readiness.

## Next implementation sequence

1. Complete validated tenant configuration loading, customer onboarding and a first-run setup screen.
2. Replace browser-only persistence with a tenant-aware local API and SQLite schema.
3. Add authentication and role permissions.
4. Connect the local server to the Cloudflare/Supabase control plane for licensing and optional cloud sync.
5. Add device enrollment and reseller admin portal.
6. Add automated isolation, concurrency, offline and printer tests.
7. Generate customer-branded signed installers and a release/update channel.

## Implemented reseller-foundation slice

- `tenant-config.js` is loaded by the web UI and provides the default tenant identity, brand colors, language list and currency.
- The sidebar and document title use the configured establishment name; the brand symbol and primary/accent colors are configurable.
- Settings can save the establishment display name, logo symbol and ISO currency code locally on the current device.
- Arch, Android and Windows packaging now includes `tenant-config.js` beside the UI. Capacitor uses the `shared` web asset directory consistently.
- The build workflow also runs on the `reseller-edition-foundation` branch so the installer matrix can be checked before merging.

**Limitations:** these settings are not yet an owner onboarding workflow, are not synchronized between devices, and are not a tenant security boundary. The current order/menu data remains demo `localStorage` data. A logo image upload, tax/receipt editor, authenticated users, database isolation, offline LAN synchronization, and license service remain unimplemented.
