# Nettio launch-readiness runbook

Last reviewed: 22 December 2026  
Current code branch: `feat/platform-api-admin`  
Staging database branch: `nettio-platform-build`  
Production branch: `production` — not part of this staging work.

## What is in the staging implementation

- Android customer app: customer sign-in, phone-OTP registration flow, encrypted session storage, token refresh, live service catalogue, price/area lookup, service booking, hosted checkout handoff, bookings and payment status, in-app notifications.
- Android partner workspace: provider profile creation, service capabilities, coverage, availability, private document submission, incoming offers, assigned jobs and customer-visible status progression.
- API: customer identity and booking, server-side pricing, payment reconciliation, partner/dispatch endpoints, partner documents in private object storage, in-app notifications, support and operational APIs.
- Operations admin: staff login and TOTP security, staff roles, partner verification, service/area/pricing controls, dispatch, refunds workflow, payout approval workflow, support, product sourcing, environmental reports and document review.
- Neon staging: isolated schema migrations, RLS policies, private document bucket, private object-store credentials and test-only data.

The above describes implemented source and staging configuration. It is not a claim that the service is already live. The newest branch commits must pass GitHub Actions and then be deployed and smoke-tested before production release.

## External inputs still required

### 1. Vercel deployment capacity

The current Vercel Hobby account previously refused new builds because the daily deployment/build limit was exhausted.

1. Open the Vercel team and confirm that the daily deployment quota has reset, or upgrade the team plan if you need continuous deployments.
2. Confirm that the projects `nettio-api` and `nettio-admin` are still linked to `Yong-Justice/Nettio`.
3. Confirm each project's root directory: API = `apps/api`, Admin = `apps/admin`.
4. Keep the existing `mboa-fix` project untouched.
5. Deploy the feature branch to Preview first. Do not promote it to Production yet.

### 2. NotchPay merchant account and approval

Nettio collects customer payment for services fulfilled by independent partners. Obtain explicit merchant approval for this marketplace/partner settlement model before accepting live money.

1. Create or access Nettio's NotchPay merchant account.
2. Ask NotchPay to confirm in writing that the business model and Cameroon collection flows are supported.
3. Request test credentials and confirm XAF, MTN Mobile Money and Orange Money support for the actual Nettio merchant account.
4. In the NotchPay dashboard, configure the webhook URL:
   `https://<NETTIO-API-DOMAIN>/api/v1/webhooks/notchpay`
5. Copy the public API key and webhook hash into the Vercel API Preview environment only. Never put either key in Android, the Admin web app, GitHub or a screenshot.
6. Set `NOTCHPAY_ENVIRONMENT=test` during acceptance tests.
7. Run a test payment and verify: signed callback, server-side provider status lookup, exact XAF amount, unique event handling, payment status and dispatch activation.
8. Only after a complete test cycle and written approval should the merchant issue live credentials and the environment be changed to live.

Server environment names:
- `NOTCHPAY_PUBLIC_KEY`
- `NOTCHPAY_WEBHOOK_HASH`
- `NOTCHPAY_ENVIRONMENT`
- `NETTIO_PAYMENT_CALLBACK_URL`

### 3. SasPay merchant API contract

SasPay's public materials indicate Cameroon payment coverage, but the public pages available during implementation do not provide a complete authenticated merchant API specification for checkout creation, transaction lookup and webhook signatures.

1. Ask SasPay for its current Cameroon merchant/API integration pack.
2. Request the exact test and production API base URLs; authentication scheme; XAF amount format; request/response fields; transaction lookup endpoint; webhook signature algorithm, headers and sample payloads.
3. Ask for explicit confirmation that marketplace collections for independent service partners are allowed.
4. Share the documentation (not the API secrets) for integration review.
5. Do not enable SasPay checkout until those details have been verified. The current implementation intentionally fails closed.

### 4. SMS provider for customer OTP

No SMS provider or credentials have been supplied. Customer registration therefore fails closed rather than pretending an OTP was sent.

