import { createWorld } from './world.js';
import { familyMarkers } from './family-world.js';

const projectUrl = 'https://wxvoqcnmgycwrutpkars.supabase.co';
const publicKey = 'sb_publishable_GNmsDwzMslY3plDYptcjcA_FVrU0PU9';
const client = window.supabase.createClient(projectUrl, publicKey);
const $ = id => document.getElementById(id);
let user = null;
let memoryVersion = 0;
let accessibleMemories = [];
const worldState = { mode: 'explore', scene: 'courtyard', era: 'twilight', viewerColor: '#607e72', draft: [], saved: [], peers: [], destinations: [], selected: null, suggestion: null };
function clearMemories() {
  memoryVersion++;
  accessibleMemories = [];
  worldState.saved = [];
  $('memories').replaceChildren();
  $('discovered').textContent = '';
}
createWorld($('family-map'), () => ({ ...worldState, mode: $('family-content').hidden ? 'refine' : 'explore' }), id => {
  const marker = worldState.saved.find(item => item.id === id);
  const memory = accessibleMemories.find(item => item.id === id);
  if (!marker || !memory) return;
  marker.revealed = true;
  $('discovered').textContent = memory.content;
}, () => {}, () => {}, () => {}, () => !$('family-content').hidden);
const status = message => { $('status').textContent = message; };
const run = fn => async event => { event?.preventDefault(); try { await fn(); } catch (error) { status(error.message || 'Something went wrong.'); } };
const checked = ({ data, error }) => { if (error) throw error; return data; };

async function showSession(session) {
  clearMemories();
  user = session?.user || null;
  $('auth').hidden = !!user; $('space').hidden = !user;
  $('account').textContent = user ? `Signed in as ${user.email}` : '';
  $('invite-result').textContent = ''; $('password').value = '';
  if (user) await refreshFamilies();
  else { $('families').replaceChildren(); $('family-content').hidden = true; }
}
async function refreshFamilies(selected) {
  clearMemories();
  const currentUser = user?.id;
  const families = checked(await client.from('virasat_families').select('id,name').order('created_at'));
  if (!user || user.id !== currentUser) return;
  $('families').replaceChildren(...families.map(f => new Option(f.name, f.id)));
  if (selected) $('families').value = selected;
  $('family-content').hidden = !$('families').value;
  if ($('families').value) await refreshMemories();
}
async function refreshMemories() {
  clearMemories();
  const requestVersion = memoryVersion, familyId = $('families').value, currentUser = user?.id;
  const rows = checked(await client.from('virasat_family_memories').select('id,author_id,content,audience,created_at').eq('family_id', familyId).order('created_at', { ascending: false }));
  if (memoryVersion !== requestVersion || !user || user.id !== currentUser || $('families').value !== familyId) return;
  accessibleMemories = rows;
  worldState.saved = familyMarkers(rows);
  $('memories').replaceChildren(...rows.map(row => {
    const article = document.createElement('article'); article.className = 'memory';
    const text = document.createElement('div'); text.textContent = row.content;
    const meta = document.createElement('small'); meta.textContent = `${row.author_id === user.id ? 'Your memory' : 'Family member'} · ${row.audience} · ${new Date(row.created_at).toLocaleDateString()}`;
    article.append(text, meta);
    if (row.author_id === user.id) {
      const edit = document.createElement('button');
      edit.type = 'button'; edit.textContent = 'Edit my memory';
      edit.onclick = () => {
        if (article.querySelector('form')) return;
        const form = document.createElement('form');
        const label = document.createElement('label'); label.textContent = 'Edit memory';
        const field = document.createElement('textarea'); field.value = row.content; field.required = true; field.maxLength = 10000;
        label.append(field);
        const save = document.createElement('button'); save.type = 'submit'; save.textContent = 'Save changes';
        const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Cancel'; cancel.onclick = () => form.remove();
        form.append(label, save, cancel);
        form.onsubmit = run(async () => {
          const content = field.value.trim();
          if (!content) throw new Error('A memory cannot be empty.');
          // Refuse to overwrite a memory edited since this copy was loaded.
          const result = await client.from('virasat_family_memories').update({ content }).eq('id', row.id).eq('content', row.content).select('id').maybeSingle();
          const updated = checked(result);
          if (!updated) throw new Error('This memory changed or is no longer available. Refresh before editing.');
          await refreshMemories(); status('Memory updated.');
        });
        article.append(form); field.focus();
      };
      const visibility = document.createElement('button');
      visibility.textContent = row.audience === 'private' ? 'Share with family' : 'Make private';
      visibility.onclick = run(async () => {
        const audience = row.audience === 'private' ? 'family' : 'private';
        if (audience === 'family' && !confirm('Share this memory with all members of this family?')) return;
        checked(await client.from('virasat_family_memories').update({ audience }).eq('id', row.id).select('id').single());
        await refreshMemories();
        status(audience === 'family' ? 'Memory shared with your family.' : 'Memory made private.');
      });
      const del = document.createElement('button'); del.textContent = 'Delete my memory'; del.onclick = run(async () => { if (!confirm('Permanently delete this memory?')) return; checked(await client.from('virasat_family_memories').delete().eq('id', row.id)); await refreshMemories(); });
      article.append(edit, visibility, del);
    }
    return article;
  }));
}
$('auth-form').onsubmit = run(async () => { const data = checked(await client.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value })); await showSession(data.session); status('Signed in.'); });
$('signup').onclick = run(async () => { if (!$('auth-form').reportValidity()) return; const data = checked(await client.auth.signUp({ email: $('email').value.trim(), password: $('password').value })); $('password').value = ''; if (data.session) { await showSession(data.session); status('Account created.'); } else status('Check your email to confirm your account, then return here to sign in.'); });
$('signout').onclick = run(async () => { checked(await client.auth.signOut()); await showSession(null); status('Signed out.'); });
$('create-family').onsubmit = run(async () => { const id = checked(await client.rpc('virasat_create_family', { family_name: $('family-name').value })); $('family-name').value = ''; await refreshFamilies(id); status('Family created.'); });
$('join-family').onsubmit = run(async () => { const id = checked(await client.rpc('virasat_accept_invitation', { invite_token: $('invite-code').value.trim() })); $('invite-code').value = ''; await refreshFamilies(id); status('You joined the family.'); });
$('families').onchange = run(async () => { $('invite-result').textContent = ''; await refreshMemories(); });
$('refresh-memories').onclick = run(async () => { await refreshMemories(); status('Family memories refreshed.'); });
$('invite').onclick = run(async () => { const token = checked(await client.rpc('virasat_create_invitation', { target_family: $('families').value })); $('invite-result').textContent = `Share privately: ${token} (one use, expires in seven days). Anyone with this code who signs in can join this family.`; });
$('create-memory').onsubmit = run(async () => { checked(await client.from('virasat_family_memories').insert({ family_id: $('families').value, author_id: user.id, content: $('memory').value, audience: $('audience').value })); $('memory').value = ''; await refreshMemories(); status('Memory saved.'); });
client.auth.getSession().then(({ data, error }) => { if (error) throw error; return showSession(data.session); }).catch(error => status(error.message));
client.auth.onAuthStateChange((_event, session) => { setTimeout(() => showSession(session).catch(error => status(error.message)), 0); });

