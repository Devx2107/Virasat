-- Run only on an isolated test database with migrations through 202612290019.
begin;
insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000101', 'author@example.test', now(), '{"family_display_name":"Asha"}'),
  ('00000000-0000-4000-8000-000000000102', 'reader@example.test', now(), '{"family_display_name":"Ravi"}'),
  ('00000000-0000-4000-8000-000000000103', 'invitee@example.test', now(), '{}');
insert into public.virasat_families(id, name, created_by) values
  ('10000000-0000-4000-8000-000000000101', 'Courtyard', '00000000-0000-4000-8000-000000000101'),
  ('10000000-0000-4000-8000-000000000102', 'The other family', '00000000-0000-4000-8000-000000000101');
insert into public.virasat_family_members(family_id,user_id) values
  ('10000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000101'),
  ('10000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000102'),
  ('10000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000101');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000101', true);
insert into public.virasat_family_drafts(id, family_id, author_id, content, audience) values
  ('20000000-0000-4000-8000-000000000101','10000000-0000-4000-8000-000000000101',auth.uid(),'a mango memory','family');
do $$ begin
  begin
    perform public.virasat_backup_draft_audio('20000000-0000-4000-8000-000000000101', 1, 'YQ==', 'audio/webm');
    raise exception 'backup accepted without consent';
  exception when sqlstate 'PVD02' then null; end;
end $$;
insert into public.virasat_voice_backup_preferences values (auth.uid(), true);
select public.virasat_backup_draft_audio('20000000-0000-4000-8000-000000000101', 1, 'YQ==', 'audio/webm');
select public.virasat_backup_draft_audio('20000000-0000-4000-8000-000000000101', 1, 'YQ==', 'audio/webm');
update public.virasat_family_drafts set content = 'a revised mango memory';
do $$
declare
  request uuid := '30000000-0000-4000-8000-000000000101';
  family uuid := '10000000-0000-4000-8000-000000000101';
  draft uuid := '20000000-0000-4000-8000-000000000101';
  art jsonb := '{"kind":"mango","label":"Mango tree","color":"green","slot":2}';
begin
  begin
    perform public.virasat_publish_family_memory(request,family,draft,1,'stale','family','YQ==','audio/webm',null,null,'',art);
    raise exception 'stale publication succeeded';
  exception when sqlstate 'PVD01' then null; end;
  begin
    perform public.virasat_backup_draft_audio(draft, 2, 'Yg==', 'audio/webm');
    raise exception 'different take replaced existing backup';
  exception when sqlstate 'PVD01' then null; end;
  begin
    perform public.virasat_publish_family_memory(request,family,draft,2,'a revised mango memory','family','YQ==','audio/webm','bad','image/gif','',art);
    raise exception 'invalid attachment succeeded';
  exception when check_violation then null; end;
  if exists (select 1 from public.virasat_family_memories m where m.id = request)
    or not exists (select 1 from public.virasat_family_draft_audio a where a.draft_id = draft) then
    raise exception 'failed publication partially committed';
  end if;
  perform public.virasat_publish_family_memory(request,family,draft,2,'a revised mango memory','family','YQ==','audio/webm','Yg==','image/png','A caption',art);
  if public.virasat_publish_family_memory(request,family,draft,2,'a revised mango memory','family','YQ==','audio/webm','Yg==','image/png','A caption',art) <> request then
    raise exception 'an identical retry did not acknowledge the saved request';
  end if;
  begin
    perform public.virasat_publish_family_memory(request,family,draft,2,'newer edits','family','YQ==','audio/webm','Yg==','image/png','A caption',art);
    raise exception 'a retry of edited text falsely acknowledged the earlier version';
  exception when sqlstate 'PVD03' then null; end;
  begin
    perform public.virasat_publish_family_memory(request,family,draft,2,'a revised mango memory','family','YQ==','audio/webm','Yw==','image/png','A caption',art);
    raise exception 'a retry of an edited attachment falsely acknowledged the earlier version';
  exception when sqlstate 'PVD03' then null; end;
  if exists (select 1 from public.virasat_family_drafts d where d.id = draft)
    or exists (select 1 from public.virasat_family_draft_audio a where a.draft_id = draft)
    or not exists (select 1 from public.virasat_family_memory_art a where a.memory_id = request)
    or not exists (select 1 from public.virasat_voice_recordings v where v.memory_id = request)
    or not exists (select 1 from public.virasat_family_memory_photos p where p.memory_id = request and p.photo_base64 = 'Yg==')
    or not exists (select 1 from public.virasat_family_memories m where m.id = request and m.content = 'a revised mango memory') then
    raise exception 'publication did not promote all reviewed parts and clear the draft';
  end if;
