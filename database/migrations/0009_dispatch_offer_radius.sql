ALTER TABLE public.dispatch_offers
  ADD COLUMN IF NOT EXISTS matching_radius_km numeric(7,2),
  ADD COLUMN IF NOT EXISTS response_source text NOT NULL DEFAULT 'partner_app'
    CHECK (response_source IN ('partner_app','admin_override','timeout','system'));
CREATE INDEX IF NOT EXISTS dispatch_offers_request_radius_idx
  ON public.dispatch_offers(request_id,offer_sequence,matching_radius_km);
