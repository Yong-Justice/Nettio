-- Nettio security and operations foundation (additive).
-- A dedicated least-privilege backend login is provisioned per Neon branch.
-- The database owner retains schema ownership; the backend role receives explicit grants.


GRANT USAGE, CREATE ON SCHEMA nettio_auth TO nettio_backend;
GRANT USAGE ON SCHEMA public TO nettio_backend;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO nettio_backend;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO nettio_backend;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO nettio_backend;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO nettio_backend;

-- A dedicated backend login may reach rows only through this non-BYPASSRLS role.
-- Application handlers must still enforce user/session role permissions.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    EXECUTE format('DROP POLICY IF EXISTS nettio_backend_server_access ON public.%I', r.tablename);
    EXECUTE format(
      'CREATE POLICY nettio_backend_server_access ON public.%I FOR ALL TO nettio_backend USING (true) WITH CHECK (true)',
      r.tablename
    );
  END LOOP;
END $$;

-- Auth identities are separate from the legacy phone-first customer table.
-- The staff_members mapping is only created by bootstrap or authenticated invitation acceptance.
CREATE TABLE IF NOT EXISTS nettio_auth.staff_members (
  auth_user_id text PRIMARY KEY,
  email text NOT NULL,
  display_name text NOT NULL,
  role text NOT NULL CHECK (role IN (
    'super_admin','admin','operations_manager','dispatcher','finance_admin',
    'support','sales','inventory_manager','moderator','marketing','auditor',
    'laundry_manager','cleaning_manager','rental_manager','catalogue_manager',
    'partner_manager','collector','field_agent'
  )),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','suspended','disabled')),
  must_enroll_2fa boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS staff_members_email_lower_uidx
  ON nettio_auth.staff_members (lower(email));

CREATE TABLE IF NOT EXISTS nettio_auth.staff_role_permissions (
  role text NOT NULL,
  permission text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role, permission)
);

CREATE TABLE IF NOT EXISTS nettio_auth.staff_access_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose text NOT NULL CHECK (purpose IN ('bootstrap','invite')),
  email text,
  display_name text,
  role text NOT NULL CHECK (role IN (
    'super_admin','admin','operations_manager','dispatcher','finance_admin',
    'support','sales','inventory_manager','moderator','marketing','auditor',
    'laundry_manager','cleaning_manager','rental_manager','catalogue_manager',
    'partner_manager','collector','field_agent'
  )),
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','used','revoked','expired')),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (purpose = 'bootstrap' AND role = 'super_admin' AND email IS NULL)
    OR
    (purpose = 'invite' AND email IS NOT NULL AND role <> 'super_admin')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS staff_one_open_bootstrap_uidx
  ON nettio_auth.staff_access_tokens(purpose)
  WHERE purpose = 'bootstrap' AND status = 'active';

CREATE TABLE IF NOT EXISTS nettio_auth.staff_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_auth_user_id text,
  actor_role text,
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id text,
  outcome text NOT NULL DEFAULT 'success' CHECK (outcome IN ('success','denied','failure')),
  request_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_audit_events_created_idx
  ON nettio_auth.staff_audit_events(created_at DESC);
