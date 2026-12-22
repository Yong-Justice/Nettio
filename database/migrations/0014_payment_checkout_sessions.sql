-- Add provider checkout-session data without storing payment secrets.
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS provider_transaction_id text,
  ADD COLUMN IF NOT EXISTS checkout_url text,
  ADD COLUMN IF NOT EXISTS checkout_created_at timestamptz,
  ADD COLUMN IF NOT EXISTS customer_email text;

CREATE UNIQUE INDEX IF NOT EXISTS payments_provider_transaction_uidx
  ON public.payments(provider, provider_transaction_id)
  WHERE provider_transaction_id IS NOT NULL;

-- Payment webhook handlers execute this restricted SECURITY DEFINER function.
GRANT EXECUTE ON FUNCTION public.confirm_payment(text,text,text,integer) TO nettio_backend;
