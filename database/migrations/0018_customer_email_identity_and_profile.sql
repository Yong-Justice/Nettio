-- Email-first customer identity backed by Neon Managed Better Auth.
-- Neon Managed Auth owns OTP generation, verification and password reset email delivery.
-- This migration only links Neon identities to Nettio marketplace profiles and preserves
-- one-time server-side registration proofs. It intentionally creates no custom OTP tables.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS neon_auth_user_id text,
  ADD COLUMN IF NOT EXISTS city text;

-- Phone is an optional contact field, not the customer account identifier.
ALTER TABLE public.users ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_phone_check;
ALTER TABLE public.users
  ADD CONSTRAINT users_phone_check
  CHECK (phone IS NULL OR phone ~ '^\+237[26][0-9]{8}$');

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uidx
  ON public.users (lower(email))
  WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_neon_auth_user_uidx
  ON public.users (neon_auth_user_id)
  WHERE neon_auth_user_id IS NOT NULL;

ALTER TABLE nettio_auth.customer_auth_events
  ADD COLUMN IF NOT EXISTS email text;
CREATE INDEX IF NOT EXISTS customer_auth_events_email_idx
  ON nettio_auth.customer_auth_events (lower(email), created_at DESC)
  WHERE email IS NOT NULL;

-- The app receives only a short-lived one-time proof after Neon confirms the OTP.
-- The underlying OTP itself remains exclusively in Neon Managed Auth.
CREATE TABLE IF NOT EXISTS nettio_auth.customer_email_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  neon_auth_user_id text,
  proof_hash text NOT NULL UNIQUE,
  purpose text NOT NULL CHECK (purpose IN ('signup','password_reset','email_change')),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE nettio_auth.customer_email_proofs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nettio_backend_only ON nettio_auth.customer_email_proofs;
CREATE POLICY nettio_backend_only ON nettio_auth.customer_email_proofs
  FOR ALL TO nettio_backend USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON nettio_auth.customer_email_proofs TO nettio_backend;
