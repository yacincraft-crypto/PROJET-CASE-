# Café Comptoir — Private Database & Offline-First Architecture

Status: architecture baseline and implementation contract. This document does not claim that the existing application has been migrated.

## Product boundary

Café Comptoir is a reseller control plane plus independently operated customer installations.

- The reseller control plane stores only tenant identity, subscription/licence state, provisioning references, deployment version, and support metadata.
- Each café or restaurant receives a dedicated Supabase project (therefore a dedicated PostgreSQL database, Auth tenant, Storage namespace, and project credentials).
- A business owner administers that business's workers, roles, devices, menu, orders, accounting, and backups.
- The reseller has no routine access to customer transactions, staff records, or accounting. Any exceptional support access must be customer-authorized, time-limited, audited, and revocable.

Never treat a business_id column in a shared operational database as equivalent to a dedicated customer database.

## Topology

```text
Reseller Control Plane
  ├── tenant registry (minimal metadata only)
  ├── subscription / licence service
  ├── project provisioning orchestrator
  └── release/update metadata
        |
        +---- Restaurant A: dedicated Supabase project
        |       ├── cloud PostgreSQL + Auth + Storage
        |       └── devices: local SQLite databases
        |
        +---- Coffee Shop B: dedicated Supabase project
        |       ├── cloud PostgreSQL + Auth + Storage
        |       └── devices: local SQLite databases
        |
        +---- Restaurant C: dedicated Supabase project
                ├── cloud PostgreSQL + Auth + Storage
                └── devices: local SQLite databases
```

## Tenant provisioning

1. Reseller creates a customer record in the control plane.
2. Provisioning service creates a dedicated Supabase project in an approved region and applies the versioned tenant migrations.
3. Service creates the first owner invitation using Supabase Auth; it never stores the owner's password.
4. The customer claims ownership, registers devices, and configures workers.
5. Tenant-specific publishable credentials and project URL are delivered to the client through a signed, tenant-scoped configuration flow. Service-role keys and management tokens never reach clients.
6. Provisioning state is marked ready only after schema, RLS, Auth, storage, backup policy, and health checks pass.

Project creation is an external, billable operation. It must be idempotent, rate-limited, logged, and protected from duplicate provisioning. No project is created from an untrusted browser request.

## Offline-first data model

Every device has an encrypted local SQLite database. Local writes are committed before the UI reports success.

Minimum local tables:
- entities: canonical records and current values
- outbox: immutable local mutations waiting to sync
- sync_cursor: last acknowledged server sequence per entity/stream
- conflicts: unresolved concurrent edits with both versions retained
- device_state: device id, schema version, last successful sync, backup status

Every mutation carries a globally unique operation_id, tenant_id, device_id, actor_id, entity_type, entity_id, base_version, created_at, and payload. The server enforces unique operation_id for idempotency. Use server-issued versions/sequence numbers and transactional writes. Never use last-write-wins for money, stock movements, payments, or closed orders.

## Conflict rules

- Orders: append order events (created, item added/removed, sent to kitchen, paid, voided) rather than replacing a whole workspace snapshot.
- Payments and cash movements: immutable ledger entries; corrections are compensating entries, never silent edits.
- Inventory: append stock movements; derive balance from movements.
- Menu and settings: optimistic concurrency using entity version; show a conflict resolution UI when base_version is stale.
- Table status: server version plus local pending event; reconcile with explicit state transitions.
- Kitchen tickets: idempotent event delivery; never duplicate a ticket when an operation is retried.

A device must retain unsynced data until the server confirms the operation. Sync retries use exponential backoff with jitter. The sync engine must expose pending, synced, conflict, and failed states.

## Outage behavior

- LAN: devices on the same restaurant network communicate through a local sync coordinator/service, so waiter, cashier, and kitchen devices can continue sharing orders when the internet is down.
- Single device: local SQLite remains usable if the LAN coordinator is unavailable.
- Cloud unavailable: local operation continues; cloud sync pauses and resumes later.
- LAN unavailable: each device queues its own operations. Cross-device real-time sharing cannot be guaranteed until the LAN or cloud path returns. UI must clearly show this limitation.
- First install / new device: a new device needs an initial trusted backup or cloud snapshot; offline mode cannot recover data it has never received.

## Backup and recovery

- Continuous local transaction log / SQLite WAL with integrity checks.
- Encrypted automatic local backup snapshots, rotated by retention policy.
- Encrypted cloud backups in customer-controlled or customer-dedicated storage, separate from the live database.
- Scheduled database backups and periodic restore drills.
- Export/restore from the owner panel, with checksum, schema compatibility check, and a preview before replacing local data.
- Restore must never overwrite newer unsynced local operations without an explicit recovery procedure.
- Backups are tenant-specific. The reseller control plane stores backup health metadata only, not customer accounting content.

## Security

- Per-tenant project URL and publishable key are not secrets; service-role keys and Supabase Management API tokens are secrets and server-only.
- Strong Auth, MFA option for owners, least-privilege roles, RLS in every exposed schema, and server-side authorization for privileged operations.
- Device registration/revocation and tenant licence checks; offline grace periods use signed, expiring licence claims and must not block local emergency access to already-created business data.
- Encrypt local database and backups; protect device keys with OS secure storage.
- Audit owner/admin actions, worker invitations, exports, restores, device revocations, and support access.

## Required implementation stages

1. Control plane: tenant registry, subscription/licence state, provisioning queue and audit.
2. Provisioning service: create project, apply tenant migrations, configure Auth/Storage/backups, health-check, retry safely.
3. Local persistence: replace browser localStorage snapshot persistence with SQLite repository adapters on Windows, Android, and Linux; web uses IndexedDB.
4. Event sync: transactional outbox/inbox, idempotency, versioning, conflict UI, LAN coordinator.
5. Backup/restore: encrypted snapshots, export, restore validation, scheduled restore drills.
6. Cutover: migrate one test tenant, verify isolation and offline scenarios, then migrate each customer with verified backup and rollback plan.

## Acceptance tests

- Tenant A credentials cannot authenticate into Tenant B's project.
- No tenant project URL/key or data appears in another tenant's configuration.
- A new tenant can be provisioned twice safely without duplicate projects.
- With WAN disconnected, cashier can create/close a test order locally and the kitchen can receive it over LAN.
- After reconnection, all queued operations sync exactly once.
- Concurrent order/payment/inventory edits never silently overwrite financial records.
- A full backup can be restored to a clean test project and local device with matching checksums.
- Revoked workers/devices lose cloud access; local recovery remains owner-controlled.
- A customer can operate and administer its own tenant without reseller intervention.

## Current implementation truth

The repository's main README describes the current POS as a prototype: UI localStorage, a separate prototype SQLite API, and no finished production auth/roles, reliable offline queue, printer service, or backup/restore. The existing Supabase project is a shared account/POS foundation. Do not silently convert it into the reseller control plane or claim per-customer projects/offline-first operation are live. This architecture must be implemented and tested before commercial release.
