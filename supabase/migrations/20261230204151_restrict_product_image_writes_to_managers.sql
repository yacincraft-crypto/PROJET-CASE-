drop policy if exists cc_product_images_member_insert on storage.objects;
drop policy if exists cc_product_images_member_update on storage.objects;
drop policy if exists cc_product_images_member_delete on storage.objects;

create policy cc_product_images_manager_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'product-images'
  and coalesce((storage.foldername(name))[1], '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and private.has_business_role(((storage.foldername(name))[1])::uuid, array['owner','manager'])
);

create policy cc_product_images_manager_update
on storage.objects for update to authenticated
using (
  bucket_id = 'product-images'
  and coalesce((storage.foldername(name))[1], '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and private.has_business_role(((storage.foldername(name))[1])::uuid, array['owner','manager'])
)
with check (
  bucket_id = 'product-images'
  and coalesce((storage.foldername(name))[1], '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and private.has_business_role(((storage.foldername(name))[1])::uuid, array['owner','manager'])
);

create policy cc_product_images_manager_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'product-images'
  and coalesce((storage.foldername(name))[1], '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and private.has_business_role(((storage.foldername(name))[1])::uuid, array['owner','manager'])
);