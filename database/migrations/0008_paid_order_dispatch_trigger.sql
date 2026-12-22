-- Dispatch activation after verified payment.
-- Provider acceptance remains a separate event/status from payment confirmation.

CREATE OR REPLACE FUNCTION public.confirm_payment(pv text, ev text, ref text, amt integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE pay payments;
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

  UPDATE payments SET status='successful' WHERE id=pay.id;
  UPDATE orders
     SET status='received',updated_at=now()
   WHERE id=pay.order_id AND status='pending_payment' AND total_xaf=amt;
  RETURN FOUND;
END
$function$;

CREATE OR REPLACE FUNCTION public.create_dispatch_after_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE first_radius numeric(7,2);
BEGIN
  IF NEW.status='received' AND OLD.status='pending_payment' THEN
    SELECT COALESCE(p.first_offer_radius_km,3)
      INTO first_radius
      FROM dispatch_policies p
     WHERE (p.service_id=NEW.service_id OR p.service_id IS NULL)
       AND (p.area_id=NEW.area_id OR p.area_id IS NULL)
       AND (p.service_id IS NOT NULL OR p.area_id IS NOT NULL)
     ORDER BY
       CASE WHEN p.service_id=NEW.service_id AND p.area_id=NEW.area_id THEN 0
            WHEN p.service_id=NEW.service_id AND p.area_id IS NULL THEN 1
            WHEN p.service_id IS NULL AND p.area_id=NEW.area_id THEN 2 ELSE 3 END
     LIMIT 1;

    INSERT INTO dispatch_requests(order_id,service_id,area_id,requested_by,status,matching_radius_km)
    VALUES(NEW.id,NEW.service_id,NEW.area_id,NEW.customer_id,'received',COALESCE(first_radius,3))
    ON CONFLICT(order_id) DO NOTHING;

    INSERT INTO order_status_events(order_id,actor_type,status,public_message_en,public_message_fr,metadata)
    VALUES(
      NEW.id,'system','received',
      'Payment received. Nettio is preparing to find a suitable provider.',
      'Paiement reçu. Nettio prépare la recherche d’un prestataire adapté.',
      jsonb_build_object('payment_confirmed',true)
    );
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS orders_payment_dispatch_trigger ON public.orders;
CREATE TRIGGER orders_payment_dispatch_trigger
AFTER UPDATE OF status ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.create_dispatch_after_payment();

CREATE INDEX IF NOT EXISTS dispatch_requests_order_status_idx
 ON public.dispatch_requests(order_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS partner_capabilities_service_enabled_idx
 ON public.partner_capabilities(service_id,enabled,partner_id);
CREATE INDEX IF NOT EXISTS partner_coverage_area_enabled_idx
 ON public.partner_coverage(area_id,enabled,partner_id);
CREATE INDEX IF NOT EXISTS dispatch_offers_expiry_idx
 ON public.dispatch_offers(status,expires_at);
