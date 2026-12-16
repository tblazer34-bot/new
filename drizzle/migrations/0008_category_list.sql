CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (name <> '' AND name = btrim(name)),
  parent_id uuid REFERENCES public.categories(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX categories_name_unique
  ON public.categories (COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
CREATE INDEX categories_parent_idx ON public.categories (parent_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT ALL ON public.categories TO service_role;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can view the category list" ON public.categories
  FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Admins can add categories" ON public.categories
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can rename categories" ON public.categories
  FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete categories" ON public.categories
  FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

ALTER TABLE public.products ADD COLUMN subcategory text NOT NULL DEFAULT '';

-- Two levels only: a subcategory's parent must be a top-level category, and entries never move.
CREATE FUNCTION public.check_category_level() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.parent_id IS DISTINCT FROM OLD.parent_id THEN
    RAISE EXCEPTION 'A subcategory cannot be moved to another category';
  END IF;
  IF NEW.parent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.categories c WHERE c.id = NEW.parent_id AND c.parent_id IS NULL
  ) THEN
    RAISE EXCEPTION 'A subcategory must belong to a category';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER categories_check_level BEFORE INSERT OR UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.check_category_level();

-- Renaming a list entry renames it on the items that use it.
CREATE FUNCTION public.cascade_category_rename() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.name = OLD.name THEN RETURN NEW; END IF;
  IF NEW.parent_id IS NULL THEN
    UPDATE public.products SET category = NEW.name WHERE category = OLD.name;
  ELSE
    UPDATE public.products p SET subcategory = NEW.name
    FROM public.categories c
    WHERE c.id = NEW.parent_id AND p.category = c.name AND p.subcategory = OLD.name;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.cascade_category_rename() FROM public, anon, authenticated;
CREATE TRIGGER categories_cascade_rename AFTER UPDATE OF name ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.cascade_category_rename();

-- A list entry that items still use cannot be deleted.
CREATE FUNCTION public.block_used_category_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.parent_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.products WHERE category = OLD.name) THEN
      RAISE EXCEPTION 'Items still use this category. Move them to another one first.';
    END IF;
  ELSIF EXISTS (
    SELECT 1 FROM public.products p JOIN public.categories c ON c.id = OLD.parent_id
    WHERE p.category = c.name AND p.subcategory = OLD.name
  ) THEN
    RAISE EXCEPTION 'Items still use this subcategory. Move them to another one first.';
  END IF;
  RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.block_used_category_delete() FROM public, anon, authenticated;
CREATE TRIGGER categories_block_used_delete BEFORE DELETE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.block_used_category_delete();

-- An item's category and subcategory must be a pair from the list whenever they are set or changed.
-- A brand-new row may start empty because create_product inserts first and the app fills the pair in right after.
CREATE FUNCTION public.check_product_category() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.category = OLD.category AND NEW.subcategory = OLD.subcategory THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' AND NEW.category = '' AND NEW.subcategory = '' THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.categories s JOIN public.categories c ON c.id = s.parent_id
    WHERE c.parent_id IS NULL AND c.name = NEW.category AND s.name = NEW.subcategory
  ) THEN
    RAISE EXCEPTION 'Choose a category and a subcategory from the list';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.check_product_category() FROM public, anon, authenticated;
CREATE TRIGGER products_check_category BEFORE INSERT OR UPDATE OF category, subcategory ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.check_product_category();