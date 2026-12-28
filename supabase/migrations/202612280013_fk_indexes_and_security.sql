-- Performance & security hardening from Supabase Advisor checks:
-- 1. Revoke public/anon/authenticated EXECUTE on the event-trigger helper
--    public.rls_auto_enable() (event triggers run automatically on DDL).
-- 2. Add covering indexes for all 15 unindexed foreign keys across public and
--    virasat_private tables.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke all on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

create index if not exists virasat_families_created_by_idx
  on public.virasat_families (created_by);
create index if not exists virasat_family_discoveries_discovered_by_idx
  on public.virasat_family_discoveries (discovered_by);
create index if not exists virasat_family_memories_author_id_idx
  on public.virasat_family_memories (author_id);
create index if not exists virasat_family_question_replies_question_id_idx
  on public.virasat_family_question_replies (question_id);
create index if not exists virasat_family_questions_asked_by_idx
  on public.virasat_family_questions (asked_by);
create index if not exists virasat_family_questions_family_id_idx
  on public.virasat_family_questions (family_id);
create index if not exists virasat_family_questions_investigation_id_idx
  on public.virasat_family_questions (investigation_id);
create index if not exists virasat_investigations_family_id_idx
  on public.virasat_investigations (family_id);
create index if not exists virasat_investigations_owner_id_idx
  on public.virasat_investigations (owner_id);
create index if not exists virasat_shared_investigations_family_id_idx
  on public.virasat_shared_investigations (family_id);
create index if not exists virasat_shared_investigations_owner_id_idx
  on public.virasat_shared_investigations (owner_id);
create index if not exists invitations_created_by_idx
  on virasat_private.invitations (created_by);
create index if not exists invitations_family_id_idx
  on virasat_private.invitations (family_id);
create index if not exists invitations_redeemed_by_idx
  on virasat_private.invitations (redeemed_by);
create index if not exists invitations_revoked_by_idx
  on virasat_private.invitations (revoked_by);
