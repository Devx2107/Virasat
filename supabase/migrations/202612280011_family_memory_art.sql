-- An approved object inherits every read permission of its source memory.
create table public.virasat_family_memory_art (
  memory_id uuid primary key references public.virasat_family_memories(id) on delete cascade,
  kind text not null check (kind in ('mango','neem','bicycle','charpai','swing','matka','lantern','unknown')),
  label text not null check (char_length(trim(label)) between 1 and 48),
  color text not null check (color in ('','red','blue','green','brown','gold','purple')),
  slot smallint not null check (slot between 0 and 5)
);
alter table public.virasat_family_memory_art enable row level security;
revoke all on public.virasat_family_memory_art from public, anon, authenticated;
grant select on public.virasat_family_memory_art to authenticated;
create policy memory_art_read on public.virasat_family_memory_art for select to authenticated using (
  exists (select 1 from public.virasat_family_memories m where m.id = memory_id)
);

-- Lock and compare the source so an out-of-date preview cannot be approved.
create function public.virasat_approve_memory_art(target_memory uuid, source_text text, object_kind text, object_label text, object_color text, object_slot smallint)
returns void language plpgsql security definer set search_path = '' as $$
declare source public.virasat_family_memories%rowtype;
begin
  select * into source from public.virasat_family_memories where id = target_memory for update;
  if not found or source.author_id <> auth.uid() or not virasat_private.is_member(source.family_id) then
    raise exception 'Only the memory owner can approve its discovery';
  end if;
  if source.content is distinct from source_text then raise exception 'Memory changed; generate a new preview'; end if;
  if not exists (select 1 from public.virasat_voice_recordings v where v.memory_id = target_memory) then
    raise exception 'This discovery requires a saved voice recording';
  end if;
  insert into public.virasat_family_memory_art(memory_id,kind,label,color,slot)
  values(target_memory,object_kind,trim(object_label),object_color,object_slot)
  on conflict(memory_id) do update set kind=excluded.kind,label=excluded.label,color=excluded.color,slot=excluded.slot;
end $$;
revoke all on function public.virasat_approve_memory_art(uuid,text,text,text,text,smallint) from public, anon;
grant execute on function public.virasat_approve_memory_art(uuid,text,text,text,text,smallint) to authenticated;

-- A transcript edit invalidates approval and requires a fresh discovery.
create function virasat_private.invalidate_memory_art() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.content is distinct from old.content then
    delete from public.virasat_family_memory_art where memory_id = old.id;
    delete from public.virasat_family_discoveries where memory_id = old.id;
  end if;
  return new;
end $$;
create trigger invalidate_memory_art after update of content on public.virasat_family_memories
for each row execute function virasat_private.invalidate_memory_art();

create function virasat_private.remove_recording_art() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.virasat_family_memory_art where memory_id = old.memory_id;
  return old;
end $$;
create trigger remove_recording_art after delete on public.virasat_voice_recordings
for each row execute function virasat_private.remove_recording_art();

-- Reuse content-free notifications, without announcing private-only changes.
create function virasat_private.memory_art_revision() returns trigger language plpgsql security definer set search_path = '' as $$
declare source public.virasat_family_memories%rowtype;
begin
  select * into source from public.virasat_family_memories where id = coalesce(new.memory_id, old.memory_id);
  if found then
    if source.audience = 'family' then perform virasat_private.bump_family_revision(source.family_id);
    else perform virasat_private.bump_personal_revision(source.family_id, source.author_id); end if;
  end if;
  return null;
end $$;
create trigger memory_art_revision after insert or update or delete on public.virasat_family_memory_art
for each row execute function virasat_private.memory_art_revision();
