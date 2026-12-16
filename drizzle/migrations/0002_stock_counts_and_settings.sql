CREATE TABLE public.stock_counts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paused', 'completed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_by uuid DEFAULT auth.uid()
);
CREATE UNIQUE INDEX stock_counts_one_active_idx ON public.stock_counts ((true)) WHERE status <> 'completed';
GRANT SELECT ON public.stock_counts TO authenticated;
GRANT INSERT (name) ON public.stock_counts TO authenticated;
GRANT UPDATE (status, name) ON public.stock_counts TO authenticated;
GRANT ALL ON public.stock_counts TO service_role;
ALTER TABLE public.stock_counts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view counts" ON public.stock_counts FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff can start counts" ON public.stock_counts FOR INSERT TO authenticated WITH CHECK (status = 'open');
CREATE POLICY "Staff can pause and continue counts" ON public.stock_counts FOR UPDATE TO authenticated
  USING (status <> 'completed') WITH CHECK (status IN ('open', 'paused'));

CREATE TABLE public.stock_count_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  count_id uuid NOT NULL REFERENCES public.stock_counts(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES public.product_units(id) ON DELETE CASCADE,
  part_id uuid REFERENCES public.product_parts(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL,
  label text NOT NULL,
  quantity numeric NOT NULL CHECK (quantity > 0),
  base_quantity numeric NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_count_scans_count_idx ON public.stock_count_scans (count_id, created_at DESC);
CREATE INDEX stock_count_scans_product_idx ON public.stock_count_scans (product_id);
CREATE INDEX stock_count_scans_unit_idx ON public.stock_count_scans (unit_id);
CREATE INDEX stock_count_scans_part_idx ON public.stock_count_scans (part_id);
CREATE INDEX stock_count_scans_batch_idx ON public.stock_count_scans (batch_id);
GRANT SELECT, DELETE ON public.stock_count_scans TO authenticated;
GRANT ALL ON public.stock_count_scans TO service_role;
ALTER TABLE public.stock_count_scans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view count scans" ON public.stock_count_scans FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff can undo scans in an open count" ON public.stock_count_scans FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stock_counts c WHERE c.id = count_id AND c.status = 'open'));

CREATE VIEW public.stock_count_totals WITH (security_invoker = true) AS
  SELECT count_id, product_id, part_id, sum(base_quantity) AS counted
  FROM public.stock_count_scans
  GROUP BY count_id, product_id, part_id;
GRANT SELECT ON public.stock_count_totals TO authenticated;
GRANT SELECT ON public.stock_count_totals TO service_role;

CREATE TABLE public.app_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view settings" ON public.app_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff can add settings" ON public.app_settings FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Staff can change settings" ON public.app_settings FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- One scan during a count. A unit barcode adds its size in smallest units; a carton
-- barcode (2/4) counts that carton; a unit barcode on a multi-carton product counts the whole set.
CREATE FUNCTION public.record_count_scan(_count_id uuid, _barcode text, _quantity numeric DEFAULT 1)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  u public.product_units%ROWTYPE;
  pt public.product_parts%ROWTYPE;
  batch uuid := gen_random_uuid();
  pid uuid;
  lbl text;
  added numeric;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.stock_counts WHERE id = _count_id AND status = 'open') THEN
    RAISE EXCEPTION 'This count is not open for scanning';
  END IF;
  IF _quantity IS NULL OR _quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be more than zero';
  END IF;

  SELECT * INTO u FROM public.product_units WHERE barcode = btrim(_barcode);
  IF FOUND THEN
    pid := u.product_id;
    added := _quantity * u.base_qty;
    IF EXISTS (SELECT 1 FROM public.product_parts WHERE product_id = pid) THEN
      lbl := u.name || ' (complete set)';
      INSERT INTO public.stock_count_scans (count_id, product_id, unit_id, part_id, batch_id, label, quantity, base_quantity, created_by)
        SELECT _count_id, pid, u.id, p.id, batch, lbl, _quantity, added, auth.uid()
        FROM public.product_parts p WHERE p.product_id = pid;
    ELSE
      lbl := u.name;
      INSERT INTO public.stock_count_scans (count_id, product_id, unit_id, batch_id, label, quantity, base_quantity, created_by)
        VALUES (_count_id, pid, u.id, batch, lbl, _quantity, added, auth.uid());
    END IF;
  ELSE
    SELECT * INTO pt FROM public.product_parts WHERE barcode = btrim(_barcode);
    IF NOT FOUND THEN
      RETURN jsonb_build_object('found', false);
    END IF;
    pid := pt.product_id;
    added := _quantity;
    lbl := 'Carton ' || pt.label;
    INSERT INTO public.stock_count_scans (count_id, product_id, part_id, batch_id, label, quantity, base_quantity, created_by)
      VALUES (_count_id, pid, pt.id, batch, lbl, _quantity, added, auth.uid());
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'product_id', pid,
    'product_name', (SELECT name FROM public.products WHERE id = pid),
    'label', lbl,
    'quantity', _quantity,
    'batch_id', batch
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.record_count_scan(uuid, text, numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_count_scan(uuid, text, numeric) TO authenticated, service_role;

-- Finish a count: stock becomes what was counted, through correction movements.
CREATE FUNCTION public.complete_stock_count(_count_id uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  c public.stock_counts%ROWTYPE;
  p record;
  pt record;
  base_unit uuid;
  counted numeric;
  diff numeric;
  changes integer := 0;
BEGIN
  SELECT * INTO c FROM public.stock_counts WHERE id = _count_id FOR UPDATE;
  IF NOT FOUND OR c.status = 'completed' THEN
    RAISE EXCEPTION 'This count is already finished';
  END IF;

  FOR p IN SELECT id, stock_base FROM public.products ORDER BY id LOOP
    SELECT id INTO base_unit FROM public.product_units
      WHERE product_id = p.id AND contains_unit_id IS NULL;
    CONTINUE WHEN base_unit IS NULL;

    IF EXISTS (SELECT 1 FROM public.product_parts WHERE product_id = p.id) THEN
      FOR pt IN SELECT id, stock FROM public.product_parts WHERE product_id = p.id ORDER BY position LOOP
        SELECT coalesce(sum(base_quantity), 0) INTO counted FROM public.stock_count_scans
          WHERE count_id = _count_id AND part_id = pt.id;
        diff := counted - pt.stock;
        IF diff <> 0 THEN
          INSERT INTO public.stock_movements (product_id, unit_id, part_id, direction, quantity, reason, note)
            VALUES (p.id, base_unit, pt.id, CASE WHEN diff > 0 THEN 'in' ELSE 'out' END, abs(diff), 'Stock count', c.name);
          changes := changes + 1;
        END IF;
      END LOOP;
    ELSE
      SELECT coalesce(sum(base_quantity), 0) INTO counted FROM public.stock_count_scans
        WHERE count_id = _count_id AND product_id = p.id;
      diff := counted - p.stock_base;
      IF diff <> 0 THEN
        INSERT INTO public.stock_movements (product_id, unit_id, direction, quantity, reason, note)
          VALUES (p.id, base_unit, CASE WHEN diff > 0 THEN 'in' ELSE 'out' END, abs(diff), 'Stock count', c.name);
        changes := changes + 1;
      END IF;
    END IF;
  END LOOP;

  UPDATE public.stock_counts SET status = 'completed', completed_at = now() WHERE id = _count_id;
  RETURN changes;
END $$;
REVOKE EXECUTE ON FUNCTION public.complete_stock_count(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.complete_stock_count(uuid) TO authenticated, service_role;