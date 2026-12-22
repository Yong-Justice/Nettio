-- Nettio commercial operations and remaining marketplace domains.
-- Additive only. Apply to nettio-platform-build, test, then review before production.

-- Better Auth core/plugin tables are private to the backend. The backend login is
-- non-superuser and has no BYPASSRLS; app authorization is enforced in handlers.
DO $$
DECLARE t text;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables WHERE schemaname='nettio_auth'
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON nettio_auth.%I TO nettio_backend', t);
    EXECUTE format('ALTER TABLE nettio_auth.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS nettio_backend_only ON nettio_auth.%I', t);
    EXECUTE format('CREATE POLICY nettio_backend_only ON nettio_auth.%I FOR ALL TO nettio_backend USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA nettio_auth TO nettio_backend;
ALTER DEFAULT PRIVILEGES FOR ROLE nettio_backend IN SCHEMA nettio_auth
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO nettio_backend;

CREATE TABLE IF NOT EXISTS public.partner_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (document_type IN (
    'national_id','business_registration','tax_document','ni u','insurance',
    'waste_authorisation','disposal_agreement','equipment_proof','other'
  )),
  storage_key text NOT NULL,
  original_filename text,
  mime_type text,
  file_size_bytes bigint CHECK (file_size_bytes >= 0),
  review_status text NOT NULL DEFAULT 'pending_review'
    CHECK (review_status IN ('pending_review','approved','rejected','expired')),
  expires_at date,
  reviewed_by text,
  reviewed_at timestamptz,
  reviewer_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS partner_documents_partner_idx ON public.partner_documents(partner_id,created_at DESC);

CREATE TABLE IF NOT EXISTS public.field_agent_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.field_agents(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (document_type IN ('national_id','driving_licence','vehicle_document','insurance','other')),
  storage_key text NOT NULL,
  original_filename text,
  review_status text NOT NULL DEFAULT 'pending_review'
    CHECK (review_status IN ('pending_review','approved','rejected','expired')),
  expires_at date,
  reviewed_by text,
  reviewed_at timestamptz,
  reviewer_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS field_agent_documents_agent_idx ON public.field_agent_documents(agent_id,created_at DESC);

CREATE TABLE IF NOT EXISTS public.field_agent_credential_issuance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.field_agents(id),
  credential_type text NOT NULL CHECK (credential_type IN ('uniform','photo_id','badge','qr_card','vehicle_sticker')),
  serial_number text NOT NULL UNIQUE,
  issued_at timestamptz NOT NULL DEFAULT now(),
  issued_by text NOT NULL,
  expires_at date,
  returned_at timestamptz,
  revoked_at timestamptz,
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','returned','revoked','lost')),
  notes text
);
CREATE INDEX IF NOT EXISTS field_agent_credential_agent_idx
  ON public.field_agent_credential_issuance(agent_id,issued_at DESC);

CREATE TABLE IF NOT EXISTS public.supplier_purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL REFERENCES public.product_suppliers(id),
  purchase_reference text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft','submitted','supplier_confirmed','partially_received','received','cancelled','disputed'
  )),
  currency_code text NOT NULL DEFAULT 'XAF' CHECK (currency_code='XAF'),
  subtotal_cost_xaf integer NOT NULL DEFAULT 0 CHECK (subtotal_cost_xaf >= 0),
  delivery_cost_xaf integer NOT NULL DEFAULT 0 CHECK (delivery_cost_xaf >= 0),
  total_cost_xaf integer NOT NULL DEFAULT 0 CHECK (total_cost_xaf >= 0),
  expected_at timestamptz,
  received_at timestamptz,
  created_by text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.supplier_purchase_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id uuid NOT NULL REFERENCES public.supplier_purchase_orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.catalog_products(id),
  quantity numeric(12,2) NOT NULL CHECK (quantity > 0),
  unit_cost_xaf integer NOT NULL CHECK (unit_cost_xaf > 0),
  received_quantity numeric(12,2) NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
  line_cost_xaf integer NOT NULL CHECK (line_cost_xaf >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customer_product_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.users(id),
  order_reference text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN (
    'requested','awaiting_supplier','procurement','ready_for_delivery','out_for_delivery',
    'delivered','cancelled','refunded','disputed'
  )),
  currency_code text NOT NULL DEFAULT 'XAF' CHECK (currency_code='XAF'),
  subtotal_xaf integer NOT NULL CHECK (subtotal_xaf >= 0),
  delivery_fee_xaf integer NOT NULL DEFAULT 0 CHECK (delivery_fee_xaf >= 0),
  total_xaf integer NOT NULL CHECK (total_xaf >= 0),
  delivery_address text NOT NULL,
  customer_notes text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.customer_product_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_order_id uuid NOT NULL REFERENCES public.customer_product_orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.catalog_products(id),
  quantity numeric(12,2) NOT NULL CHECK (quantity > 0),
  retail_unit_price_xaf integer NOT NULL CHECK (retail_unit_price_xaf > 0),
  supplier_cost_snapshot_xaf integer CHECK (supplier_cost_snapshot_xaf >= 0),
  product_name_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  line_total_xaf integer NOT NULL CHECK (line_total_xaf >= 0)
);
CREATE INDEX IF NOT EXISTS customer_product_orders_customer_idx
  ON public.customer_product_orders(customer_id,created_at DESC);

