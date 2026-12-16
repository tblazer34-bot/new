ALTER TABLE public.product_parts ADD COLUMN shelf_location text NOT NULL DEFAULT '';
UPDATE public.product_parts part SET shelf_location = product.shelf_location FROM public.products product WHERE product.id = part.product_id AND product.shelf_location <> '';
GRANT UPDATE (shelf_location) ON public.product_parts TO authenticated;