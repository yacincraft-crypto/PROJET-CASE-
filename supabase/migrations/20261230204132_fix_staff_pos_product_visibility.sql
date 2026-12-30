create or replace function private.get_visible_pos_snapshot(target_business uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  actor uuid := auth.uid();
  member_role text;
  raw_payload jsonb;
begin
  if actor is null then return null; end if;

  select s.payload into raw_payload
  from public.business_pos_state s
  where s.business_id = target_business;
  if not found then return null; end if;

  if private.is_platform_admin() then return raw_payload; end if;

  select bm.role into member_role
  from public.business_memberships bm
  join public.businesses b on b.id = bm.business_id
  where bm.business_id = target_business
    and bm.user_id = actor
    and bm.active = true
    and b.status = 'active'
  limit 1;

  if member_role is null then return null; end if;
  if member_role in ('owner','manager') then return raw_payload; end if;
  if member_role = 'kitchen' then
    return jsonb_build_object('orders', coalesce(raw_payload->'orders','[]'::jsonb));
  end if;
  if member_role in ('cashier','waiter') then
    return jsonb_build_object(
      'products', coalesce(raw_payload->'products','[]'::jsonb),
      'orders', coalesce(raw_payload->'orders','[]'::jsonb),
      'tables', coalesce(raw_payload->'tables','[]'::jsonb)
    );
  end if;
  return jsonb_build_object('orders', coalesce(raw_payload->'orders','[]'::jsonb));
end;
$function$;