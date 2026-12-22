-- Secure one-time field-agent custody confirmation.
ALTER TABLE public.logistics_tasks
  ADD COLUMN IF NOT EXISTS assigned_by text,
  ADD COLUMN IF NOT EXISTS pickup_pin_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivery_pin_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS pickup_pin_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_pin_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pickup_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivery_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS failure_reason text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='logistics_tasks_pickup_pin_attempts_check') THEN
    ALTER TABLE public.logistics_tasks ADD CONSTRAINT logistics_tasks_pickup_pin_attempts_check CHECK (pickup_pin_attempts >= 0 AND pickup_pin_attempts <= 5);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='logistics_tasks_delivery_pin_attempts_check') THEN
    ALTER TABLE public.logistics_tasks ADD CONSTRAINT logistics_tasks_delivery_pin_attempts_check CHECK (delivery_pin_attempts >= 0 AND delivery_pin_attempts <= 5);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS logistics_tasks_agent_active_idx
  ON public.logistics_tasks(agent_id,status,created_at DESC);
