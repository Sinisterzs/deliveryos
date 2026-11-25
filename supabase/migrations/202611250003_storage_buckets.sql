-- DeliveryOS — Fase 3: Bucket de Storage e Políticas RLS por Tenant

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'tenant-assets',
  'tenant-assets',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE OR REPLACE FUNCTION public.can_manage_tenant_storage_path(object_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_first_segment text;
  v_tenant_id uuid;
BEGIN
  v_first_segment := split_part(object_name, '/', 1);
  IF v_first_segment = '' THEN
    RETURN false;
  END IF;

  BEGIN
    v_tenant_id := v_first_segment::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN false;
  END;

  RETURN public.is_tenant_member(
    v_tenant_id,
    ARRAY['owner', 'manager']::public.tenant_role[]
  ) OR public.is_superadmin();
END;
$$;

DROP POLICY IF EXISTS "tenant_assets_public_read" ON storage.objects;
CREATE POLICY "tenant_assets_public_read"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'tenant-assets');

DROP POLICY IF EXISTS "tenant_assets_authenticated_insert" ON storage.objects;
CREATE POLICY "tenant_assets_authenticated_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'tenant-assets'
    AND public.can_manage_tenant_storage_path(name)
  );

DROP POLICY IF EXISTS "tenant_assets_authenticated_update" ON storage.objects;
CREATE POLICY "tenant_assets_authenticated_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'tenant-assets'
    AND public.can_manage_tenant_storage_path(name)
  )
  WITH CHECK (
    bucket_id = 'tenant-assets'
    AND public.can_manage_tenant_storage_path(name)
  );

DROP POLICY IF EXISTS "tenant_assets_authenticated_delete" ON storage.objects;
CREATE POLICY "tenant_assets_authenticated_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'tenant-assets'
    AND public.can_manage_tenant_storage_path(name)
  );
