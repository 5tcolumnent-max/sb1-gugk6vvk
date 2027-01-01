-- Rex Phase 3 (steps 29 + 36) — Jan 1, 2027
-- Additive only. Owner-only RLS (Flip: 94bf1d74-5259-4080-b764-524b28a53f10).
-- Does not touch protected Luna Bridge tables or functions.

-- Step 29: configurable alert thresholds.
CREATE TABLE IF NOT EXISTS public.rex_alert_thresholds (
  rule text PRIMARY KEY,
  label text NOT NULL,
  warn_value double precision,
  critical_value double precision,
  unit text,
  enabled boolean NOT NULL DEFAULT true,
  note text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.rex_alert_thresholds ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='rex_alert_thresholds' AND policyname='rex_alert_thresholds_flip_select') THEN
    CREATE POLICY rex_alert_thresholds_flip_select ON public.rex_alert_thresholds
      FOR SELECT TO authenticated
      USING (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='rex_alert_thresholds' AND policyname='rex_alert_thresholds_flip_update') THEN
    CREATE POLICY rex_alert_thresholds_flip_update ON public.rex_alert_thresholds
      FOR UPDATE TO authenticated
      USING (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid)
      WITH CHECK (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);
  END IF;
END $$;

INSERT INTO public.rex_alert_thresholds (rule, label, warn_value, critical_value, unit, note) VALUES
  ('rail_2s_low', '2S rail low voltage', 7.0, 6.6, 'V', 'Warn below 7.0 V, critical below 6.6 V. Applies only to readings that include voltage.'),
  ('rail_2s_overvoltage', '2S rail overvoltage', NULL, 8.6, 'V', 'Critical above 8.6 V (a full 2S charge is 8.4 V).'),
  ('rail_overcurrent', 'Servo rail overcurrent', 2800, 3100, 'mA', 'INA219 range is about 3.2 A; warn at 2.8 A, critical at 3.1 A.')
ON CONFLICT (rule) DO NOTHING;

-- Step 36: OTA releases. Owner reads; writes only through rex-ota (service role).
CREATE TABLE IF NOT EXISTS public.rex_ota_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id text NOT NULL REFERENCES public.rex_boards(board_id) ON DELETE CASCADE,
  version text NOT NULL,
  storage_path text NOT NULL,
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  signature text NOT NULL,
  size_bytes bigint,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','downloading','verified','installed','rejected','failed','cancelled')),
  approved_at timestamptz,
  device_detail text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rex_ota_releases_board ON public.rex_ota_releases (board_id, created_at DESC);
ALTER TABLE public.rex_ota_releases ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='rex_ota_releases' AND policyname='rex_ota_releases_flip_select') THEN
    CREATE POLICY rex_ota_releases_flip_select ON public.rex_ota_releases
      FOR SELECT TO authenticated
      USING (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);
  END IF;
END $$;

-- Private bucket for signed firmware images. No storage policies: only the service role (rex-ota) can read it.
INSERT INTO storage.buckets (id, name, public) VALUES ('rex-firmware', 'rex-firmware', false)
ON CONFLICT (id) DO NOTHING;
