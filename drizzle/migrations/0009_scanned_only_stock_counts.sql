ALTER TABLE public.stock_counts ADD COLUMN scanned_only boolean NOT NULL DEFAULT false;
GRANT INSERT (scanned_only), UPDATE (scanned_only) ON public.stock_counts TO authenticated;
CREATE OR REPLACE FUNCTION public.complete_stock_count(_count_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  c public.stock_counts%ROWTYPE;
  p record;
  pt record;
  base_unit uuid;
  counted numeric;
  scan_rows bigint;
  diff numeric;
  changes integer := 0;
BEGIN
  IF NOT public.has_role(auth.uid(), 'staff') THEN
    RAISE EXCEPTION 'Your account has not been approved yet';
  END IF;
  SELECT * INTO c FROM public.stock_counts WHERE id = _count_id FOR UPDATE;
  IF NOT FOUND OR c.status = 'completed' THEN
    RAISE EXCEPTION 'This count is already finished';
  END IF;
  FOR p IN SELECT id, stock_base FROM public.products ORDER BY id FOR UPDATE LOOP
    SELECT id INTO base_unit FROM public.product_units
      WHERE product_id = p.id AND contains_unit_id IS NULL;
    CONTINUE WHEN base_unit IS NULL;
    IF EXISTS (SELECT 1 FROM public.product_parts WHERE product_id = p.id) THEN
      FOR pt IN SELECT id, stock FROM public.product_parts WHERE product_id = p.id ORDER BY position LOOP
        SELECT coalesce(sum(base_quantity), 0), count(*) INTO counted, scan_rows
          FROM public.stock_count_scans WHERE count_id = _count_id AND part_id = pt.id;
        CONTINUE WHEN c.scanned_only AND scan_rows = 0;
        diff := counted - pt.stock;
        IF diff <> 0 THEN
          INSERT INTO public.stock_movements (product_id, unit_id, part_id, direction, quantity, reason, note)
            VALUES (p.id, base_unit, pt.id, CASE WHEN diff > 0 THEN 'in' ELSE 'out' END, abs(diff), 'Stock count', c.name);
          changes := changes + 1;
        END IF;
      END LOOP;
    ELSE
      SELECT coalesce(sum(base_quantity), 0), count(*) INTO counted, scan_rows
        FROM public.stock_count_scans WHERE count_id = _count_id AND product_id = p.id;
      CONTINUE WHEN c.scanned_only AND scan_rows = 0;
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