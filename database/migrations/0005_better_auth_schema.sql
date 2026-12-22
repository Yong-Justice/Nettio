-- Nettio Better Auth schema (pinned to better-auth 1.7.31)
-- Generated from the documented Kysely/PostgreSQL model and enabled plugins.
-- Additive migration; only apply to the nettio-platform-build branch before review.

CREATE SCHEMA IF NOT EXISTS nettio_auth;

CREATE TABLE IF NOT EXISTS nettio_auth."user" (
  "id" text PRIMARY KEY,
  "name" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL DEFAULT false,
  "image" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  "role" text NOT NULL DEFAULT 'user',
  "banned" boolean NOT NULL DEFAULT false,
  "banReason" text,
  "banExpires" timestamptz,
  "twoFactorEnabled" boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS nettio_auth."session" (
  "id" text PRIMARY KEY,
  "expiresAt" timestamptz NOT NULL,
  "token" text NOT NULL UNIQUE,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text NOT NULL REFERENCES nettio_auth."user"("id") ON DELETE CASCADE,
  "impersonatedBy" text
);
CREATE INDEX IF NOT EXISTS nettio_session_user_idx ON nettio_auth."session"("userId");
CREATE INDEX IF NOT EXISTS nettio_session_expires_idx ON nettio_auth."session"("expiresAt");

CREATE TABLE IF NOT EXISTS nettio_auth."account" (
  "id" text PRIMARY KEY,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL REFERENCES nettio_auth."user"("id") ON DELETE CASCADE,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  "scope" text,
  "password" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS nettio_account_user_idx ON nettio_auth."account"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS nettio_account_provider_identity_uidx
  ON nettio_auth."account"("providerId","accountId");

CREATE TABLE IF NOT EXISTS nettio_auth."verification" (
  "id" text PRIMARY KEY,
  "identifier" text NOT NULL,
  "value" text NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS nettio_verification_identifier_idx
  ON nettio_auth."verification"("identifier");

CREATE TABLE IF NOT EXISTS nettio_auth."twoFactor" (
  "id" text PRIMARY KEY,
  "secret" text NOT NULL,
  "backupCodes" text NOT NULL,
  "userId" text NOT NULL REFERENCES nettio_auth."user"("id") ON DELETE CASCADE,
  "verified" boolean NOT NULL DEFAULT false,
  "failedVerificationCount" integer NOT NULL DEFAULT 0,
  "lockedUntil" timestamptz,
  UNIQUE("userId")
);

CREATE TABLE IF NOT EXISTS nettio_auth."rateLimit" (
  "id" text PRIMARY KEY,
  "key" text NOT NULL UNIQUE,
  "count" integer NOT NULL DEFAULT 0,
  "lastRequest" bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS nettio_rate_limit_last_request_idx
  ON nettio_auth."rateLimit"("lastRequest");

-- The admin and TOTP plugins use these fields/tables. App staff authorization
-- remains in staff_members and staff_role_permissions, not Better Auth's global admin role.
ALTER TABLE nettio_auth.staff_members
  ADD CONSTRAINT staff_members_auth_user_fk
  FOREIGN KEY (auth_user_id) REFERENCES nettio_auth."user"("id") ON DELETE CASCADE;

-- The policy was created after the 0004 public-table RLS pass, so explicitly
-- place it behind the server-only backend role.
ALTER TABLE public.dispatch_policies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nettio_backend_server_access ON public.dispatch_policies;
CREATE POLICY nettio_backend_server_access ON public.dispatch_policies
  FOR ALL TO nettio_backend USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dispatch_policies TO nettio_backend;
