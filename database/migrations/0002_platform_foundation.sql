-- Nettio platform foundation
-- Additive migration. Apply to production only after staging verification.
-- Money is stored as integer XAF. Private provider/supplier data is admin-only.

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS description_en text,
  ADD COLUMN IF NOT EXISTS description_fr text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.services DROP CONSTRAINT IF EXISTS services_division_check;
ALTER TABLE public.services ADD CONSTRAINT services_division_check
  CHECK (division = ANY (ARRAY[
    'waste','home_cleaning','office_cleaning','specialist','laundry','rental',
    'products','event_cleaning','institutional_cleaning','logistics','environment'
  ]));

ALTER TABLE public.service_areas
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS service_radius_km numeric(7,2),
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.area_prices
  ADD COLUMN IF NOT EXISTS currency_code text NOT NULL DEFAULT 'XAF',
  ADD COLUMN IF NOT EXISTS pricing_basis text NOT NULL DEFAULT 'unit',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS booking_reference text,
  ADD COLUMN IF NOT EXISTS service_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS address_text text,
  ADD COLUMN IF NOT EXISTS customer_notes text,
  ADD COLUMN IF NOT EXISTS scheduled_for timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check CHECK (status = ANY (ARRAY[
  'pending_payment','received','finding_provider','provider_confirmed',
  'agent_assigned','on_the_way','in_progress','ready_for_return',
  'confirmed','completed','cancelled','failed'
]));

CREATE UNIQUE INDEX IF NOT EXISTS orders_booking_reference_uidx
  ON public.orders(booking_reference) WHERE booking_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.partner_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid UNIQUE REFERENCES public.users(id),
  display_name text NOT NULL,
  legal_name text,
  partner_type text NOT NULL CHECK (partner_type IN
    ('individual','business','cleaning_team','laundry','waste_operator','equipment_rental','product_supplier','institutional_operator')),
  phone text,
  email text,
  verification_status text NOT NULL DEFAULT 'pending_review'
    CHECK (verification_status IN ('draft','pending_review','verified','rejected','suspended')),
  operating_status text NOT NULL DEFAULT 'paused'
    CHECK (operating_status IN ('active','paused','suspended')),
  accepting_jobs boolean NOT NULL DEFAULT false,
  service_capacity integer NOT NULL DEFAULT 1 CHECK (service_capacity > 0),
  response_sla_seconds integer NOT NULL DEFAULT 180 CHECK (response_sla_seconds BETWEEN 30 AND 3600),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.partner_capabilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id),
  pricing_mode text NOT NULL CHECK (pricing_mode IN
    ('fixed','unit','hourly','weight','per_item','per_bin','per_route','site_quote','inspection_required')),
  partner_base_price_xaf integer CHECK (partner_base_price_xaf >= 0),
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(partner_id, service_id)
);

CREATE TABLE IF NOT EXISTS public.partner_coverage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  area_id uuid NOT NULL REFERENCES public.service_areas(id),
  radius_km numeric(7,2) NOT NULL DEFAULT 3 CHECK (radius_km > 0),
  priority integer NOT NULL DEFAULT 100,
  enabled boolean NOT NULL DEFAULT true,
  UNIQUE(partner_id, area_id)
);

