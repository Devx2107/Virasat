-- ISOLATED EMPTY TEST DATABASE ONLY. This script removes a test membership.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
insert into public.virasat_family_drafts (id, family_id, author_id, content) values
  ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','invented story');
do $$ begin
  begin
    insert into public.virasat_family_draft_audio values ('20000000-0000-0000-0000-000000000001','YQ==','audio/webm');
    raise exception 'audio write succeeded without consent';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.virasat_voice_backup_preferences values ('00000000-0000-0000-0000-000000000001',true);
insert into public.virasat_family_draft_audio values ('20000000-0000-0000-0000-000000000001','YQ==','audio/webm');
update public.virasat_family_drafts set content='revised story' where id='20000000-0000-0000-0000-000000000001' and revision=1;
do $$ begin
  if (select revision from public.virasat_family_drafts where id='20000000-0000-0000-0000-000000000001') <> 2 then raise exception 'revision did not advance'; end if;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
do $$ begin
  if exists (select 1 from public.virasat_family_drafts) then raise exception 'another member can read draft'; end if;
  if exists (select 1 from public.virasat_family_draft_audio) then raise exception 'another member can read audio'; end if;
  update public.virasat_family_drafts set content='intrusion';
  if found then raise exception 'another member can edit draft'; end if;
end $$;
reset role;
delete from public.virasat_family_members where user_id='00000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$ begin
  if exists (select 1 from public.virasat_family_drafts) or exists (select 1 from public.virasat_family_draft_audio) then raise exception 'former member can read drafts'; end if;
end $$;
select 'private draft checks passed' as result;
