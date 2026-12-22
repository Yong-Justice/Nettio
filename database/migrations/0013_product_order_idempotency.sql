ALTER TABLE public.customer_product_orders ADD COLUMN IF NOT EXISTS idempotency_key text;
CREATE UNIQUE INDEX IF NOT EXISTS customer_product_orders_idempotency_uidx
 ON public.customer_product_orders(customer_id,idempotency_key) WHERE idempotency_key IS NOT NULL;
