-- Add provider checkout-session data without storing payment secrets.
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS provider_transaction_id text,
  ADD COLUMN IF NOT EXISTS checkout_url text,
  ADD COLUMN IF NOT EXISTS checkout_created_at timestamptz,
  ADD COLUMN IF NOT EXISTS customer_email text;

CREATE UNIQUE INDEX IF NOT EXISTS payments_provider_transaction_uidx
  ON public.payments(provider, provider_transaction_id)
  WHERE provider_transaction_id IS NOT NULL;

-- Keep SECURITY DEFINER entry points callable only by the server-side roles.
REVOKE ALL ON FUNCTION public.confirm_payment(text,text,text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirm_payment(text,text,text,integer) TO nettio_backend;
REVOKE ALL ON FUNCTION public.create_order(uuid,uuid,numeric) FROM PUBLIC, nettio_app;
GRANT EXECUTE ON FUNCTION public.create_order(uuid,uuid,numeric) TO nettio_backend;
-- Trigger functions do not need direct public invocation.
REVOKE ALL ON FUNCTION public.create_dispatch_after_payment() FROM PUBLIC;
