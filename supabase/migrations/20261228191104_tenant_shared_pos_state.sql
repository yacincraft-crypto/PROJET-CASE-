-- Tenant-isolated shared POS snapshot for all authorized devices.
create table if not exists public.business_pos_state (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  version bigint not null default 1,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  constraint business_pos_state_payload_object check (jsonb_typeof(payload) = 'object')
);
alter table public.business_pos_state enable row level security;
create policy "Members can read own POS state" on public.business_pos_state
for select to authenticated using (public.is_business_member(business_id));
create policy "Members can create POS state" on public.business_pos_state
for insert to authenticated with check (public.is_business_member(business_id));
create policy "Members can update POS state" on public.business_pos_state
for update to authenticated using (public.is_business_member(business_id))
with check (public.is_business_member(business_id));
grant select, insert, update on public.business_pos_state to authenticated;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='business_pos_state') then
    alter publication supabase_realtime add table public.business_pos_state;
  end if;
end $$;
