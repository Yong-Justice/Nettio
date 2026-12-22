# Nettio platform architecture

## Deployment split
- `apps/android`: existing Android customer app, preserved.
- `apps/api`: versioned Next.js API, deployed as Vercel project `nettio-api`.
- `apps/admin`: Nettio operations console, deployed as Vercel project `nettio-admin`.
- Neon remains the existing `nettio` project. Platform migration is tested on the isolated Neon branch `nettio-platform-build`; production is not migrated.

## Public API v1
- `GET /api/v1/health`: runtime and database readiness.
- `GET /api/v1/services`: active public service catalogue.
- `GET /api/v1/areas`: active service coverage.
- `GET /api/v1/pricing`: published XAF pricing.
- `GET /api/v1/overview`: non-sensitive catalogue counters.

The public API must use a restricted read-only Neon connection. Never expose a database password or provider key to an Android client or browser.

## Core marketplace domains
The additive database migration provides partner profiles, capabilities, coverage, schedules and location snapshots; sequential provider dispatch offers; verified field agents; custody-aware pickup and delivery tasks; order status history; recurring waste plans and disposal evidence; commercial/event/institutional contracts; suppliers and Nettio retail products; equipment rentals; and laundry intake/custody events.

Nettio is an asset-light marketplace. Independent providers own and perform physical work. Nettio owns the customer experience, discovery, booking, pricing rules, matching, payments, quality, customer support and settlement orchestration.

## Dispatch invariants
1. Match only verified, active, accepting partners with the required service capability, service-area coverage, availability and capacity.
2. Rank by reliable road distance when routing is available. Straight-line distance is only a fallback for candidate ranking, not an ETA.
3. Offer a job to one provider at a time. Record the expiry and response; on decline or timeout, offer the next eligible candidate.
4. Customer statuses must distinguish received, finding a provider, provider confirmed, agent assigned, on the way, in progress, completed or unfilled.
5. Never mark a request provider-confirmed before an actual acceptance. Never fabricate an ETA.
6. Laundry requires item counts/weight, condition evidence, agent identity, one-time pickup/return codes and recorded handovers. Store only PIN hashes.
7. Waste work must capture lawful disposal requirements and evidence, especially for commercial or large loads.
8. Event and institutional contracts require a scoped quote or site inspection; no assumed universal price.

## Security boundary in this increment
The API currently has read-only catalogue, service-area, price, overview and health endpoints. The admin console is a preview interface with only non-sensitive catalogue counts. Authentication, staff permissions, booking writes, provider/agent portals, dispatch mutations, payment adapters and production settlements are intentionally not enabled yet.

Before any write action goes live, implement authentication and staff RBAC, scoped partner/agent/customer access, safe transaction-local user context for existing RLS functions, audit records, payment signature validation, idempotency, reconciliation and appropriate table grants.

## Environment
API: `DATABASE_URL` must be a restricted Neon read-only connection for public catalogue endpoints.

Admin: `NETTIO_API_URL` is a server-side API base URL. No browser-visible secrets.

Never commit .env files, credentials, provider API keys, Android signing files, Firebase service account files or passwords.