CREATE TABLE IF NOT EXISTS public.partner_commission_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid REFERENCES public.services(id),
  area_id uuid REFERENCES public.service_areas(id),
  partner_id uuid REFERENCES public.partner_profiles(id),
  commission_basis text NOT NULL DEFAULT 'percentage'
    CHECK (commission_basis IN ('percentage','fixed','hybrid')),
  commission_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (commission_percent BETWEEN 0 AND 100),
  fixed_fee_xaf integer NOT NULL DEFAULT 0 CHECK (fixed_fee_xaf >= 0),
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz,
  enabled boolean NOT NULL DEFAULT false,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to > effective_from)
);
CREATE INDEX IF NOT EXISTS partner_commission_rules_match_idx
  ON public.partner_commission_rules(service_id,area_id,partner_id,enabled);

CREATE TABLE IF NOT EXISTS public.partner_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partner_profiles(id),
  payout_reference text NOT NULL UNIQUE,
  period_start date,
  period_end date,
  gross_jobs_xaf integer NOT NULL DEFAULT 0 CHECK (gross_jobs_xaf >= 0),
  commission_xaf integer NOT NULL DEFAULT 0 CHECK (commission_xaf >= 0),
  adjustments_xaf integer NOT NULL DEFAULT 0,
  net_payout_xaf integer NOT NULL CHECK (net_payout_xaf >= 0),
  payout_method text CHECK (payout_method IN ('mtn_momo','orange_money','bank_transfer','manual')),
  recipient_phone text,
  recipient_name text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft','approved','processing','paid','failed','held','cancelled'
  )),
  provider_reference text,
  approved_by text,
  approved_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.partner_payout_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payout_id uuid NOT NULL REFERENCES public.partner_payouts(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id),
  gross_amount_xaf integer NOT NULL CHECK (gross_amount_xaf >= 0),
  commission_amount_xaf integer NOT NULL CHECK (commission_amount_xaf >= 0),
  partner_amount_xaf integer NOT NULL CHECK (partner_amount_xaf >= 0),
  calculation_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS partner_payouts_partner_idx
  ON public.partner_payouts(partner_id,created_at DESC);

CREATE TABLE IF NOT EXISTS public.payment_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES public.payments(id),
  refund_reference text NOT NULL UNIQUE,
  amount_xaf integer NOT NULL CHECK (amount_xaf > 0),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN (
    'requested','approved','processing','refunded','failed','rejected'
  )),
  provider_reference text,
  requested_by text,
  reviewed_by text,
  reviewed_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_reference text NOT NULL UNIQUE,
  customer_id uuid REFERENCES public.users(id),
  order_id uuid REFERENCES public.orders(id),
  category text NOT NULL CHECK (category IN (
    'booking','payment','partner','agent','laundry','waste','rental','product','safety','other'
  )),
  subject text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','waiting_customer','resolved','closed')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  assigned_to text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_type text NOT NULL CHECK (sender_type IN ('customer','staff','system')),
  sender_id text,
  message text NOT NULL,
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  internal_only boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_ticket_status_idx ON public.support_tickets(status,priority,created_at DESC);