CREATE TABLE IF NOT EXISTS public.partner_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  starts_at time NOT NULL,
  ends_at time NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  CHECK (ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS public.partner_location_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partner_profiles(id) ON DELETE CASCADE,
  latitude numeric(10,7) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude numeric(10,7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy_m numeric(8,2),
  captured_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes')
);
CREATE INDEX IF NOT EXISTS partner_location_latest_idx
  ON public.partner_location_updates(partner_id, captured_at DESC);

CREATE TABLE IF NOT EXISTS public.dispatch_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid UNIQUE REFERENCES public.orders(id),
  service_id uuid NOT NULL REFERENCES public.services(id),
  area_id uuid NOT NULL REFERENCES public.service_areas(id),
  requested_by uuid REFERENCES public.users(id),
  status text NOT NULL DEFAULT 'received' CHECK (status IN
    ('received','finding_provider','provider_confirmed','agent_assigned','on_the_way',
     'in_progress','ready_for_return','completed','cancelled','unfilled')),
  matching_radius_km numeric(7,2) NOT NULL DEFAULT 5 CHECK (matching_radius_km > 0),
  eta_minutes integer CHECK (eta_minutes > 0),
  requested_for timestamptz,
  started_matching_at timestamptz,
  provider_confirmed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dispatch_requests_status_idx
  ON public.dispatch_requests(status, created_at);

CREATE TABLE IF NOT EXISTS public.dispatch_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.dispatch_requests(id) ON DELETE CASCADE,
  partner_id uuid NOT NULL REFERENCES public.partner_profiles(id),
  offer_sequence integer NOT NULL CHECK (offer_sequence > 0),
  distance_m integer CHECK (distance_m >= 0),
  status text NOT NULL DEFAULT 'offered' CHECK (status IN
    ('offered','accepted','declined','expired','cancelled')),
  offered_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  responded_at timestamptz,
  UNIQUE(request_id, offer_sequence),
  UNIQUE(request_id, partner_id)
);
CREATE INDEX IF NOT EXISTS dispatch_offers_active_idx
  ON public.dispatch_offers(request_id, status, offer_sequence);