CREATE INDEX IF NOT EXISTS staff_audit_events_actor_idx
  ON nettio_auth.staff_audit_events(actor_auth_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS nettio_auth.admin_settings (
  setting_key text PRIMARY KEY,
  setting_value jsonb NOT NULL,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Operational defaults are deliberately conservative and disabled until a service area
-- and suitable verified providers exist.
CREATE TABLE IF NOT EXISTS public.dispatch_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid REFERENCES public.services(id),
  area_id uuid REFERENCES public.service_areas(id),
  first_offer_radius_km numeric(7,2) NOT NULL DEFAULT 3 CHECK (first_offer_radius_km > 0),
  max_radius_km numeric(7,2) NOT NULL DEFAULT 12 CHECK (max_radius_km >= first_offer_radius_km),
  offer_timeout_seconds integer NOT NULL DEFAULT 180 CHECK (offer_timeout_seconds BETWEEN 30 AND 1800),
  max_offer_rounds integer NOT NULL DEFAULT 5 CHECK (max_offer_rounds BETWEEN 1 AND 20),
  escalation_radius_step_km numeric(7,2) NOT NULL DEFAULT 2 CHECK (escalation_radius_step_km > 0),
  eta_buffer_minutes integer NOT NULL DEFAULT 10 CHECK (eta_buffer_minutes BETWEEN 0 AND 120),
  auto_dispatch_enabled boolean NOT NULL DEFAULT false,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT(service_id, area_id)
);
ALTER TABLE public.service_areas
  ADD COLUMN IF NOT EXISTS center_latitude numeric(10,7),
  ADD COLUMN IF NOT EXISTS center_longitude numeric(10,7),
  ADD COLUMN IF NOT EXISTS boundary_geojson jsonb;
ALTER TABLE public.partner_profiles
  ADD COLUMN IF NOT EXISTS average_rating numeric(3,2),
  ADD COLUMN IF NOT EXISTS completed_jobs integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS active_jobs integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS response_rate numeric(5,2),
  ADD COLUMN IF NOT EXISTS notes_internal text;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS customer_latitude numeric(10,7),
  ADD COLUMN IF NOT EXISTS customer_longitude numeric(10,7),
  ADD COLUMN IF NOT EXISTS service_window_end timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_reason text,
  ADD COLUMN IF NOT EXISTS cancelled_by text;
CREATE INDEX IF NOT EXISTS orders_customer_created_idx
  ON public.orders(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_area_status_idx
  ON public.orders(area_id, status, created_at DESC);

-- Default permission matrix. These permissions are checked server-side on every admin API action.
INSERT INTO nettio_auth.staff_role_permissions(role, permission)
SELECT 'super_admin', p.permission
FROM (VALUES
 ('dashboard.view'),('services.view'),('services.manage'),('areas.view'),('areas.manage'),
 ('pricing.view'),('pricing.manage'),('partners.view'),('partners.manage'),('partners.verify'),
 ('agents.view'),('agents.manage'),('bookings.view'),('bookings.manage'),('dispatch.view'),
 ('dispatch.manage'),('waste.view'),('waste.manage'),('contracts.view'),('contracts.manage'),
 ('laundry.view'),('laundry.manage'),('rentals.view'),('rentals.manage'),('products.view'),
 ('products.manage'),('payments.view'),('payouts.manage'),('customers.view'),('support.manage'),
 ('staff.view'),('staff.manage'),('audit.view'),('reports.view'),('settings.manage'),
 ('environment.view'),('environment.manage'),('marketing.manage')
) AS p(permission)
ON CONFLICT DO NOTHING;

INSERT INTO nettio_auth.staff_role_permissions(role, permission)
SELECT roles.role, perms.permission
FROM (VALUES
 ('admin'),('operations_manager'),('dispatcher'),('finance_admin'),('support'),('sales'),
 ('inventory_manager'),('moderator'),('marketing'),('auditor'),('laundry_manager'),
 ('cleaning_manager'),('rental_manager'),('catalogue_manager'),('partner_manager'),
 ('collector'),('field_agent')
) AS roles(role)
JOIN (VALUES
 ('dashboard.view'),
 ('services.view'),
 ('areas.view'),
 ('pricing.view'),
 ('partners.view'),
 ('agents.view'),
 ('bookings.view'),
 ('dispatch.view'),
 ('waste.view'),
 ('contracts.view'),
 ('laundry.view'),
 ('rentals.view'),
 ('products.view'),
 ('customers.view'),
 ('reports.view')
) AS perms(permission)
ON roles.role = 'admin'
ON CONFLICT DO NOTHING;

-- Operations and specialist role assignments.
INSERT INTO nettio_auth.staff_role_permissions(role, permission) VALUES
 ('admin','services.manage'),('admin','areas.manage'),('admin','pricing.manage'),
 ('admin','partners.manage'),('admin','partners.verify'),('admin','agents.manage'),
 ('admin','bookings.manage'),('admin','dispatch.manage'),('admin','waste.manage'),
 ('admin','contracts.manage'),('admin','laundry.manage'),('admin','rentals.manage'),
 ('admin','products.manage'),('admin','payments.view'),('admin','payouts.manage'),
 ('admin','support.manage'),('admin','audit.view'),('admin','settings.manage'),
 ('admin','environment.view'),('admin','marketing.manage'),
 ('operations_manager','partners.manage'),('operations_manager','agents.manage'),
 ('operations_manager','bookings.manage'),('operations_manager','dispatch.manage'),
 ('operations_manager','waste.manage'),('operations_manager','contracts.manage'),
 ('operations_manager','reports.view'),
 ('dispatcher','bookings.manage'),('dispatcher','dispatch.manage'),
 ('dispatcher','agents.manage'),('dispatcher','waste.view'),
 ('finance_admin','pricing.manage'),('finance_admin','payments.view'),
 ('finance_admin','payouts.manage'),('finance_admin','reports.view'),
 ('support','bookings.manage'),('support','customers.view'),('support','support.manage'),
 ('sales','contracts.manage'),('sales','customers.view'),('sales','reports.view'),
 ('inventory_manager','products.manage'),('inventory_manager','rentals.manage'),
 ('inventory_manager','reports.view'),
 ('auditor','payments.view'),('auditor','audit.view'),('auditor','reports.view'),
 ('laundry_manager','laundry.manage'),('cleaning_manager','contracts.manage'),
 ('cleaning_manager','partners.view'),('rental_manager','rentals.manage'),
 ('catalogue_manager','services.manage'),('catalogue_manager','products.manage'),
 ('partner_manager','partners.manage'),('partner_manager','partners.verify'),
 ('collector','waste.view'),('field_agent','bookings.view'),
 ('moderator','environment.view'),('moderator','environment.manage'),
 ('marketing','marketing.manage'),('marketing','reports.view')
ON CONFLICT DO NOTHING;

-- RLS on sensitive auth-owned operational tables. Only the backend role can access them.
ALTER TABLE nettio_auth.staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE nettio_auth.staff_role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE nettio_auth.staff_access_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE nettio_auth.staff_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE nettio_auth.admin_settings ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['staff_members','staff_role_permissions','staff_access_tokens','staff_audit_events','admin_settings'] LOOP
  EXECUTE format('DROP POLICY IF EXISTS nettio_backend_only ON nettio_auth.%I',t);
  EXECUTE format('CREATE POLICY nettio_backend_only ON nettio_auth.%I FOR ALL TO nettio_backend USING (true) WITH CHECK (true)',t);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON nettio_auth.%I TO nettio_backend',t);
 END LOOP;
END $$;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA nettio_auth TO nettio_backend;

-- Preserve the original public.user_roles vocabulary as the canonical staff-role list.