end $$;

insert into public.virasat_family_memories(id,family_id,author_id,content,audience) values
  ('30000000-0000-4000-8000-000000000102','10000000-0000-4000-8000-000000000101',auth.uid(),'threads about mango','family'),
  ('30000000-0000-4000-8000-000000000103','10000000-0000-4000-8000-000000000101',auth.uid(),'private mango secret','private'),
  ('30000000-0000-4000-8000-000000000104','10000000-0000-4000-8000-000000000102',auth.uid(),'elsewhere mango','family');
insert into public.virasat_investigations(id,family_id,owner_id,title,memory_ids) values
  ('40000000-0000-4000-8000-000000000101','10000000-0000-4000-8000-000000000101',auth.uid(),'mango threads',
    array['30000000-0000-4000-8000-000000000101','30000000-0000-4000-8000-000000000102']::uuid[]);
insert into public.virasat_shared_investigations(investigation_id,owner_id,family_id,title,memory_ids)
select id,owner_id,family_id,title,memory_ids from public.virasat_investigations;
select set_config('test.question', public.virasat_ask_family('40000000-0000-4000-8000-000000000101','What do you remember about mango trees?')::text, true);
select public.virasat_send_inbox_invitation('10000000-0000-4000-8000-000000000101','invitee@example.test');
select public.virasat_send_inbox_invitation('10000000-0000-4000-8000-000000000101','invitee@example.test');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000102', true);
do $$ begin
  if (select count(*) from public.virasat_search_family('mango',null)) <> 5
    or (select count(*) from public.virasat_search_family('Asha',null) where kind = 'person') <> 1
    or exists (select 1 from public.virasat_search_family('mango','10000000-0000-4000-8000-000000000102'))
    or exists (select 1 from public.virasat_search_family('%',null)) then
    raise exception 'search scope, literal text, or categories are incorrect';
  end if;
  if (select count(*) from public.virasat_family_inbox() where kind='discovery' and read_at is null) <> 1 then
    raise exception 'expected exactly one unread discovery';
  end if;
  update public.virasat_family_notifications set read_at = now() where read_at is null;
  if exists (select 1 from public.virasat_family_inbox() where read_at is null) then raise exception 'read state did not persist'; end if;
end $$;
select set_config('test.reply', public.virasat_reply_to_question(current_setting('test.question')::uuid,'A memory about the mango tree')::text, true);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000103', true);
do $$
declare invitation uuid;
begin
  if exists (select 1 from public.virasat_search_family('mango',null))
    or (select count(*) from public.virasat_family_inbox() where kind = 'invitation' and family_name = 'Courtyard') <> 1 then
    raise exception 'invitation leaked content or duplicate alerts';
  end if;
  select i.target_id into invitation from public.virasat_family_inbox() i;
  perform public.virasat_accept_inbox_invitation(invitation);
  if not exists (select 1 from public.virasat_family_inbox() where kind = 'invitation' and accepted and read_at is not null) then
    raise exception 'invitation acceptance did not persist';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000101', true);
