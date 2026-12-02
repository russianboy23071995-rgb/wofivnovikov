CREATE TABLE public.user_settings (
  user_id uuid PRIMARY KEY DEFAULT auth.uid(),
  deduction_names text[] NOT NULL DEFAULT ARRAY['Fensternische','1-2 m Höhe','kleiner 1 m Höhe','Schornstein'],
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.user_settings TO authenticated;
GRANT ALL ON public.user_settings TO service_role;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own select" ON public.user_settings FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "own insert" ON public.user_settings FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "own update" ON public.user_settings FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);