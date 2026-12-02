CREATE TABLE public.angebote (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  offer_number text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.angebote TO authenticated;
GRANT ALL ON public.angebote TO service_role;
ALTER TABLE public.angebote ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own select" ON public.angebote FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "own insert" ON public.angebote FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "own update" ON public.angebote FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "own delete" ON public.angebote FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);
CREATE INDEX angebote_user_idx ON public.angebote (user_id, updated_at DESC);