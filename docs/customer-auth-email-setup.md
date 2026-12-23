# Nettio customer email authentication

## Current implementation

Customer accounts are email-first. Registration collects a full name, email address, city, password, and an optional Cameroon phone number. The email address must be verified before the account is created. Existing phone-only accounts can still sign in with the phone number they originally registered.

Neon Postgres stores customer identity and account data in `public.users`, password hashes in `public.credentials`, and the one-time email challenges, verification proofs, and sessions in the restricted `nettio_auth` schema. Verification challenges and proofs are stored as HMAC/SHA-256 hashes, not as plain-text codes or proof tokens.

The customer verification emails are sent by the API through the Resend REST API. Neon is the database and auth-data backend; Postgres itself is not an email server. Neon Managed Better Auth has a separate SMTP-provider configuration, but these custom customer-auth routes do not use that Managed Auth mailer.

## Required API environment variables

Configure these only on the **nettio-api** Vercel project. Do not put email credentials in the Android application or the Admin browser bundle.

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Secret Resend API key with email-sending permission. |
| `RESEND_FROM_EMAIL` | Verified sender, for example `Nettio <auth@your-verified-domain.example>`. |
| `CUSTOMER_TOKEN_SECRET` | Existing server-only HMAC secret; at least 32 characters. |
| `DATABASE_SERVER_URL` | Existing server-only connection string for the Nettio backend role. |

Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` in both Preview and Production environments as appropriate. Use a separate Resend key for non-production where practical. The sender domain must be verified in Resend before sending to arbitrary customer email addresses.

## Email flow

1. The app requests a signup code at `POST /api/v1/customer/auth/otp/request` with `email` and `purpose: "signup"`.
2. The API creates a six-digit code that expires after five minutes, stores only its HMAC hash, and sends the code using Resend.
3. The app verifies the code at `POST /api/v1/customer/auth/otp/verify`. The API returns a short-lived verification proof.
4. The app submits the proof with name, email, city, password and optional phone to `POST /api/v1/customer/auth/register`.
5. Password reset uses the same email-code mechanism with `purpose: "password_reset"` and `POST /api/v1/customer/auth/password-reset`. A successful reset revokes existing customer sessions.

Email codes are rate limited and expire. Never log or return the plaintext code, Resend API key, password, access token, refresh token, or verification proof.

## Database rollout

Migration `0018_customer_email_identity_and_profile.sql` has been applied to the isolated `nettio-platform-build` staging branch and its new email tables have row-level security enabled with backend-only policies. It has **not** been applied to the production branch. Apply it to production only after the full staged customer registration, sign-in, profile, password-reset, reporting and support flows have been verified and the production database connection is available.
