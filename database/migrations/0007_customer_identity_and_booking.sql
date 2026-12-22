-- Nettio customer identity, sessions and booking support.
-- Additive and tested only on nettio-platform-build. No production migration.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS phone_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active','suspended','disabled')),
  ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'en'
    CHECK (locale IN ('en','fr')),
  ADD COLUMN IF NOT EXISTS last_login_at timestamptz;

ALTER TABLE public.credentials
  ADD COLUMN IF NOT EXISTS password_updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS payment_due_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS orders_customer_idempotency_uidx
  ON public.orders(customer_id,idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS nettio_auth.customer_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL CHECK (phone ~ '^\+237[26][0-9]{8}$'),
  purpose text NOT NULL CHECK (purpose IN ('signup','password_reset','phone_change')),
  otp_hash text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','verified','failed','expired','locked')),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 10),
  send_attempts smallint NOT NULL DEFAULT 1 CHECK (send_attempts BETWEEN 1 AND 5),
  expires_at timestamptz NOT NULL,
  sent_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_otp_phone_idx
  ON nettio_auth.customer_otp_challenges(phone,purpose,created_at DESC);
CREATE INDEX IF NOT EXISTS customer_otp_expiry_idx
  ON nettio_auth.customer_otp_challenges(status,expires_at);

CREATE TABLE IF NOT EXISTS nettio_auth.customer_phone_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL CHECK (phone ~ '^\+237[26][0-9]{8}$'),
  proof_hash text NOT NULL UNIQUE,
  purpose text NOT NULL CHECK (purpose IN ('signup','password_reset','phone_change')),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_phone_proofs_phone_idx
  ON nettio_auth.customer_phone_proofs(phone,created_at DESC);

CREATE TABLE IF NOT EXISTS nettio_auth.customer_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  refresh_token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  replaced_by uuid REFERENCES nettio_auth.customer_sessions(id),
  device_label text,
  user_agent text,
  last_ip inet
);
CREATE INDEX IF NOT EXISTS customer_sessions_user_idx
  ON nettio_auth.customer_sessions(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS customer_sessions_active_idx
  ON nettio_auth.customer_sessions(user_id,expires_at) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS nettio_auth.customer_auth_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id),
  phone text,
  event_type text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('success','failure','locked','denied')),
  reason_code text,
  ip_hash text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_auth_events_phone_idx
  ON nettio_auth.customer_auth_events(phone,created_at DESC);

CREATE TABLE IF NOT EXISTS nettio_auth.customer_idempotency (
  customer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  response_body jsonb,
  resource_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(customer_id,idempotency_key)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'customer_otp_challenges','customer_phone_proofs','customer_sessions',
    'customer_auth_events','customer_idempotency'
  ] LOOP
    EXECUTE format('ALTER TABLE nettio_auth.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('DROP POLICY IF EXISTS nettio_backend_only ON nettio_auth.%I',t);
    EXECUTE format('CREATE POLICY nettio_backend_only ON nettio_auth.%I FOR ALL TO nettio_backend USING (true) WITH CHECK (true)',t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON nettio_auth.%I TO nettio_backend',t);
  END LOOP;
END $$;

-- Booking function may only be invoked by the backend after it has validated the
-- signed customer token and set app.user_id transaction-locally.
GRANT EXECUTE ON FUNCTION public.create_order(uuid,uuid,numeric) TO nettio_backend;
GRANT SELECT, INSERT, UPDATE ON public.users TO nettio_backend;
GRANT SELECT, INSERT, UPDATE ON public.credentials TO nettio_backend;
GRANT SELECT, INSERT, UPDATE ON public.orders TO nettio_backend;
GRANT SELECT, INSERT, UPDATE ON public.payments TO nettio_backend;
GRANT SELECT, INSERT, UPDATE ON public.dispatch_requests TO nettio_backend;
GRANT SELECT, INSERT, UPDATE ON public.order_status_events TO nettio_backend;
