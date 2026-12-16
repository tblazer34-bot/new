ALTER TABLE public.products ADD COLUMN category text NOT NULL DEFAULT '';
CREATE INDEX products_category_idx ON public.products (category);