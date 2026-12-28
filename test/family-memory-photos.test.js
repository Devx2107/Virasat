import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('family memory photos migration enforces RLS, MIME/size checks, author writes, and content-free revisions', async () => {
  const sql = await readFile(new URL('../supabase/migrations/202612280012_family_memory_photos.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes('enable row level security'));
  assert.ok(sql.includes('revoke all on public.virasat_family_memory_photos from public, anon, authenticated'));
  assert.ok(sql.includes("mime_type in ('image/jpeg','image/png','image/webp')"));
  assert.ok(sql.includes('length(photo_base64) between 1 and 2800000'));
  assert.ok(sql.includes('exists(select 1 from public.virasat_family_memories m where m.id = memory_id and m.author_id = (select auth.uid()))'));
  assert.ok(sql.includes('bump_family_revision'));
  assert.ok(sql.includes('bump_personal_revision'));
});