CREATE TABLE IF NOT EXISTS public.service_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id),
  customer_id uuid NOT NULL REFERENCES public.users(id),
  partner_id uuid REFERENCES public.partner_profiles(id),
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text text,
  moderation_status text NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending','published','hidden','rejected')),
  moderated_by text,
  moderated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.service_complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.orders(id),
  customer_id uuid REFERENCES public.users(id),
  partner_id uuid REFERENCES public.partner_profiles(id),
  category text NOT NULL CHECK (category IN ('quality','late','property_damage','safety','payment','conduct','other')),
  description text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','investigating','action_required','resolved','rejected')),
  resolution text,
  assigned_to text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.environment_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES public.users(id),
  report_type text NOT NULL CHECK (report_type IN (
    'illegal_dumping','overflowing_bin','blocked_drain','litter','burning_waste','other'
  )),
  title text NOT NULL,
  description text,
  address_text text,
  latitude numeric(10,7) CHECK (latitude BETWEEN -90 AND 90),
  longitude numeric(10,7) CHECK (longitude BETWEEN -180 AND 180),
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN (
    'submitted','under_review','referred','campaign','resolved','closed','rejected'
  )),
  referred_to text,
  service_area_id uuid REFERENCES public.service_areas(id),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS environment_reports_status_idx
  ON public.environment_reports(status,created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id uuid REFERENCES public.users(id),
  recipient_staff_id text,
  channel text NOT NULL CHECK (channel IN ('in_app','push','sms','email','whatsapp')),
  event_type text NOT NULL,
  title_en text,
  title_fr text,
  body_en text,
  body_fr text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  delivery_status text NOT NULL DEFAULT 'queued' CHECK (delivery_status IN ('queued','sent','delivered','failed','read','cancelled')),
  provider_reference text,
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (recipient_user_id IS NOT NULL OR recipient_staff_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS notification_events_user_idx
  ON public.notification_events(recipient_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS notification_events_staff_idx
  ON public.notification_events(recipient_staff_id,created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id),
  staff_id text,
  channel text NOT NULL CHECK (channel IN ('in_app','push','sms','email','whatsapp')),
  event_type text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (user_id IS NOT NULL OR staff_id IS NOT NULL),
  UNIQUE NULLS NOT DISTINCT(user_id,staff_id,channel,event_type)
);

CREATE TABLE IF NOT EXISTS public.partner_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partner_profiles(id),
  plan_code text NOT NULL,
  status text NOT NULL DEFAULT 'trial' CHECK (status IN ('trial','active','past_due','paused','cancelled','expired')),
  price_xaf integer NOT NULL DEFAULT 0 CHECK (price_xaf >= 0),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  auto_renew boolean NOT NULL DEFAULT false,
  payment_reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS partner_subscriptions_partner_idx
  ON public.partner_subscriptions(partner_id,created_at DESC);

-- Add exact admin grants and backend policy to all new public operational tables.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'partner_documents','field_agent_documents','field_agent_credential_issuance',
    'supplier_purchase_orders','supplier_purchase_order_items','customer_product_orders',
    'customer_product_order_items','partner_commission_rules','partner_payouts',
    'partner_payout_items','payment_refunds','support_tickets','support_messages',
    'service_reviews','service_complaints','environment_reports','notification_events',
    'notification_preferences','partner_subscriptions'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('DROP POLICY IF EXISTS nettio_backend_server_access ON public.%I',t);
    EXECUTE format('CREATE POLICY nettio_backend_server_access ON public.%I FOR ALL TO nettio_backend USING (true) WITH CHECK (true)',t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO nettio_backend',t);
    EXECUTE format('DROP POLICY IF EXISTS nettio_admin_all ON public.%I',t);
    EXECUTE format('CREATE POLICY nettio_admin_all ON public.%I TO nettio_admin USING (true) WITH CHECK (true)',t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO nettio_admin',t);
  END LOOP;
END $$;

INSERT INTO nettio_auth.staff_role_permissions(role,permission) VALUES
 ('super_admin','refunds.manage'),('super_admin','subscriptions.manage'),
 ('super_admin','notifications.manage'),('super_admin','environment.view'),
 ('super_admin','environment.manage'),('super_admin','support.manage'),
 ('admin','refunds.manage'),('admin','subscriptions.manage'),('admin','notifications.manage'),
 ('operations_manager','support.manage'),('operations_manager','notifications.manage'),
 ('dispatcher','notifications.manage'),('finance_admin','refunds.manage'),
 ('finance_admin','subscriptions.manage'),('support','notifications.manage'),
 ('moderator','environment.view'),('moderator','environment.manage'),
 ('marketing','notifications.manage')
ON CONFLICT DO NOTHING;
