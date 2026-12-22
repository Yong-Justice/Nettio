# Nettio

Nettio is a Cameroon-focused, asset-light services marketplace connecting customers with verified independent service partners, field agents, suppliers and operators.

## Repository layout
- `apps/android` — existing Android customer-app prototype (preserved).
- `apps/api` — versioned API deployed separately on Vercel.
- `apps/admin` — operations dashboard deployed separately on Vercel.
- `database/migrations` — versioned additive SQL migrations.
- `docs` — technical architecture and operating notes.

## Operating model
Nettio coordinates discovery, pricing, booking, provider matching, dispatch, customer updates, payments, support, quality and partner settlements. Independent partners provide the physical services and own their assets. Nettio does not claim to own third-party fleets, laundries, cleaning teams, rental equipment or supplier stock.

## Current implementation status
The API currently provides read-only service catalogue, service-area, published pricing, non-sensitive overview and health endpoints. The admin console is a read-only operations preview. The initial platform schema has been applied only to the isolated Neon build branch, not production.

Authentication, customer bookings, live dispatch, partner and agent write portals, Saspay/NotchPay payment processing, refunds, payouts and production migration must be completed and validated before real customer operations.

See [Platform architecture](docs/PLATFORM_ARCHITECTURE.md).
