-- Email-first customer identity and profile support.
-- Apply to the isolated Nettio staging/build branch first. Do not run on production
-- until the migration and customer flows have been verified.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS city text;

-- Phone is an optional contact field, not the customer account identifier.
ALTER TABLE public.users ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_phone_check;
ALTER TABLE public.users
  ADD CONSTRAINT users_phone_check
  CHECK (phone IS NULL OR phone ~ '^\\+237[26][0-9]{8}$');

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uidx
  ON public.users (lower(email))
  WHERE email IS NOT NULL;

ALTER TABLE nettio_auth.customer_auth_events
  ADD COLUMN IF NOT EXISTS email text;
CREATE INDEX IF NOT EXISTS customer_auth_events_email_idx
  ON nettio_auth.customer_auth_events (lower(email), created_at DESC)
  WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS nettio_auth.customer_email_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('signup','password_reset','email_change')),
  otp_hash text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','sent','verified','failed','expired','locked')),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 10),
  expires_at timestamptz NOT NULL,
  sent_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_email_otp_email_idx
  ON nettio_auth.customer_email_otp_challenges (lower(email), purpose, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_email_otp_expiry_idx
  ON nettio_auth.customer_email_otp_challenges (status, expires_at);

CREATE TABLE IF NOT EXISTS nettio_auth.customer_email_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  proof_hash text NOT NULL UNIQUE,
  purpose text NOT NULL CHECK (purpose IN ('signup','password_reset','email_change')),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_email_proofs_email_idx
  ON nettio_auth.customer_email_proofs (lower(email), created_at DESC);

ALTER TABLE nettio_auth.customer_email_otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE nettio_auth.customer_email_proofs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nettio_backend_only ON nettio_auth.customer_email_otp_challenges;
CREATE POLICY nettio_backend_only ON nettio_auth.customer_email_otp_challenges
  FOR ALL TO nettio_backend USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS nettio_backend_only ON nettio_auth.customer_email_proofs;
CREATE POLICY nettio_backend_only ON nettio_auth.customer_email_proofs
  FOR ALL TO nettio_backend USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON nettio_auth.customer_email_otp_challenges TO nettio_backend;
GRANT SELECT, INSERT, UPDATE, DELETE ON nettio_auth.customer_email_proofs TO nettio_backend;