CREATE TABLE IF NOT EXISTS public.field_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES public.users(id),
  display_name text NOT NULL,
  phone text NOT NULL,
  verification_status text NOT NULL DEFAULT 'pending_review'
    CHECK (verification_status IN ('pending_review','verified','rejected','suspended')),
  operating_status text NOT NULL DEFAULT 'paused'
    CHECK (operating_status IN ('active','paused','suspended')),
  transport_mode text CHECK (transport_mode IN ('walking','bicycle','motorbike','car','van','truck')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.logistics_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dispatch_request_id uuid REFERENCES public.dispatch_requests(id),
  agent_id uuid REFERENCES public.field_agents(id),
  task_type text NOT NULL CHECK (task_type IN ('pickup','handover','return_delivery','waste_route','equipment_delivery')),
  status text NOT NULL DEFAULT 'unassigned' CHECK (status IN
    ('unassigned','assigned','accepted','on_the_way','picked_up','handed_over',
     'delivered','failed','cancelled')),
  pickup_address text,
  dropoff_address text,
  pickup_pin_hash text,
  delivery_pin_hash text,
  pickup_proof jsonb NOT NULL DEFAULT '{}'::jsonb,
  delivery_proof jsonb NOT NULL DEFAULT '{}'::jsonb,
  agent_payout_xaf integer NOT NULL DEFAULT 0 CHECK (agent_payout_xaf >= 0),
  assigned_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS logistics_tasks_status_idx ON public.logistics_tasks(status, created_at);

CREATE TABLE IF NOT EXISTS public.order_status_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.users(id),
  actor_type text NOT NULL CHECK (actor_type IN ('customer','partner','agent','admin','system')),
  status text NOT NULL,
  public_message_en text,
  public_message_fr text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_status_events_order_idx
  ON public.order_status_events(order_id, created_at);

CREATE TABLE IF NOT EXISTS public.recurring_waste_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES public.users(id),
  area_id uuid NOT NULL REFERENCES public.service_areas(id),
  partner_id uuid REFERENCES public.partner_profiles(id),
  frequency text NOT NULL CHECK (frequency IN ('weekly','twice_weekly','monthly','custom')),
  service_scope text NOT NULL CHECK (service_scope IN ('household','estate','commercial','institutional','large_load')),
  quantity_units numeric(10,2) NOT NULL DEFAULT 1 CHECK (quantity_units > 0),
  customer_price_xaf integer NOT NULL CHECK (customer_price_xaf > 0),
  partner_payout_xaf integer NOT NULL DEFAULT 0 CHECK (partner_payout_xaf >= 0),
  next_pickup_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','paused','cancelled')),
  disposal_requirements jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.waste_pickups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid REFERENCES public.recurring_waste_plans(id),
  dispatch_request_id uuid REFERENCES public.dispatch_requests(id),
  operator_partner_id uuid REFERENCES public.partner_profiles(id),
  scheduled_at timestamptz,
  collected_at timestamptz,
  quantity_units numeric(10,2),
  disposal_site text,
  disposal_proof jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN
    ('scheduled','assigned','collected','disposed','missed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.commercial_contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_user_id uuid REFERENCES public.users(id),
  customer_organization text NOT NULL,
  contact_name text,
  contact_phone text,
  service_scope text NOT NULL CHECK (service_scope IN
    ('office_cleaning','institutional_cleaning','event_cleaning','waste_management','mixed_services')),
  site_address text NOT NULL,
  site_size_m2 numeric(12,2),
  expected_attendance integer,
  service_schedule jsonb NOT NULL DEFAULT '{}'::jsonb,
  quote_xaf integer CHECK (quote_xaf >= 0),
  partner_id uuid REFERENCES public.partner_profiles(id),
  status text NOT NULL DEFAULT 'lead' CHECK (status IN
    ('lead','site_inspection','quoted','accepted','active','completed','cancelled')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.product_suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid REFERENCES public.partner_profiles(id),
  supplier_name text NOT NULL,
  supplier_contact text,
  procurement_notes text,
  verification_status text NOT NULL DEFAULT 'pending_review'
    CHECK (verification_status IN ('pending_review','verified','rejected','suspended')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.catalog_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text UNIQUE,
  name_en text NOT NULL,
  name_fr text NOT NULL,
  category text NOT NULL,
  description_en text,
  description_fr text,
  nettio_retail_price_xaf integer NOT NULL CHECK (nettio_retail_price_xaf > 0),
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.supplier_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL REFERENCES public.product_suppliers(id),
  product_id uuid NOT NULL REFERENCES public.catalog_products(id),
  supplier_cost_xaf integer NOT NULL CHECK (supplier_cost_xaf > 0),
  availability_status text NOT NULL DEFAULT 'needs_confirmation'
    CHECK (availability_status IN ('available','low_stock','out_of_stock','needs_confirmation')),
  last_confirmed_at timestamptz,
  UNIQUE(supplier_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.equipment_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partner_profiles(id),
  equipment_name text NOT NULL,
  equipment_category text NOT NULL,
  condition_status text NOT NULL DEFAULT 'inspection_due'
    CHECK (condition_status IN ('available','rented','maintenance','inspection_due','retired')),
  rental_price_xaf integer NOT NULL CHECK (rental_price_xaf > 0),
  deposit_xaf integer NOT NULL DEFAULT 0 CHECK (deposit_xaf >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rental_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES public.equipment_assets(id),
  customer_id uuid REFERENCES public.users(id),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  total_price_xaf integer NOT NULL CHECK (total_price_xaf > 0),
  deposit_xaf integer NOT NULL DEFAULT 0 CHECK (deposit_xaf >= 0),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN
    ('requested','confirmed','out_for_rent','returned','inspection','cancelled','disputed')),
  inspection_record jsonb NOT NULL DEFAULT '{}'::jsonb,
  CHECK (ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS public.laundry_intakes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dispatch_request_id uuid REFERENCES public.dispatch_requests(id),
  customer_id uuid REFERENCES public.users(id),
  partner_id uuid REFERENCES public.partner_profiles(id),
  intake_code text NOT NULL UNIQUE,
  item_count integer NOT NULL DEFAULT 0 CHECK (item_count >= 0),
  weight_kg numeric(10,2) CHECK (weight_kg >= 0),
  condition_photos jsonb NOT NULL DEFAULT '[]'::jsonb,
  special_instructions text,
  custody_state text NOT NULL DEFAULT 'awaiting_pickup' CHECK (custody_state IN
    ('awaiting_pickup','collected','received_by_partner','processing','quality_check',
     'ready','out_for_delivery','delivered','disputed')),
  received_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.laundry_intake_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  intake_id uuid NOT NULL REFERENCES public.laundry_intakes(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.users(id),
  event_type text NOT NULL,
  custody_state text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Private operational records remain behind the admin role and owner-scoped app policies.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'partner_profiles','partner_capabilities','partner_coverage','partner_availability',
    'partner_location_updates','dispatch_requests','dispatch_offers','field_agents',
    'logistics_tasks','order_status_events','recurring_waste_plans','waste_pickups',
    'commercial_contracts','product_suppliers','catalog_products','supplier_listings',
    'equipment_assets','rental_reservations','laundry_intakes','laundry_intake_events'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS nettio_admin_all ON public.%I', t);
    EXECUTE format('CREATE POLICY nettio_admin_all ON public.%I TO nettio_admin USING (true) WITH CHECK (true)', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO nettio_admin', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS nettio_catalog_public ON public.catalog_products;
CREATE POLICY nettio_catalog_public ON public.catalog_products
  FOR SELECT TO public USING (is_published);

-- Partner users can read and maintain only their own profile/capability/coverage/availability.
DROP POLICY IF EXISTS partner_owner_profile ON public.partner_profiles;
CREATE POLICY partner_owner_profile ON public.partner_profiles
  FOR ALL TO nettio_app USING (owner_user_id = uid()) WITH CHECK (owner_user_id = uid());
GRANT SELECT, INSERT, UPDATE ON public.partner_profiles TO nettio_app;

DROP POLICY IF EXISTS partner_owner_capabilities ON public.partner_capabilities;
CREATE POLICY partner_owner_capabilities ON public.partner_capabilities
  FOR ALL TO nettio_app USING (
    EXISTS (SELECT 1 FROM public.partner_profiles p WHERE p.id = partner_id AND p.owner_user_id = uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.partner_profiles p WHERE p.id = partner_id AND p.owner_user_id = uid())
  );
GRANT SELECT, INSERT, UPDATE, DELETE ON public.partner_capabilities TO nettio_app;

DROP POLICY IF EXISTS partner_owner_coverage ON public.partner_coverage;
CREATE POLICY partner_owner_coverage ON public.partner_coverage
  FOR ALL TO nettio_app USING (
    EXISTS (SELECT 1 FROM public.partner_profiles p WHERE p.id = partner_id AND p.owner_user_id = uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.partner_profiles p WHERE p.id = partner_id AND p.owner_user_id = uid())
  );
GRANT SELECT, INSERT, UPDATE, DELETE ON public.partner_coverage TO nettio_app;

DROP POLICY IF EXISTS partner_owner_availability ON public.partner_availability;
CREATE POLICY partner_owner_availability ON public.partner_availability
  FOR ALL TO nettio_app USING (
    EXISTS (SELECT 1 FROM public.partner_profiles p WHERE p.id = partner_id AND p.owner_user_id = uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.partner_profiles p WHERE p.id = partner_id AND p.owner_user_id = uid())
  );
GRANT SELECT, INSERT, UPDATE, DELETE ON public.partner_availability TO nettio_app;

DROP POLICY IF EXISTS customer_order_status_read ON public.order_status_events;
CREATE POLICY customer_order_status_read ON public.order_status_events
  FOR SELECT TO public USING (
    EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.customer_id = uid())
  );
GRANT SELECT ON public.order_status_events TO nettio_app;

DROP POLICY IF EXISTS assigned_agent_task_read ON public.logistics_tasks;
CREATE POLICY assigned_agent_task_read ON public.logistics_tasks
  FOR SELECT TO nettio_app USING (
    EXISTS (SELECT 1 FROM public.field_agents a WHERE a.id = agent_id AND a.user_id = uid())
  );
GRANT SELECT ON public.logistics_tasks TO nettio_app;

DROP POLICY IF EXISTS verified_catalog_public ON public.catalog_products;