do $$ begin
  if (select count(*) from public.virasat_family_inbox() where kind = 'reply' and target_id = current_setting('test.question')::uuid) <> 1
    or (select count(*) from public.virasat_search_family('elsewhere',null)) <> 1
    or exists (select 1 from public.virasat_search_family('elsewhere','10000000-0000-4000-8000-000000000101')) then
    raise exception 'reply inbox or all-family search failed';
  end if;
end $$;
update public.virasat_family_memories set audience='private' where id='30000000-0000-4000-8000-000000000101';

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000102', true);
do $$ begin
  if exists (select 1 from public.virasat_family_inbox() where kind='discovery')
    or exists (select 1 from public.virasat_search_family('mango',null) where kind in ('discovery','shared-investigation')) then
    raise exception 'withdrawn source is still indexed or visible in inbox';
  end if;
end $$;
update public.virasat_family_memories set audience='private' where id=current_setting('test.reply')::uuid;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000101', true);
do $$ begin
  if exists (select 1 from public.virasat_family_inbox() where kind='reply') then raise exception 'withdrawn reply is still in inbox'; end if;
end $$;
select public.virasat_remove_family_member('10000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000103');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000103', true);
do $$ begin
  if exists (select 1 from public.virasat_family_inbox()) or exists (select 1 from public.virasat_family_people(null)) then
    raise exception 'former member retained access';
  end if;
end $$;

-- Joining by code leaves any earlier addressed invitation pending.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000101', true);
select set_config('test.alternate_code', public.virasat_create_invitation('10000000-0000-4000-8000-000000000102'), true);
select public.virasat_send_inbox_invitation('10000000-0000-4000-8000-000000000102','reader@example.test');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000102', true);
select set_config('test.pending_invitation', i.target_id::text, true)
from public.virasat_family_inbox() i
where i.kind='invitation' and i.family_id='10000000-0000-4000-8000-000000000102';
select public.virasat_accept_invitation(current_setting('test.alternate_code'));
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000101', true);
select public.virasat_remove_family_member('10000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000102');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000102', true);
do $$
declare old_invitation uuid := current_setting('test.pending_invitation')::uuid;
begin
  if old_invitation is null then raise exception 'Pending invitation fixture was not created'; end if;
  begin
    perform public.virasat_accept_inbox_invitation(old_invitation);
  exception when raise_exception then
    if sqlerrm <> 'Invitation is unavailable' then raise; end if;
    if exists (select 1 from public.virasat_family_inbox() i where i.target_id=old_invitation) then
      raise exception 'Revoked invitation is still visible';
    end if;
    return;
  end;
  raise exception 'A pending invitation restored removed membership';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000101', true);
select public.virasat_send_inbox_invitation('10000000-0000-4000-8000-000000000102','reader@example.test');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000102', true);
select public.virasat_accept_inbox_invitation(i.target_id)
from public.virasat_family_inbox() i
where i.kind='invitation' and i.family_id='10000000-0000-4000-8000-000000000102' and not i.accepted;
do $$ begin
  if not exists (select 1 from public.virasat_family_members where family_id='10000000-0000-4000-8000-000000000102') then
    raise exception 'A newly issued invitation could not restore membership';
  end if;
end $$;

reset role;
do $$
declare family uuid := '10000000-0000-4000-8000-000000000101';
begin
  if not exists (select 1 from public.virasat_family_revisions where family_id=family and revision > 1)
    or not exists (select 1 from public.virasat_personal_revisions where family_id=family) then
    raise exception 'Memory changes did not publish their family and personal revisions';
  end if;
  delete from public.virasat_families where id=family;
  if not found or exists (select 1 from public.virasat_family_memories where family_id=family)
    or exists (select 1 from public.virasat_family_revisions where family_id=family)
    or exists (select 1 from public.virasat_personal_revisions where family_id=family) then
    raise exception 'Deleting a family did not cascade through its memories and revisions';
  end if;
end $$;
rollback;
select 'family workflow database checks passed' as result;
