-- Keep authorization helpers out of the exposed public Data API schema.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

alter function public.is_platform_admin() set schema private;
alter function public.is_business_member(uuid) set schema private;
alter function public.has_business_role(uuid, text[]) set schema private;

revoke all on function private.is_platform_admin() from public, anon;
revoke all on function private.is_business_member(uuid) from public, anon;
revoke all on function private.has_business_role(uuid, text[]) from public, anon;
grant execute on function private.is_platform_admin() to authenticated;
grant execute on function private.is_business_member(uuid) to authenticated;
grant execute on function private.has_business_role(uuid, text[]) to authenticated;

revoke all on function public.create_business_for_current_user(text, text, text, text) from public, anon;
grant execute on function public.create_business_for_current_user(text, text, text, text) to authenticated;

create index if not exists business_pos_state_updated_by_idx
  on public.business_pos_state(updated_by);
