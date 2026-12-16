CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text NOT NULL UNIQUE CHECK (length(btrim(sku)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  description text NOT NULL DEFAULT '',
  reorder_level numeric NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
  stock_base numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, DELETE ON public.products TO authenticated;
GRANT INSERT (sku, name, description, reorder_level) ON public.products TO authenticated;
GRANT UPDATE (sku, name, description, reorder_level, updated_at) ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view products" ON public.products FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff can add products" ON public.products FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Staff can edit products" ON public.products FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Staff can delete products" ON public.products FOR DELETE TO authenticated USING (true);

CREATE TABLE public.product_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  barcode text UNIQUE CHECK (barcode IS NULL OR length(btrim(barcode)) > 0),
  contains_qty numeric CHECK (contains_qty IS NULL OR contains_qty > 0),
  contains_unit_id uuid REFERENCES public.product_units(id),
  base_qty numeric NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((contains_unit_id IS NULL) = (contains_qty IS NULL))
);
CREATE INDEX product_units_product_id_idx ON public.product_units (product_id);
CREATE INDEX product_units_contains_unit_id_idx ON public.product_units (contains_unit_id);
CREATE UNIQUE INDEX product_units_one_base_idx ON public.product_units (product_id) WHERE contains_unit_id IS NULL;
CREATE UNIQUE INDEX product_units_name_idx ON public.product_units (product_id, lower(name));
GRANT SELECT, DELETE ON public.product_units TO authenticated;
GRANT INSERT (product_id, name, barcode, contains_qty, contains_unit_id) ON public.product_units TO authenticated;
GRANT UPDATE (name, barcode, contains_qty) ON public.product_units TO authenticated;
GRANT ALL ON public.product_units TO service_role;
ALTER TABLE public.product_units ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view units" ON public.product_units FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff can add units" ON public.product_units FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Staff can edit units" ON public.product_units FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Staff can delete units" ON public.product_units FOR DELETE TO authenticated USING (true);

CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id),
  unit_id uuid NOT NULL REFERENCES public.product_units(id),
  direction text NOT NULL CHECK (direction IN ('in', 'out')),
  quantity numeric NOT NULL CHECK (quantity > 0),
  base_quantity numeric NOT NULL DEFAULT 0,
  reason text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_product_idx ON public.stock_movements (product_id, created_at DESC);
CREATE INDEX stock_movements_unit_idx ON public.stock_movements (unit_id);
CREATE INDEX stock_movements_created_idx ON public.stock_movements (created_at DESC);
GRANT SELECT ON public.stock_movements TO authenticated;
GRANT INSERT (product_id, unit_id, direction, quantity, reason, note) ON public.stock_movements TO authenticated;
GRANT ALL ON public.stock_movements TO service_role;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view movements" ON public.stock_movements FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff can record movements" ON public.stock_movements FOR INSERT TO authenticated WITH CHECK (true);

-- Unit conversion: base_qty = how many smallest units one of this unit holds.
CREATE FUNCTION public.set_unit_base_qty() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  inner_unit public.product_units%ROWTYPE;
BEGIN
  IF NEW.contains_unit_id IS NULL THEN
    NEW.base_qty := 1;
    RETURN NEW;
  END IF;
  IF NEW.contains_unit_id = NEW.id THEN
    RAISE EXCEPTION 'A unit cannot contain itself';
  END IF;
  SELECT * INTO inner_unit FROM public.product_units WHERE id = NEW.contains_unit_id;
  IF NOT FOUND OR inner_unit.product_id <> NEW.product_id THEN
    RAISE EXCEPTION 'The inner unit must belong to the same product';
  END IF;
  NEW.base_qty := NEW.contains_qty * inner_unit.base_qty;
  RETURN NEW;
END $$;
CREATE TRIGGER product_units_set_base_qty BEFORE INSERT OR UPDATE ON public.product_units
  FOR EACH ROW EXECUTE FUNCTION public.set_unit_base_qty();

CREATE FUNCTION public.cascade_unit_base_qty() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  UPDATE public.product_units SET contains_qty = contains_qty WHERE contains_unit_id = NEW.id;
  RETURN NULL;
END $$;
CREATE TRIGGER product_units_cascade_base_qty AFTER UPDATE ON public.product_units
  FOR EACH ROW WHEN (OLD.base_qty IS DISTINCT FROM NEW.base_qty)
  EXECUTE FUNCTION public.cascade_unit_base_qty();

-- Movements: convert to smallest units, update stock on hand, never below zero.
CREATE FUNCTION public.apply_stock_movement() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  u public.product_units%ROWTYPE;
  new_stock numeric;
BEGIN
  SELECT * INTO u FROM public.product_units WHERE id = NEW.unit_id;
  IF NOT FOUND OR u.product_id <> NEW.product_id THEN
    RAISE EXCEPTION 'The unit does not belong to this product';
  END IF;
  NEW.base_quantity := NEW.quantity * u.base_qty * (CASE WHEN NEW.direction = 'in' THEN 1 ELSE -1 END);
  NEW.created_by := auth.uid();
  NEW.created_at := now();
  UPDATE public.products SET stock_base = stock_base + NEW.base_quantity, updated_at = now()
    WHERE id = NEW.product_id RETURNING stock_base INTO new_stock;
  IF new_stock < 0 THEN
    RAISE EXCEPTION 'Not enough stock for this movement';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.apply_stock_movement() FROM public, anon, authenticated;
CREATE TRIGGER stock_movements_apply BEFORE INSERT ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.apply_stock_movement();

-- Create a product together with its smallest unit.
CREATE FUNCTION public.create_product(
  _sku text, _name text, _base_unit text, _barcode text DEFAULT NULL,
  _description text DEFAULT '', _reorder_level numeric DEFAULT 0
) RETURNS uuid
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  new_id uuid;
BEGIN
  INSERT INTO public.products (sku, name, description, reorder_level)
    VALUES (btrim(_sku), btrim(_name), coalesce(_description, ''), coalesce(_reorder_level, 0))
    RETURNING id INTO new_id;
  INSERT INTO public.product_units (product_id, name, barcode)
    VALUES (new_id, btrim(_base_unit), nullif(btrim(coalesce(_barcode, '')), ''));
  RETURN new_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_product(text, text, text, text, text, numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_product(text, text, text, text, text, numeric) TO authenticated, service_role;