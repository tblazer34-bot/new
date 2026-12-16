ALTER TABLE public.products ADD COLUMN image_path text;

CREATE POLICY "Staff can view product pictures" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'product-images' AND (SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can add product pictures" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-images' AND (SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can replace product pictures" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'product-images' AND (SELECT public.has_role((SELECT auth.uid()), 'staff')))
  WITH CHECK (bucket_id = 'product-images' AND (SELECT public.has_role((SELECT auth.uid()), 'staff')));
CREATE POLICY "Staff can remove product pictures" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'product-images' AND (SELECT public.has_role((SELECT auth.uid()), 'staff')));