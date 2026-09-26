CREATE TABLE public.auftraege (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  address text NOT NULL DEFAULT '',
  object_name text NOT NULL DEFAULT '',
  room_count integer NOT NULL DEFAULT 0,
  living_area numeric NOT NULL DEFAULT 0,
  usable_area numeric NOT NULL DEFAULT 0,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auftraege TO authenticated;
GRANT ALL ON public.auftraege TO service_role;
ALTER TABLE public.auftraege ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own select" ON public.auftraege FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own insert" ON public.auftraege FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own update" ON public.auftraege FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own delete" ON public.auftraege FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE INDEX auftraege_user_idx ON public.auftraege(user_id, updated_at DESC);
CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER auftraege_touch BEFORE UPDATE ON public.auftraege FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();