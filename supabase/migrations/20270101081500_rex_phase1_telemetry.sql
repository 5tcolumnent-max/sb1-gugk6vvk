-- Phase 1 Telemetry Stack (Items 2, 1, 3, 4, 7, 8)
-- Additive migration only. Does not modify any existing tables or columns.

-- 1) Board registry (item 2 + item 8 per-board key hashes)
CREATE TABLE IF NOT EXISTS public.rex_boards (
  board_id text PRIMARY KEY,
  name text NOT NULL,
  role text NOT NULL,
  hardware text,
  firmware_version text,
  last_seen timestamptz,
  online boolean NOT NULL DEFAULT false,
  key_hash text,
  prev_key_hash text,
  key_rotated_at timestamptz,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.rex_boards ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'rex_boards' AND policyname = 'rex_boards_flip_select'
  ) THEN
    CREATE POLICY rex_boards_flip_select
      ON public.rex_boards
      FOR SELECT
      TO authenticated
      USING (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);
  END IF;
END $$;

INSERT INTO public.rex_boards (board_id, name, role, hardware, firmware_version, last_seen, online, meta)
VALUES
  ('rex-eyes-1', 'Eye Cam 1', 'eye-cam-1', 'GOOUUU ESP32-S3-CAM', 'v1', NULL, false, '{"ip":"192.168.1.119"}'::jsonb),
  ('rex-eyes-2', 'Eye Cam 2', 'eye-cam-2', 'GOOUUU ESP32-S3-CAM', NULL, NULL, false, '{}'::jsonb),
  ('rex-brain-bench', 'Bench Brain ESP32', 'brain-bench', 'ESP32-WROOM-32', 'rex-brain-test', NULL, false, '{}'::jsonb)
ON CONFLICT (board_id) DO NOTHING;

-- 2) Telemetry time-series history (item 1 + item 7 batch dedup)
CREATE TABLE IF NOT EXISTS public.rex_telemetry (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  board_id text NOT NULL REFERENCES public.rex_boards(board_id) ON DELETE CASCADE,
  ts timestamptz NOT NULL DEFAULT now(),
  device_ts_ms bigint,
  source text NOT NULL DEFAULT 'heartbeat',
  rssi integer,
  uptime_s bigint,
  free_heap integer,
  temp_c double precision,
  fps double precision,
  upload_ok integer,
  upload_fail integer,
  voltage_v double precision,
  current_ma double precision,
  extra jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_rex_telemetry_board_ts
  ON public.rex_telemetry (board_id, ts DESC);

CREATE INDEX IF NOT EXISTS idx_rex_telemetry_ts
  ON public.rex_telemetry (ts DESC);

CREATE UNIQUE INDEX IF NOT EXISTS ux_rex_telemetry_board_device_ts
  ON public.rex_telemetry (board_id, uptime_s, device_ts_ms);

ALTER TABLE public.rex_telemetry ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'rex_telemetry' AND policyname = 'rex_telemetry_flip_select'
  ) THEN
    CREATE POLICY rex_telemetry_flip_select
      ON public.rex_telemetry
      FOR SELECT
      TO authenticated
      USING (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);
  END IF;
END $$;

-- 3) Board alerts (item 4)
CREATE TABLE IF NOT EXISTS public.rex_alerts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  board_id text NOT NULL REFERENCES public.rex_boards(board_id) ON DELETE CASCADE,
  rule text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  message text NOT NULL,
  value double precision,
  threshold double precision,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  notified_at timestamptz,
  extra jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_rex_alerts_status_created
  ON public.rex_alerts (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rex_alerts_board_rule_status
  ON public.rex_alerts (board_id, rule, status);

ALTER TABLE public.rex_alerts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'rex_alerts' AND policyname = 'rex_alerts_flip_select'
  ) THEN
    CREATE POLICY rex_alerts_flip_select
      ON public.rex_alerts
      FOR SELECT
      TO authenticated
      USING (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);
  END IF;
END $$;

-- 4) Retention cleanup helper (30 days + per-board row cap for Free plan)
CREATE OR REPLACE FUNCTION public.prune_rex_telemetry(
  max_age_days integer DEFAULT 30,
  max_rows_per_board integer DEFAULT 5000
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_age integer := 0;
  deleted_cap integer := 0;
BEGIN
  DELETE FROM public.rex_telemetry
  WHERE ts < now() - make_interval(days => GREATEST(1, max_age_days));
  GET DIAGNOSTICS deleted_age = ROW_COUNT;

  WITH ranked AS (
    SELECT id,
           row_number() OVER (PARTITION BY board_id ORDER BY ts DESC, id DESC) AS rn
    FROM public.rex_telemetry
  )
  DELETE FROM public.rex_telemetry t
  USING ranked r
  WHERE t.id = r.id AND r.rn > GREATEST(100, max_rows_per_board);
  GET DIAGNOSTICS deleted_cap = ROW_COUNT;

  RETURN deleted_age + deleted_cap;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_rex_telemetry(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prune_rex_telemetry(integer, integer) TO service_role;

-- 5) Offline check helper (boards seen at least once, silent > 2 minutes)
CREATE OR REPLACE FUNCTION public.evaluate_rex_offline_alerts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  created_count integer := 0;
  b record;
BEGIN
  UPDATE public.rex_boards
  SET online = (last_seen IS NOT NULL AND last_seen >= now() - interval '2 minutes'),
      updated_at = now()
  WHERE online IS DISTINCT FROM (last_seen IS NOT NULL AND last_seen >= now() - interval '2 minutes');

  FOR b IN
    SELECT board_id, name, last_seen,
           EXTRACT(EPOCH FROM (now() - last_seen))::double precision AS silent_s
    FROM public.rex_boards
    WHERE last_seen IS NOT NULL
      AND last_seen < now() - interval '2 minutes'
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.rex_alerts
      WHERE board_id = b.board_id
        AND rule = 'board_offline'
        AND status IN ('open', 'acknowledged')
    ) THEN
      INSERT INTO public.rex_alerts (board_id, rule, severity, message, value, threshold, status)
      VALUES (
        b.board_id,
        'board_offline',
        'critical',
        format('%s (%s) has been offline for over 2 minutes.', b.name, b.board_id),
        round(b.silent_s)::double precision,
        120,
        'open'
      );
      created_count := created_count + 1;
    END IF;
  END LOOP;

  RETURN created_count;
END;
$$;

REVOKE ALL ON FUNCTION public.evaluate_rex_offline_alerts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.evaluate_rex_offline_alerts() TO service_role;
