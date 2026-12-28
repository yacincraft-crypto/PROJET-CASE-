-- Café Comptoir multi-tenant account foundation
-- Apply with Supabase SQL Editor after connecting the correct project.
create extension if not exists pgcrypto;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  business_type text not null default 'cafe' check (business_type in ('cafe','restaurant','coffee_shop','other')),
  status text not null default 'active' check (status in ('active','suspended','pending')),
  currency text not null default 'DZD',
  timezone text not null default 'Africa/Algiers',
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.business_memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','manager','cashier','waiter','kitchen')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id,user_id)
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  plan text not null default 'starter' check (plan in ('starter','pro','multi_site')),
  status text not null default 'trial' check (status in ('trial','active','past_due','suspended','cancelled')),
  device_limit integer not null default 2 check (device_limit > 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.business_devices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  device_name text not null,
  device_type text not null default 'desktop',
  device_fingerprint text not null,
  active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id,device_fingerprint)
);

create index if not exists business_memberships_user_idx on public.business_memberships(user_id);
create index if not exists business_memberships_business_idx on public.business_memberships(business_id);

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer
set search_path = '' as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'platform_role') = 'platform_admin', false);
$$;

create or replace function public.is_business_member(target_business uuid)
returns boolean language sql stable security definer
set search_path = '' as $$
  select exists (
    select 1 from public.business_memberships m
    join public.businesses b on b.id = m.business_id
    where m.business_id = target_business
      and m.user_id = (select auth.uid())
      and m.active = true and b.status = 'active'
  );
$$;

create or replace function public.has_business_role(target_business uuid, allowed_roles text[])
returns boolean language sql stable security definer
set search_path = '' as $$
  select exists (
    select 1 from public.business_memberships m
    join public.businesses b on b.id = m.business_id
    where m.business_id = target_business
      and m.user_id = (select auth.uid())
      and m.active = true and b.status = 'active'
      and m.role = any(allowed_roles)
  );
$$;

create or replace function public.create_business_for_current_user(
  business_name text,
  business_slug text,
  kind text default 'cafe',
  currency_code text default 'DZD'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare new_business_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if length(trim(business_name)) < 2 then raise exception 'Business name is too short'; end if;
  if business_slug !~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$' then raise exception 'Invalid business slug'; end if;
  insert into public.businesses(name,slug,business_type,currency)
  values (trim(business_name),lower(business_slug),kind,currency_code)
  returning id into new_business_id;
  insert into public.business_memberships(business_id,user_id,role)
  values (new_business_id,auth.uid(),'owner');
  insert into public.subscriptions(business_id,plan,status,device_limit)
  values (new_business_id,'starter','trial',2);
  return new_business_id;
end;
$$;

revoke all on function public.create_business_for_current_user(text,text,text,text) from public;
grant execute on function public.create_business_for_current_user(text,text,text,text) to authenticated;

alter table public.businesses enable row level security;
alter table public.profiles enable row level security;
alter table public.business_memberships enable row level security;
alter table public.subscriptions enable row level security;
alter table public.business_devices enable row level security;

drop policy if exists businesses_read on public.businesses;
create policy businesses_read on public.businesses for select to authenticated
using (public.is_platform_admin() or public.is_business_member(id));

drop policy if exists businesses_update on public.businesses;
create policy businesses_update on public.businesses for update to authenticated
using (public.is_platform_admin() or public.has_business_role(id,array['owner']))
with check (public.is_platform_admin() or public.has_business_role(id,array['owner']));

drop policy if exists profiles_read_self on public.profiles;
create policy profiles_read_self on public.profiles for select to authenticated
using (user_id = (select auth.uid()) or public.is_platform_admin());

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles for insert to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists memberships_read on public.business_memberships;
create policy memberships_read on public.business_memberships for select to authenticated
using (public.is_platform_admin() or public.is_business_member(business_id));

drop policy if exists memberships_manage on public.business_memberships;
create policy memberships_manage on public.business_memberships for all to authenticated
using (public.is_platform_admin() or public.has_business_role(business_id,array['owner','manager']))
with check (
  (public.is_platform_admin() or public.has_business_role(business_id,array['owner','manager']))
  and role in ('manager','cashier','waiter','kitchen')
);

drop policy if exists subscriptions_read on public.subscriptions;
create policy subscriptions_read on public.subscriptions for select to authenticated
using (public.is_platform_admin() or public.is_business_member(business_id));

drop policy if exists subscriptions_admin_all on public.subscriptions;
create policy subscriptions_admin_all on public.subscriptions for all to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists devices_read on public.business_devices;
create policy devices_read on public.business_devices for select to authenticated
using (public.is_platform_admin() or public.is_business_member(business_id));

drop policy if exists devices_manage on public.business_devices;
create policy devices_manage on public.business_devices for all to authenticated
using (public.is_platform_admin() or public.has_business_role(business_id,array['owner','manager']))
with check (public.is_platform_admin() or public.has_business_role(business_id,array['owner','manager']));

comment on table public.businesses is 'Tenant boundary: each café or restaurant is a separate business.';
comment on table public.business_memberships is 'Worker accounts and business roles; one user may belong to multiple businesses.';
comment on table public.subscriptions is 'Reseller-managed plans and device limits.';
comment on table public.business_devices is 'Registered POS devices belonging to a single tenant.';
