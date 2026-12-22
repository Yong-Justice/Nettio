-- Turn customer-visible booking timeline events into in-app notifications.
CREATE OR REPLACE FUNCTION public.create_customer_status_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE customer uuid;
DECLARE booking_ref text;
BEGIN
  IF NEW.actor_type = 'customer' THEN
    RETURN NEW;
  END IF;

  SELECT o.customer_id,o.booking_reference
    INTO customer,booking_ref
    FROM public.orders o
   WHERE o.id=NEW.order_id;

  IF customer IS NULL OR (
       COALESCE(NEW.public_message_en,'')='' AND
       COALESCE(NEW.public_message_fr,'')=''
     ) THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.notification_events
    (recipient_user_id,channel,event_type,title_en,title_fr,body_en,body_fr,payload,delivery_status,sent_at)
  VALUES
    (customer,'in_app','booking.status.'||NEW.status,
     'Booking update','Mise à jour de réservation',
     NEW.public_message_en,NEW.public_message_fr,
     jsonb_build_object('order_id',NEW.order_id,'booking_reference',booking_ref,'status',NEW.status),
     'sent',now());

  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION public.create_customer_status_notification() FROM PUBLIC;

DROP TRIGGER IF EXISTS order_status_customer_notification_trigger ON public.order_status_events;
CREATE TRIGGER order_status_customer_notification_trigger
AFTER INSERT ON public.order_status_events
FOR EACH ROW
EXECUTE FUNCTION public.create_customer_status_notification();
