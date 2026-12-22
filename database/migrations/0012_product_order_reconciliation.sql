-- Product sourcing, supplier procurement and payment reconciliation.
ALTER TABLE public.customer_product_orders
  ADD COLUMN IF NOT EXISTS area_id uuid REFERENCES public.service_areas(id);
ALTER TABLE public.supplier_purchase_orders
  ADD COLUMN IF NOT EXISTS customer_product_order_id uuid REFERENCES public.customer_product_orders(id);
CREATE INDEX IF NOT EXISTS supplier_purchase_order_customer_product_idx
  ON public.supplier_purchase_orders(customer_product_order_id);

CREATE OR REPLACE FUNCTION public.confirm_payment(pv text, ev text, ref text, amt integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE pay payments;
DECLARE changed boolean := false;
BEGIN
  INSERT INTO webhook_events(provider,event_id) VALUES(pv,ev)
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;

  SELECT * INTO pay FROM payments
   WHERE reference=ref AND provider=pv
   FOR UPDATE;
  IF NOT FOUND OR pay.status<>'pending' THEN RETURN false; END IF;

  IF pay.amount_xaf<>amt THEN
    UPDATE payments SET status='review' WHERE id=pay.id;
    RETURN false;
  END IF;

  IF pay.order_id IS NOT NULL THEN
    UPDATE payments SET status='successful' WHERE id=pay.id;
    UPDATE orders SET status='received',updated_at=now()
      WHERE id=pay.order_id AND status='pending_payment' AND total_xaf=amt;
    changed := FOUND;
  ELSIF pay.product_order_id IS NOT NULL THEN
    UPDATE payments SET status='successful' WHERE id=pay.id;
    UPDATE customer_product_orders
       SET status='procurement'
     WHERE id=pay.product_order_id AND status IN ('requested','awaiting_supplier')
       AND total_xaf=amt;
    changed := FOUND;
  END IF;

  IF NOT changed THEN
    UPDATE payments SET status='review' WHERE id=pay.id;
    RETURN false;
  END IF;
  RETURN true;
END
$function$;
