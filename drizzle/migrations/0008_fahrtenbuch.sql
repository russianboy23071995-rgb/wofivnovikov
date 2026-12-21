CREATE TABLE public.fahrten (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  trip_date date NOT NULL DEFAULT current_date,
  start_address text NOT NULL DEFAULT '',
  destination text NOT NULL DEFAULT '',
  purpose text NOT NULL DEFAULT '',
  auftrag_id uuid REFERENCES public.auftraege(id) ON DELETE SET NULL,
  km numeric(8,1) NOT NULL DEFAULT 0 CHECK (km >= 0),
  odometer_start numeric(9,0),
  odometer_end numeric(9,0),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX fahrten_user_date_idx ON public.fahrten (user_id, trip_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fahrten TO authenticated;
GRANT ALL ON public.fahrten TO service_role;
ALTER TABLE public.fahrten ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own fahrten" ON public.fahrten FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS trip_start_address text NOT NULL DEFAULT '';
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS km_rate numeric(4,2) NOT NULL DEFAULT 0.30;
