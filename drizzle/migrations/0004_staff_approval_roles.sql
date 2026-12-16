CREATE TYPE public.app_role AS ENUM ('admin', 'staff');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE POLICY "People can see their own access" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- Everyone who already has an account keeps access; the earliest account is the admin.
INSERT INTO public.user_roles (user_id, role)
  SELECT id, 'staff'::public.app_role FROM auth.users
  ON CONFLICT DO NOTHING;
INSERT INTO public.user_roles (user_id, role)
  SELECT id, 'admin'::public.app_role FROM auth.users ORDER BY created_at LIMIT 1
  ON CONFLICT DO NOTHING;

-- On a database with no admin yet, the first person to sign up becomes the admin.
CREATE OR REPLACE FUNCTION public.grant_first_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    INSERT INTO public.user_roles (user_id, role)
      VALUES (NEW.id, 'admin'), (NEW.id, 'staff')
      ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.grant_first_admin() FROM public, anon, authenticated;

CREATE TRIGGER grant_first_admin_on_signup
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.grant_first_admin();

-- Admin tools: see who signed up, and approve or remove access.
CREATE OR REPLACE FUNCTION public.list_team()
RETURNS TABLE (user_id uuid, email text, joined_at timestamptz, is_staff boolean, is_admin boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only an admin can see the team';
  END IF;
  RETURN QUERY
    SELECT u.id, u.email::text, u.created_at,
           public.has_role(u.id, 'staff'), public.has_role(u.id, 'admin')
    FROM auth.users u
    ORDER BY u.created_at;
END $$;
REVOKE EXECUTE ON FUNCTION public.list_team() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.list_team() TO authenticated;

CREATE OR REPLACE FUNCTION public.set_staff_access(_user_id uuid, _allowed boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only an admin can change who has access';
  END IF;
  IF _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot change your own access';
  END IF;
  IF public.has_role(_user_id, 'admin') THEN
    RAISE EXCEPTION 'An admin''s access cannot be changed here';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = _user_id) THEN
    RAISE EXCEPTION 'Person not found';
  END IF;
  IF _allowed THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, 'staff') ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'staff';
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_staff_access(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_staff_access(uuid, boolean) TO authenticated;

-- Replace the "any signed-in person" rules with "approved staff only".
DROP POLICY "Staff can add settings" ON public.app_settings;
DROP POLICY "Staff can change settings" ON public.app_settings;
DROP POLICY "Staff can view settings" ON public.app_settings;
CREATE POLICY "Staff can view settings" ON public.app_settings FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can add settings" ON public.app_settings FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can change settings" ON public.app_settings FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'staff')));

DROP POLICY "Staff can edit cartons" ON public.product_parts;
DROP POLICY "Staff can view cartons" ON public.product_parts;
CREATE POLICY "Staff can view cartons" ON public.product_parts FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can edit cartons" ON public.product_parts FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'staff')));

DROP POLICY "Staff can add units" ON public.product_units;
DROP POLICY "Staff can delete units" ON public.product_units;
DROP POLICY "Staff can edit units" ON public.product_units;
DROP POLICY "Staff can view units" ON public.product_units;
CREATE POLICY "Staff can view units" ON public.product_units FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can add units" ON public.product_units FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can edit units" ON public.product_units FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can delete units" ON public.product_units FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')));

DROP POLICY "Staff can add products" ON public.products;
DROP POLICY "Staff can delete products" ON public.products;
DROP POLICY "Staff can edit products" ON public.products;
DROP POLICY "Staff can view products" ON public.products;
CREATE POLICY "Staff can view products" ON public.products FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can add products" ON public.products FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can edit products" ON public.products FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can delete products" ON public.products FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')));

DROP POLICY "Staff can record movements" ON public.stock_movements;
DROP POLICY "Staff can view movements" ON public.stock_movements;
CREATE POLICY "Staff can view movements" ON public.stock_movements FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can record movements" ON public.stock_movements FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'staff')));

DROP POLICY "Staff can view counts" ON public.stock_counts;
DROP POLICY "Staff can start counts" ON public.stock_counts;
DROP POLICY "Staff can pause and continue counts" ON public.stock_counts;
CREATE POLICY "Staff can view counts" ON public.stock_counts FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can start counts" ON public.stock_counts FOR INSERT TO authenticated
  WITH CHECK (status = 'open' AND (SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can pause and continue counts" ON public.stock_counts FOR UPDATE TO authenticated
  USING (status <> 'completed' AND (SELECT public.has_role((SELECT auth.uid()), 'staff')))
  WITH CHECK (status = ANY (ARRAY['open', 'paused']) AND (SELECT public.has_role((SELECT auth.uid()), 'staff')));

DROP POLICY "Staff can view count scans" ON public.stock_count_scans;
DROP POLICY "Staff can undo scans in an open count" ON public.stock_count_scans;
CREATE POLICY "Staff can view count scans" ON public.stock_count_scans FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can undo scans in an open count" ON public.stock_count_scans FOR DELETE TO authenticated
  USING (
    (SELECT public.has_role((SELECT auth.uid()), 'staff'))
    AND EXISTS (SELECT 1 FROM public.stock_counts c WHERE c.id = stock_count_scans.count_id AND c.status = 'open')
  );

-- The functions below run with elevated rights, so they check for approved staff themselves.
CREATE OR REPLACE FUNCTION public.generate_barcode()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  body text;
  total integer;
  i integer;
  code text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'staff') THEN
    RAISE EXCEPTION 'Your account has not been approved yet';
  END IF;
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
END $function$;

CREATE OR REPLACE FUNCTION public.split_product_into_cartons(_product_id uuid, _count integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  current_stock numeric;
BEGIN
  IF NOT public.has_role(auth.uid(), 'staff') THEN
    RAISE EXCEPTION 'Your account has not been approved yet';
  END IF;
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
END $function$;

CREATE OR REPLACE FUNCTION public.record_count_scan(_count_id uuid, _barcode text, _quantity numeric DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  u public.product_units%ROWTYPE;
  pt public.product_parts%ROWTYPE;
  batch uuid := gen_random_uuid();
  pid uuid;
  lbl text;
  added numeric;
BEGIN
  IF NOT public.has_role(auth.uid(), 'staff') THEN
    RAISE EXCEPTION 'Your account has not been approved yet';
  END IF;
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
END $function$;

CREATE OR REPLACE FUNCTION public.complete_stock_count(_count_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  c public.stock_counts%ROWTYPE;
  p record;
  pt record;
  base_unit uuid;
  counted numeric;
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
END $function$;