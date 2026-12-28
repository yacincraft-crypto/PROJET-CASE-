# Private Tenant Provisioning & Safe Migration Runbook

This is a release runbook for the dedicated-database architecture. It intentionally does not run against the existing Café Comptoir Supabase project.

## Separation rule

Keep the existing project `bqvmditywpngqhrrfhkv` unchanged during the architecture transition. It contains the current account/POS foundation. Do not drop tables, rewrite tenant data, or expose its service-role key.

Create a separate reseller control-plane project only after cost/region review and explicit provisioning authorization. Customer projects are created by a server-side provisioning service using a Supabase Management API token stored as a server secret.

## Control-plane data (minimal metadata)

Suggested tables:
- tenants(id, display_name, status, created_at)
- tenant_projects(tenant_id, project_ref, region, schema_version, provisioning_status, last_health_check)
- subscriptions(tenant_id, plan_code, status, starts_at, expires_at)
- licences(tenant_id, device_limit, offline_grace_until, signing_key_id)
- provisioning_jobs(id, tenant_id, idempotency_key, status, attempts, last_error, created_at)
- audit_events(id, actor_id, tenant_id, action, occurred_at, metadata_redacted)

Do not put orders, menu item details, worker personal data, payment details, or accounting ledgers in these tables.

## Provisioning service

- Authenticated reseller operator only.
- Validate tenant identity and plan.
- Require idempotency key; reject duplicate active provisioning jobs.
- Create customer project in configured region.
- Apply versioned tenant schema migrations.
- Configure Auth redirect URLs, email templates, storage buckets and backup policy.
- Create owner invitation; never request/store the owner's password.
- Run health and isolation checks.
- Persist project reference and public client configuration only.
- Store management token and service-role credentials in secret storage; never return them to clients or logs.
- Retry transient errors with bounded backoff. Failed projects go to a visible manual-review state; never silently create a second project.

## Data migration

1. Freeze writes only during a planned maintenance window.
2. Create and verify a full backup of the source business.
3. Provision an isolated target project.
4. Export source records with stable IDs and relationship ordering.
5. Import into the target with referential-integrity checks.
6. Compare row counts, financial totals, order totals, stock balances, and checksums.
7. Run role-isolation and cross-tenant access tests.
8. Run offline queue/replay tests on a copy.
9. Obtain business-owner acceptance.
10. Switch the tenant configuration and monitor.
11. Retain source backup for agreed rollback window; never delete source until the restore test passes.

## Offline acceptance matrix

- Windows: encrypted SQLite persistence, transactional outbox, app restart recovery.
- Android: encrypted local store, background sync constraints, durable work queue.
- Arch Linux: encrypted SQLite persistence and system service lifecycle.
- iPhone/web: IndexedDB persistence and service-worker update behavior.
- LAN: one local coordinator for shared real-time work during WAN outage.
- Cloud: idempotent event replay, conflict visibility, and backup restore.

## Go-live gate

No production claims until all platform builds, signing, offline tests, sync conflict tests, backup restore tests, tenant isolation tests, and disaster-recovery drills pass. A successful schema migration alone is not a production-ready system.
