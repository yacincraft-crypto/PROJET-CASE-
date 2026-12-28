create table if not exists private.platform_admin_bootstrap (
  id boolean primary key default true check (id = true),
  token_hash text not null,
  claimed_at timestamptz,
  claimed_by uuid references auth.users(id)
);
revoke all on private.platform_admin_bootstrap from public, anon, authenticated;
insert into private.platform_admin_bootstrap(id,token_hash)
values (true,'7b913249455fbf9e84c41dd263f239c3943e19d59ab29388d504ca9e9daa0861')
on conflict (id) do nothing;

create or replace function private.claim_platform_admin(supplied_token text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare actor uuid := auth.uid(); stored_hash text; already_claimed timestamptz;
begin
  if actor is null then raise exception 'Sign in before claiming reseller access' using errcode = '42501'; end if;
  if supplied_token is null or length(supplied_token) < 32 then raise exception 'Invalid activation code' using errcode = '42501'; end if;
  select token_hash, claimed_at into stored_hash, already_claimed
  from private.platform_admin_bootstrap where id = true for update;
  if stored_hash is null or already_claimed is not null then raise exception 'Reseller activation has already been claimed' using errcode = '42501'; end if;
  if encode(extensions.digest(supplied_token, 'sha256'), 'hex') <> stored_hash then raise exception 'Invalid activation code' using errcode = '42501'; end if;
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('platform_role','platform_admin')
  where id = actor;
  update private.platform_admin_bootstrap set claimed_at = now(), claimed_by = actor where id = true;
  return true;
end;
$$;
revoke all on function private.claim_platform_admin(text) from public, anon;
grant execute on function private.claim_platform_admin(text) to authenticated;

create or replace function public.claim_platform_admin(bootstrap_token text)
returns boolean language sql security invoker set search_path = ''
as $$ select private.claim_platform_admin(bootstrap_token); $$;
revoke all on function public.claim_platform_admin(text) from public, anon;
grant execute on function public.claim_platform_admin(text) to authenticated;
