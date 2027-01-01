-- Rex Phase 2 (steps 23 + 24) — Jan 1, 2027
-- Additive only. Owner-only RLS (Flip: 94bf1d74-5259-4080-b764-524b28a53f10).
-- Does not touch protected Luna Bridge tables or functions.

-- Register the body controller board (step 22).
INSERT INTO public.rex_boards (board_id, name, role, hardware, firmware_version, last_seen, online, meta)
VALUES ('rex-body-1', 'Body Controller', 'body-controller', 'ESP32-WROOM-32 + PCA9685 x4', 'rex-body v1.0', NULL, false,
        '{"phase":2,"step":22}'::jsonb)
ON CONFLICT (board_id) DO NOTHING;

-- Cloud e-stop flag (step 23). One row per body board.
CREATE TABLE IF NOT EXISTS public.rex_body_control (
  board_id text PRIMARY KEY REFERENCES public.rex_boards(board_id) ON DELETE CASCADE,
  estop boolean NOT NULL DEFAULT false,
  estop_set_at timestamptz,
  estop_cleared_at timestamptz,
  note text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.rex_body_control ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='rex_body_control' AND policyname='rex_body_control_flip_select') THEN
    CREATE POLICY rex_body_control_flip_select ON public.rex_body_control
      FOR SELECT TO authenticated
      USING (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);
  END IF;
END $$;
INSERT INTO public.rex_body_control (board_id, estop) VALUES ('rex-body-1', false)
ON CONFLICT (board_id) DO NOTHING;

-- Fingerprint events (step 24). Match results only; no images or templates.
CREATE TABLE IF NOT EXISTS public.rex_fingerprint_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  board_id text NOT NULL DEFAULT 'rex-finger-1',
  event text NOT NULL CHECK (event IN ('verify', 'enroll', 'delete')),
  matched boolean NOT NULL DEFAULT false,
  slot integer,
  confidence integer,
  firmware_version text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rex_fingerprint_events_created ON public.rex_fingerprint_events (created_at DESC);
ALTER TABLE public.rex_fingerprint_events ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='rex_fingerprint_events' AND policyname='rex_fingerprint_events_flip_select') THEN
    CREATE POLICY rex_fingerprint_events_flip_select ON public.rex_fingerprint_events
      FOR SELECT TO authenticated
      USING (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);
  END IF;
END $$;
