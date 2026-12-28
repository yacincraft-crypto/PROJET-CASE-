drop policy if exists "Managers can create POS state" on public.business_pos_state;
create policy "Members can create POS state" on public.business_pos_state
for insert to authenticated with check (public.is_business_member(business_id));
drop policy if exists "Managers can update POS state" on public.business_pos_state;
create policy "Members can update POS state" on public.business_pos_state
for update to authenticated using (public.is_business_member(business_id))
with check (public.is_business_member(business_id));
