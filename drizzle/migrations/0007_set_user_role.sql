CREATE OR REPLACE FUNCTION public.set_user_role(_user_id uuid, _role text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only an admin can change roles';
  END IF;
  IF _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot change your own role';
  END IF;
  IF _role NOT IN ('none', 'staff', 'admin') THEN
    RAISE EXCEPTION 'Unknown role';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = _user_id) THEN
    RAISE EXCEPTION 'Person not found';
  END IF;
  IF _role = 'none' THEN
    DELETE FROM public.user_roles WHERE user_id = _user_id;
  ELSIF _role = 'staff' THEN
    DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'admin';
    INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, 'staff') ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role)
      VALUES (_user_id, 'staff'), (_user_id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_user_role(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_user_role(uuid, text) TO authenticated, service_role;

COMMENT ON FUNCTION public.set_staff_access(uuid, boolean) IS 'DEPRECATED: replaced by set_user_role';