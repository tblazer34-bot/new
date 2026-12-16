CREATE TABLE public.product_parts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position > 0),
  label text NOT NULL CHECK (length(btrim(label)) > 0),
  barcode text UNIQUE CHECK (barcode IS NULL OR length(btrim(barcode)) > 0),
  stock numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, position)
);
GRANT SELECT ON public.product_parts TO authenticated;
GRANT UPDATE (label, barcode) ON public.product_parts TO authenticated;
GRANT ALL ON public.product_parts TO service_role;
ALTER TABLE public.product_parts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view cartons" ON public.product_parts FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff can edit cartons" ON public.product_parts FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

ALTER TABLE public.stock_movements ADD COLUMN part_id uuid REFERENCES public.product_parts(id);
CREATE INDEX stock_movements_part_idx ON public.stock_movements (part_id);
GRANT INSERT (part_id) ON public.stock_movements TO authenticated;

-- A barcode may be used only once across units and cartons.
CREATE FUNCTION public.check_barcode_unique() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.barcode IS NULL THEN RETURN NEW; END IF;
  IF (TG_TABLE_NAME = 'product_units' AND EXISTS (SELECT 1 FROM public.product_parts WHERE barcode = NEW.barcode))
     OR (TG_TABLE_NAME = 'product_parts' AND EXISTS (SELECT 1 FROM public.product_units WHERE barcode = NEW.barcode)) THEN
    RAISE EXCEPTION 'This barcode is already in use' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.check_barcode_unique() FROM public, anon, authenticated;
CREATE TRIGGER product_units_barcode_unique BEFORE INSERT OR UPDATE OF barcode ON public.product_units
  FOR EACH ROW EXECUTE FUNCTION public.check_barcode_unique();
CREATE TRIGGER product_parts_barcode_unique BEFORE INSERT OR UPDATE OF barcode ON public.product_parts
  FOR EACH ROW EXECUTE FUNCTION public.check_barcode_unique();

-- New unique 13-digit barcode (in-store range starting with 20, with a valid check digit).
CREATE SEQUENCE public.barcode_seq;
CREATE FUNCTION public.generate_barcode() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  body text;
  total integer;
  i integer;
  code text;
BEGIN
  LOOP
    body := '20' || lpad(nextval('public.barcode_seq')::text, 10, '0');
    total := 0;
    FOR i IN 1..12 LOOP
      total := total + substr(body, i, 1)::integer * (CASE WHEN i % 2 = 0 THEN 3 ELSE 1 END);
    END LOOP;
    code := body || ((10 - total % 10) % 10)::text;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.product_units WHERE barcode = code)
          AND NOT EXISTS (SELECT 1 FROM public.product_parts WHERE barcode = code);
  END LOOP;
  RETURN code;
END $$;
REVOKE EXECUTE ON FUNCTION public.generate_barcode() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.generate_barcode() TO authenticated, service_role;

-- Split a product into numbered cartons (1/N ... N/N), each with its own barcode.
CREATE FUNCTION public.split_product_into_cartons(_product_id uuid, _count integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  current_stock numeric;
BEGIN
  IF _count IS NULL OR _count < 2 OR _count > 50 THEN
    RAISE EXCEPTION 'Choose between 2 and 50 cartons';
  END IF;
  SELECT stock_base INTO current_stock FROM public.products WHERE id = _product_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found';
  END IF;
  IF current_stock <> 0
     OR EXISTS (SELECT 1 FROM public.product_parts WHERE product_id = _product_id)
     OR EXISTS (SELECT 1 FROM public.stock_movements WHERE product_id = _product_id) THEN
    RAISE EXCEPTION 'Cartons can only be set up once, before any stock is recorded';
  END IF;
  INSERT INTO public.product_parts (product_id, position, label, barcode)
    SELECT _product_id, i, i || '/' || _count, public.generate_barcode()
    FROM generate_series(1, _count) AS i;
END $$;
REVOKE EXECUTE ON FUNCTION public.split_product_into_cartons(uuid, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.split_product_into_cartons(uuid, integer) TO authenticated, service_role;

-- Movements: one carton, or the complete set. Product stock = complete sets.
CREATE OR REPLACE FUNCTION public.apply_stock_movement() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  u public.product_units%ROWTYPE;
  new_stock numeric;
  has_parts boolean;
BEGIN
  SELECT * INTO u FROM public.product_units WHERE id = NEW.unit_id;
  IF NOT FOUND OR u.product_id <> NEW.product_id THEN
    RAISE EXCEPTION 'The unit does not belong to this product';
  END IF;
  NEW.base_quantity := NEW.quantity * u.base_qty * (CASE WHEN NEW.direction = 'in' THEN 1 ELSE -1 END);
  NEW.created_by := auth.uid();
  NEW.created_at := now();

  PERFORM 1 FROM public.products WHERE id = NEW.product_id FOR UPDATE;
  SELECT EXISTS (SELECT 1 FROM public.product_parts WHERE product_id = NEW.product_id) INTO has_parts;

  IF has_parts THEN
    IF NEW.part_id IS NOT NULL THEN
      UPDATE public.product_parts SET stock = stock + NEW.base_quantity
        WHERE id = NEW.part_id AND product_id = NEW.product_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'The carton does not belong to this product';
      END IF;
    ELSE
      UPDATE public.product_parts SET stock = stock + NEW.base_quantity WHERE product_id = NEW.product_id;
    END IF;
    IF EXISTS (SELECT 1 FROM public.product_parts WHERE product_id = NEW.product_id AND stock < 0) THEN
      RAISE EXCEPTION 'Not enough stock for this movement';
    END IF;
    UPDATE public.products
      SET stock_base = (SELECT min(stock) FROM public.product_parts WHERE product_id = NEW.product_id),
          updated_at = now()
      WHERE id = NEW.product_id;
  ELSE
    IF NEW.part_id IS NOT NULL THEN
      RAISE EXCEPTION 'The carton does not belong to this product';
    END IF;
    UPDATE public.products SET stock_base = stock_base + NEW.base_quantity, updated_at = now()
      WHERE id = NEW.product_id RETURNING stock_base INTO new_stock;
    IF new_stock < 0 THEN
      RAISE EXCEPTION 'Not enough stock for this movement';
    END IF;
  END IF;
  RETURN NEW;
END $$;