CREATE TABLE public.carton_alert_acks (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  shortage text NOT NULL,
  acknowledged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.carton_alert_acks TO authenticated;
GRANT ALL ON public.carton_alert_acks TO service_role;

ALTER TABLE public.carton_alert_acks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff read their own acknowledgements" ON public.carton_alert_acks
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'staff')));

CREATE POLICY "Staff add their own acknowledgements" ON public.carton_alert_acks
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'staff')));

CREATE POLICY "Staff update their own acknowledgements" ON public.carton_alert_acks
  FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'staff')))
  WITH CHECK (user_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'staff')));

CREATE POLICY "Staff delete their own acknowledgements" ON public.carton_alert_acks
  FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'staff')));