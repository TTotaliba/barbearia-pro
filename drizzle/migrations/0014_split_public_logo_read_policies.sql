DROP POLICY IF EXISTS "logos read" ON storage.objects;

CREATE POLICY "logos read anon"
ON storage.objects
FOR SELECT
TO anon
USING (
  bucket_id = 'barbershop-logos'
  AND public.shop_folder_is_active((storage.foldername(name))[1])
);

CREATE POLICY "logos read authenticated"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'barbershop-logos'
  AND (
    public.shop_folder_is_active((storage.foldername(name))[1])
    OR (auth.uid() IS NOT NULL AND public.is_platform_admin(auth.uid()))
  )
);