import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'virasat-persistence-'));
process.env.VIRASAT_DATA_DIR = directory;
const { VirasatStore } = await import('../store.mjs');
const path = join(directory, 'store.json');
test.after(() => rm(directory, { recursive: true, force: true }));

test('Concurrent saves preserve the latest complete snapshot', async () => {
  const store = new VirasatStore();
  await store.init();
  const writes = [];
  for (let i = 0; i < 30; i++) {
    store.data.testMarker = `${i}-${'x'.repeat(i * 100)}`;
    writes.push(store.save());
  }
  await Promise.all(writes);
  assert.equal(JSON.parse(await readFile(path, 'utf8')).testMarker, `29-${'x'.repeat(2900)}`);
});

test('Corrupt data fails safely without replacing the original', async () => {
  const damaged = '{"memories": [';
  await writeFile(path, damaged);
  await assert.rejects(new VirasatStore().init(), /existing file was left untouched/);
  assert.equal(await readFile(path, 'utf8'), damaged);
});
