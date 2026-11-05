create or replace function public.shop_folder_is_active(_folder text) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.barbershops b where b.id::text = _folder and b.status = 'active')
$$;
grant execute on function public.shop_folder_is_active(text) to anon, authenticated;

drop policy if exists "logos read" on storage.objects;
create policy "logos read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'barbershop-logos' and (
    public.shop_folder_is_active((storage.foldername(name))[1])
    or (auth.uid() is not null and public.is_platform_admin(auth.uid()))));