1. Choose an SMS aggregator that supports Cameroon (+237), transactional OTP messages and delivery reports.
2. Create the sender account and complete sender-ID approval if required.
3. Request sandbox credentials and the delivery API specification.
4. Provide the exact provider name, API URL, authentication scheme, sender ID and a test destination. Keep all secret tokens private.
5. Configure the backend-only SMS environment variables after the adapter has been implemented and tested.

### 5. Customer domain and Android release identity

1. Choose and purchase the domain you want Nettio to use.
2. Add the domain to Vercel API and Admin projects and complete the DNS records Vercel displays.
3. Configure the API callback URL to use the final HTTPS API domain.
4. Configure allowed customer and admin origins with the exact HTTPS origins only.
5. Confirm the Android application ID and signing-key ownership before the first public Play Store release. Keep the keystore and passwords off GitHub.

### 6. First super administrator

Do not create a generic or shared default password.

1. Wait until the latest Admin Preview is deployed and its `/setup-admin` page is verified.
2. Confirm the staging bootstrap status says setup is required and no active bootstrap token exists.
3. Issue a single-use bootstrap token with a short expiry, storing only its SHA-256 hash in the staging database.
4. Open the setup link on your own device, enter your email and name, create a unique password of at least 14 characters, and enrol an authenticator app.
5. Save all recovery codes offline in a secure place. Do not send them in a chat or screenshot.
6. Sign out and sign in again using the authenticator code. Confirm normal staff signup remains closed.
7. Invite other staff with named roles and least-privilege permissions. Never share the super-admin account.

### 7. Service-area, prices and partner readiness

The staging catalogue contains seeded services but no live operational coverage/pricing has been approved. Do not make up prices or claim providers are available.

For every launch neighborhood:
1. Verify partner identity/business documents and relevant permits.
2. Configure the partner's real service capabilities, capacity, radius and weekly availability.
3. Add the service area and validate that the partner can actually cover it.
4. Set a real customer price in XAF that accounts for partner cost, delivery/transport, fees, platform margin and taxes.
5. Publish the price only after operations approves it.
6. Activate partner job acceptance only after the service capability, active area, published customer price and availability checks pass.
7. Run a small controlled test with a real partner before opening the neighborhood to customers.

Do not activate all 20 seeded catalogue services by default.

### 8. Legal, trust and operations

Before public launch, obtain Cameroon-qualified review of the service terms, privacy notice, customer refunds/cancellations, partner agreements, liability boundaries, tax/accounting, employment/contractor classification, waste permits/disposal evidence, document retention and customer complaint handling. Verify the operating permits required for each actual waste operator and disposal site.

## Pre-release test sequence

1. GitHub Actions: API build, Admin build and Android `assembleDebug` all pass on the exact same feature-branch head.
2. Neon: migration checks run only on `nettio-platform-build`; public-table RLS and least-privilege function grants remain enabled.
3. API: health, customer OTP (sandbox), sign-in, refresh, booking idempotency, price enforcement, partner verification and partner status transitions.
4. Payments: provider test checkout, webhook signature rejection, duplicate event replay, amount mismatch review, success/failed/cancelled events and no dispatch before verified payment.
5. Documents: private upload, size/MIME/signature rejection, ownership checks, signed download expiry, access audit and human review.
6. Partner: capability, coverage, availability, offers, accept/decline, status progression and completion counter.
7. Admin: role restrictions, TOTP enforcement, partner activation checks, refund approval (without implying a refund moved), payout approval (without implying a transfer moved), support and audit.
8. Android: low-end device testing, poor network/retry, French/English review, payment return, session logout/refresh and handover proof.
9. Only after the above, prepare a production rollout plan with backup/rollback and ask for explicit approval before applying production migrations or promoting Vercel.

## Important separation

- A payment redirect is not proof of payment.
- Payment success is not provider acceptance.
- Provider proximity is not a road ETA.
- Partner verification is not operational activation.
- Refund approval is not a completed refund.
- Payout approval is not a completed Mobile Money transfer.
- An environmental report referral is not a promise that Nettio or the authority will immediately clean the location.
- A document upload is not verification; staff must review it.
