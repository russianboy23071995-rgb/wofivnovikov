ALTER TABLE public.auftraege
  ADD COLUMN order_type text NOT NULL DEFAULT 'test',
  ADD COLUMN status text NOT NULL DEFAULT 'open',
  ADD COLUMN invoice_number text,
  ADD COLUMN invoice_assigned_at timestamptz,
  ADD COLUMN closed_at timestamptz;

ALTER TABLE public.auftraege ADD CONSTRAINT auftraege_order_type_chk CHECK (order_type IN ('test','authorized'));
ALTER TABLE public.auftraege ADD CONSTRAINT auftraege_status_chk CHECK (status IN ('open','closed'));
CREATE UNIQUE INDEX auftraege_invoice_number_uniq ON public.auftraege(user_id, invoice_number) WHERE invoice_number IS NOT NULL;

CREATE TABLE public.invoice_counters (
  user_id uuid NOT NULL,
  year integer NOT NULL,
  last_number integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, year)
);
GRANT SELECT ON public.invoice_counters TO authenticated;
GRANT ALL ON public.invoice_counters TO service_role;
ALTER TABLE public.invoice_counters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own counters read" ON public.invoice_counters FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Protect invoice fields from direct client changes
CREATE OR REPLACE FUNCTION public.guard_auftrag_invoice()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_setting('app.invoice_assign', true) = 'on' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.invoice_number := NULL; NEW.invoice_assigned_at := NULL;
    RETURN NEW;
  END IF;
  IF NEW.invoice_number IS DISTINCT FROM OLD.invoice_number
     OR NEW.invoice_assigned_at IS DISTINCT FROM OLD.invoice_assigned_at THEN
    RAISE EXCEPTION 'Rechnungsnummer kann nicht manuell geändert werden';
  END IF;
  IF OLD.invoice_number IS NOT NULL AND NEW.order_type <> 'authorized' THEN
    RAISE EXCEPTION 'Auftrag mit Rechnungsnummer kann nicht zum Testauftrag werden';
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER auftraege_guard_invoice BEFORE INSERT OR UPDATE ON public.auftraege
FOR EACH ROW EXECUTE FUNCTION public.guard_auftrag_invoice();

CREATE OR REPLACE FUNCTION public.assign_invoice_number(_auftrag_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _row public.auftraege%ROWTYPE;
  _year integer := EXTRACT(YEAR FROM now())::integer;
  _n integer;
  _num text;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Nicht angemeldet'; END IF;
  SELECT * INTO _row FROM public.auftraege WHERE id = _auftrag_id AND user_id = _uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Auftrag nicht gefunden'; END IF;
  IF _row.invoice_number IS NOT NULL THEN RETURN _row.invoice_number; END IF;

  -- Startwert: 2026 geht es mit 0016 weiter
  INSERT INTO public.invoice_counters(user_id, year, last_number)
  VALUES (_uid, _year, CASE WHEN _year = 2026 THEN 15 ELSE 0 END)
  ON CONFLICT (user_id, year) DO NOTHING;

  UPDATE public.invoice_counters SET last_number = last_number + 1
  WHERE user_id = _uid AND year = _year RETURNING last_number INTO _n;

  _num := 'RE-' || lpad((_year % 100)::text, 2, '0') || '-' || lpad(_n::text, 4, '0');

  PERFORM set_config('app.invoice_assign', 'on', true);
  UPDATE public.auftraege SET order_type = 'authorized', invoice_number = _num, invoice_assigned_at = now()
  WHERE id = _auftrag_id;
  PERFORM set_config('app.invoice_assign', 'off', true);
  RETURN _num;
END; $$;

REVOKE ALL ON FUNCTION public.assign_invoice_number(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_invoice_number(uuid) TO authenticated;

-- Aufträge mit Rechnungsnummer dürfen nicht gelöscht werden (lückenlose Nummern)
DROP POLICY IF EXISTS "own delete" ON public.auftraege;
CREATE POLICY "own delete" ON public.auftraege FOR DELETE TO authenticated
USING (auth.uid() = user_id AND invoice_number IS NULL);