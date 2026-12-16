ALTER TABLE public.products ADD COLUMN shelf_location text NOT NULL DEFAULT '';
GRANT INSERT (shelf_location) ON public.products TO authenticated;
GRANT UPDATE (shelf_location) ON public.products TO authenticated;