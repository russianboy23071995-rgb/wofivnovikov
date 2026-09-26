CREATE TABLE public.leistungen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  title text NOT NULL DEFAULT '',
  unit text NOT NULL DEFAULT 'St.',
  quantity numeric NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  kind text NOT NULL DEFAULT 'position',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.leistungen TO authenticated;
GRANT ALL ON public.leistungen TO service_role;
ALTER TABLE public.leistungen ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own leistungen" ON public.leistungen FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);