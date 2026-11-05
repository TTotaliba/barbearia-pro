-- Logos are readable for active shops (public site) and by members/admins
create policy "logos read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'barbershop-logos' and (
    exists(select 1 from public.barbershops b
           where b.id::text = (storage.foldername(name))[1] and b.status = 'active')
    or (auth.uid() is not null and public.is_platform_admin(auth.uid()))));
