alter table public.virasat_investigations add column comparison text check (length(comparison) <= 3000);
alter table public.virasat_investigations add column neutral_question text check (length(neutral_question) <= 500);
grant update (comparison, neutral_question) on public.virasat_investigations to authenticated;
create policy investigation_update_result on public.virasat_investigations for update to authenticated using (
  owner_id = (select auth.uid()) and virasat_private.is_member(family_id)
  and (select count(distinct m.id) from public.virasat_family_memories m where m.family_id = virasat_investigations.family_id and m.id = any(virasat_investigations.memory_ids)) = cardinality(memory_ids)
) with check (
  owner_id = (select auth.uid()) and virasat_private.is_member(family_id)
  and (select count(distinct m.id) from public.virasat_family_memories m where m.family_id = virasat_investigations.family_id and m.id = any(virasat_investigations.memory_ids)) = cardinality(memory_ids)
);
