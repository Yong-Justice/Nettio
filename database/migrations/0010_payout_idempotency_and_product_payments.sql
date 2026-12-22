-- Idempotent payout settlement items and product-order payment linkage.
ALTER TABLE public.partner_payout_items ADD CONSTRAINT partner_payout_items_order_fk UNIQUE(order_id);
ALTER TABLE public.payments ALTER COLUMN order_id DROP NOT NULL;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS product_order_id uuid REFERENCES public.customer_product_orders(id);
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_order_xor_product_order_check;
ALTER TABLE public.payments ADD CONSTRAINT payments_order_xor_product_order_check
  CHECK ((order_id IS NOT NULL AND product_order_id IS NULL) OR (order_id IS NULL AND product_order_id IS NOT NULL));
CREATE INDEX IF NOT EXISTS payments_product_order_idx ON public.payments(product_order_id);
