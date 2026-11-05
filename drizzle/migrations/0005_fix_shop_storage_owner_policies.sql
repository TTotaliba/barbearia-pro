-- The previous owner checks referenced `name` inside a subquery joining barbershops,
-- which resolved to barbershops.name instead of storage.objects.name, so owners could never upload.
create or replace function public.can_manage_shop_folder(_folder text) returns boolean
language sql stable security definer set search_path=public as $$
  select auth.uid() is not null and (
    public.is_platform_admin(auth.uid())
    or exists(
      select 1 from public.memberships m join public.barbershops b on b.id = m.barbershop_id
      where m.user_id = auth.uid() and m.role = 'owner' and m.active and b.status = 'active'
        and m.barbershop_id::text = _folder)
  )
$$;
revoke execute on function public.can_manage_shop_folder(text) from public, anon;
grant execute on function public.can_manage_shop_folder(text) to authenticated;

drop policy if exists "logos write" on storage.objects;
drop policy if exists "logos update" on storage.objects;
drop policy if exists "logos delete" on storage.objects;
create policy "logos write" on storage.objects for insert to authenticated
  with check (bucket_id = 'barbershop-logos' and public.can_manage_shop_folder((storage.foldername(storage.objects.name))[1]));
create policy "logos update" on storage.objects for update to authenticated
  using (bucket_id = 'barbershop-logos' and public.can_manage_shop_folder((storage.foldername(storage.objects.name))[1]));
create policy "logos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'barbershop-logos' and public.can_manage_shop_folder((storage.foldername(storage.objects.name))[1]));