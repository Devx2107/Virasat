import {arrange,blockReason,canPlace,catalog,colors,exampleObjects,exampleText,findNearbyClearSpot,matchPrevious,normalizeObjects} from './model.js';
import {createWorld,WIDTH,HEIGHT} from './world.js';
import {listen} from './mic.js';

const $=id=>document.getElementById(id);
const urlParams=new URLSearchParams(location.search);
let viewerId=urlParams.get('as')||'ananya';
const state={
  mode:'explore',scene:'courtyard',viewerColor:'#607e72',
  draft:[],saved:[],peers:[],destinations:[],selected:null,suggestion:null,
};
let snapshot=null,worldSocket=null,inspectedItem=null;
const undo=[];
let keyReady=false,recording=null,connecting=false,finishing=false,pending=false;
let version=0,requestController,sourceAudio=null,draftOrigin='';
let drag=null,noticeTimer,currentAudioUrl='',draftAudioUrl='';
let appliedTranscript='',recordedTranscript='';
let language='',pendingQuestion='',lastTimingMs=null,lastNearbyId='',lastPortalKey='';

const blockLabels={
  doorway:'the doorway path',gate:'the gate entrance',well:'the stone well',
  player:'where you are standing',wall:'the courtyard wall',object:'another object',
};
const sceneTitles={
  courtyard:'The ancestral home',
  station:'Neighbourhood station',
  lahore:'Lahore · Fabric shop',
};
const sceneNotes={
  courtyard:'Walk through the open gate to reach the station.',
  station:'Walk right to board the train, or left to return home.',
  lahore:'Imagined layout · exact street address unknown.',
};

function feedback(message,error=false){
  $('feedback').textContent=message;
  $('feedback').dataset.error=String(error);
}
function showQuestion(text){
  pendingQuestion=text||'';
  $('question').textContent=pendingQuestion?`Follow-up: ${pendingQuestion}`:'';
  $('question').hidden=!pendingQuestion;
}
function setSuggestion(next){
  state.suggestion=next;
  if(!next){$('suggestion-box').hidden=true;return;}
  $('suggestion-text').textContent=`Can’t block ${blockLabels[next.reason]||'that spot'}. Kept the previous position — move ${next.label} to a nearby clear spot?`;
  $('suggestion-box').hidden=false;
}
function setDraftAudio(blob){
  if(draftAudioUrl)URL.revokeObjectURL(draftAudioUrl);
  draftAudioUrl=blob?URL.createObjectURL(blob):'';
  $('draft-audio').hidden=!draftAudioUrl;
  if(draftAudioUrl)$('draft-audio').src=draftAudioUrl;
  else {$('draft-audio').removeAttribute('src');$('draft-audio').load();}
}
function toast(message){
  clearTimeout(noticeTimer);
  $('listen-hint').hidden=true;
  $('notice').textContent=message;
  $('notice').hidden=false;
  noticeTimer=setTimeout(()=>{$('notice').hidden=true;lastNearbyId='';},4100);
}
function blobToBase64(blob){
  return new Promise((resolve,reject)=>{
    const r=new FileReader();
    r.onload=()=>resolve(r.result);
    r.onerror=reject;
    r.readAsDataURL(blob);
  });
}

// Tabs
document.querySelectorAll('.tab').forEach(btn=>{
  btn.addEventListener('click',()=>{
    const target=btn.dataset.tab;
    document.querySelectorAll('.tab').forEach(b=>b.setAttribute('aria-selected',String(b===btn)));
    document.querySelectorAll('.tab-panel').forEach(p=>p.hidden=p.id!==`panel-${target}`);
  });
});

function setScene(next){
  if(!state.destinations.some(d=>d.id===next))return;
  state.scene=next;
  $('scene-title').textContent=sceneTitles[next]||'The ancestral home';
  $('scene-note').textContent=sceneNotes[next]||'';
  $('evidence').hidden=true;
  inspectedItem=null;
  renderDestinations();
  paintJournal();
  sendMove({scene:next,x:next==='station'?60:next==='lahore'?200:204,y:next==='station'?154:next==='lahore'?196:188,facing:'down'});
  $('map').focus();
}

function renderDestinations(){
  $('destinations').replaceChildren(...state.destinations.map(d=>{
    const b=document.createElement('button');
    b.type='button';
    b.className='dest-btn';
    b.textContent=d.id==='courtyard'?'Courtyard':d.id==='station'?'Station':'Lahore';
    b.title=d.year?`${d.label} (${d.year})`:d.label;
    if(d.id===state.scene)b.setAttribute('aria-current','page');
    b.addEventListener('click',()=>setScene(d.id));
    return b;
  }));
}

function applySnapshot(data){
  snapshot=data;
  viewerId=data.viewer.id;
  state.viewerColor=data.viewer.color;
  state.destinations=data.destinations;
  // Populate viewer & capsule dropdowns once or keep selection synced
  if(!$('viewer').options.length){
    $('viewer').replaceChildren(...data.members.map(m=>new Option(`${m.name} (${m.role==='organizer'?'org':m.role})`,m.id)));
  }
  $('viewer').value=viewerId;
  if(!$('cap-recipient').options.length){
    $('cap-recipient').replaceChildren(...data.members.filter(m=>m.role!=='guest').map(m=>new Option(m.name,m.id)));
    $('cap-recipient').value='ananya';
  }
  if(!$('cap-guardian').options.length){
    $('cap-guardian').replaceChildren(...data.members.filter(m=>m.role!=='guest').map(m=>new Option(m.name,m.id)));
    $('cap-guardian').value='papa';
  }
  // If current scene became inaccessible (e.g. withdrew last Lahore memory), return home.
  if(!state.destinations.some(d=>d.id===state.scene)){
    state.scene='courtyard';
    $('scene-title').textContent=sceneTitles.courtyard;
    $('scene-note').textContent=sceneNotes.courtyard;
  }
  state.saved=data.objects||[];
  if(inspectedItem){
    const stillThere=state.saved.find(o=>o.id===inspectedItem.id);
    if(!stillThere){inspectedItem=null;$('evidence').hidden=true;}
    else inspectedItem=stillThere;
  }
  renderDestinations();
  paintJournal();
  renderStories();
  renderCapsules();
  renderInvites();
}

function connectWorld(){
  if(worldSocket){try{worldSocket.close();}catch{}}
  const proto=location.protocol==='https:'?'wss:':'ws:';
  const ws=new WebSocket(`${proto}//${location.host}/api/world-ws?as=${encodeURIComponent(viewerId)}&scene=${encodeURIComponent(state.scene)}`);
  worldSocket=ws;
  ws.addEventListener('message',e=>{
    let msg;try{msg=JSON.parse(e.data);}catch{return;}
    if(msg.event==='world') applySnapshot(msg.data);
    if(msg.event==='presence'){
      state.peers=(msg.peers||[]).filter(p=>p.viewerId!==viewerId);
      const count=state.peers.length+1;
      $('peers-badge').textContent=`${count} online`;
    }
  });
  ws.addEventListener('close',()=>{
    if(worldSocket===ws) setTimeout(()=>{if(worldSocket===ws)connectWorld();},2000);
  });
}

function sendMove(pos){
  if(worldSocket?.readyState===WebSocket.OPEN){
    worldSocket.send(JSON.stringify({event:'move',...pos}));
  }
}

$('viewer').addEventListener('change',()=>{
  viewerId=$('viewer').value;
  const nextUrl=new URL(location.href);
  nextUrl.searchParams.set('as',viewerId);
  history.replaceState(null,'',nextUrl);
  resetDraft();
  inspectedItem=null;$('evidence').hidden=true;
  if(worldSocket?.readyState===WebSocket.OPEN){
    worldSocket.send(JSON.stringify({event:'viewer',viewerId}));
  } else {
    connectWorld();
  }
});

function controls(){
  $('mapmode').textContent={explore:'Explore',remember:'Remember',refine:'Refine'}[state.mode];
  $('record').disabled=connecting||finishing;
  $('record').lastChild.textContent=connecting?' Opening microphone…':finishing?' Finishing transcript…':recording?' Stop recording':' Record a memory';
  $('interpret').disabled=pending||connecting||Boolean(recording)||finishing;
  $('transcript').readOnly=Boolean(recording)||finishing;
  $('example').disabled=connecting||Boolean(recording)||finishing;
  $('confirm').disabled=!state.draft.length||pending||Boolean(recording)||finishing||$('transcript').value.trim()!==appliedTranscript;
  $('undo').disabled=!undo.length||Boolean(recording)||finishing;
  $('draft-controls').hidden=!state.draft.length;
  const selected=state.draft.find(item=>item.id===state.selected);
  $('properties').hidden=!selected;
  if(selected){
    $('color').value=selected.color;
    const notes=[];
    if(selected.age)notes.push(`Age: ${selected.age}`);
    if(selected.manualColor)notes.push('edited colour');
    if(selected.fixed)notes.push('moved by hand');
    else if(selected.approximate)notes.push('approximate spot');
    $('prop-note').textContent=notes.length?`${notes.join(' · ')} · Drag on the map to move.`:'Drag the selected object on the map to move it.';
  }
  $('objects').replaceChildren(...state.draft.map(item=>{
    const button=document.createElement('button');
    button.type='button';button.className='outline object';
    button.textContent=item.label+(item.offMap?' · journal only':item.uncertain?'?':'');
    button.title=item.quote||item.label;
    button.setAttribute('aria-pressed',String(item.id===state.selected));
    button.addEventListener('click',()=>{state.selected=item.id;controls();$('color').focus();});
    return button;
  }));
}

function paintJournal(){
  const visibleHere=state.saved.filter(item=>(item.scene||'courtyard')===state.scene);
  $('count').textContent=visibleHere.length;
  const entries=visibleHere.map(item=>{
    const button=document.createElement('button');
    button.type='button';button.className='outline discovery';
    const vis=item.audience==='private'?' · Private':Array.isArray(item.audience)?' · Shared subset':'';
    button.textContent=(item.revealed?'◈ ':'◇ ')+item.label+(item.revealed?'':' · Follow the clue')+vis;
    button.addEventListener('click',()=>{
      if(item.revealed) inspect(item);
      else {$('map').focus();toast('Walk to the gold marker to reveal this memory.');}
    });
    return button;
  });
  if(!entries.length){
    const empty=document.createElement('p');empty.textContent='No visible memories in this space yet.';entries.push(empty);
  }
  $('discoveries').replaceChildren(...entries);
}

function renderEvidence(item){
  inspectedItem=item;
  $('evidence').hidden=false;
  $('ev-translation').hidden=true;
  $('evidence-title').textContent=item.label;
  $('evidence-origin').textContent=[item.ownerName,item.origin,item.language?`Saaras ${item.language}`:''].filter(Boolean).join(' · ');
  const quote=item.quote||'';
  $('evidence-quote').textContent=quote?`“${quote}”`:'';
  $('evidence-quote').hidden=!quote;
  const tags=[];
  const addTag=(text,kind='speech')=>{
    const s=document.createElement('span');s.className='tag';s.dataset.kind=kind;s.textContent=text;tags.push(s);
  };
  if(item.kind==='unknown')addTag('Memory marker · custom object','speech');
  if(item.age)addTag(`Age: ${item.age}`,'speech');
  if(item.manualColor)addTag(`Edited colour: ${item.inferredColor||'natural'} → ${item.color||'natural'}`,'edit');
  else if(item.color)addTag(`Colour: ${item.color}`,'speech');
  if(item.fixed)addTag('Moved by storyteller','edit');
  else if(item.approximate)addTag('Approximate spot','speech');
  if(item.corrected)addTag('Transcript edited','edit');
  if(item.audience==='private')addTag('Private','edit');
  else if(Array.isArray(item.audience))addTag(`Only: ${item.audience.join(', ')}`,'edit');
  if(item.audioUrl)addTag('Original audio attached','speech');
  $('evidence-tags').replaceChildren(...tags);
  if(item.corrected && item.recordedTranscript){
    $('evidence-transcript').textContent=`Original speech: “${item.recordedTranscript}”`;
    $('evidence-transcript').hidden=false;
  } else $('evidence-transcript').hidden=true;
  // Owner-only audience & withdraw controls
  $('ev-owner-controls').hidden=!item.canWithdraw;
  if(item.canWithdraw){
    $('ev-audience').value=item.audience==='private'?'private':'family';
  }
}

$('ev-translate').addEventListener('click',async()=>{
  if(!inspectedItem)return;
  const text=inspectedItem.quote||inspectedItem.transcript;
  if(!keyReady){$('api-dialog').showModal();return;}
  $('ev-translation').hidden=false;$('ev-translation').textContent='Translating with Mayura…';
  try{
    const r=await fetch('/api/translate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,target:'en-IN'})});
    const d=await r.json();
    if(!r.ok)throw new Error(d.error);
    $('ev-translation').textContent=`Mayura: ${d.translatedText}`;
  }catch(err){$('ev-translation').textContent=err.message;}
});

$('ev-speak').addEventListener('click',async()=>{
  if(!inspectedItem)return;
  const text=inspectedItem.quote||inspectedItem.transcript;
  if(!keyReady){$('api-dialog').showModal();return;}
  try{
    const r=await fetch('/api/speak',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,language:inspectedItem.language||'en-IN'})});
    const d=await r.json();
    if(!r.ok)throw new Error(d.error);
    if(d.audioBase64){
      $('audio').src=`data:audio/wav;base64,${d.audioBase64}`;$('audio').hidden=false;$('audio').play().catch(()=>{});
    }
  }catch(err){feedback(err.message,true);}
});

$('ev-audience').addEventListener('change',async()=>{
  if(!inspectedItem)return;
  const r=await fetch(`/api/memories/audience?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({memoryId:inspectedItem.memoryId,audience:$('ev-audience').value}),
  });
  if(!r.ok){feedback((await r.json()).error,true);return;}
  toast('Updated audience. Other relatives’ views refreshed.');
});

$('ev-withdraw').addEventListener('click',async()=>{
  if(!inspectedItem)return;
  const r=await fetch(`/api/memories/withdraw?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({memoryId:inspectedItem.memoryId}),
  });
  if(!r.ok){feedback((await r.json()).error,true);return;}
  inspectedItem=null;$('evidence').hidden=true;
  toast('Memory withdrawn. Clouds restored where no other source remains.');
});

function inspect(item){
  if(!item)return;
  renderEvidence(item);
  const note=item.quote||item.transcript;
  feedback(`${item.label} · ${note}${item.approximate?' · Approximate placement.':''}`);
  if(currentAudioUrl){URL.revokeObjectURL(currentAudioUrl);currentAudioUrl='';}
  if(item.audioUrl){
    $('audio').src=item.audioUrl;$('audio').hidden=false;$('audio').play().catch(()=>{});
  } else {
    $('audio').hidden=true;$('audio').removeAttribute('src');$('audio').load();
  }
}

async function reveal(id,timestamp){
  const item=state.saved.find(entry=>entry.id===id);
  if(!item||item.revealed)return;
  item.revealed=true;
  item.revealedAt=timestamp||performance.now();
  toast(`${item.label} revealed · Press E to listen`);
  paintJournal();
  fetch(`/api/memories/reveal?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({memoryId:item.memoryId,objectId:item.id}),
  }).catch(()=>{});
}

function renderStories(){
  const list=snapshot?.stories||[];
  $('stories-list').replaceChildren(...list.map(s=>{
    const box=document.createElement('div');box.className='card-box';
    box.innerHTML=`<h4>${escapeHtml(s.title)}</h4>
      <div class="neutral-q"><strong>Question first:</strong> ${escapeHtml(s.neutralQuestion)}</div>`;
    for(const acc of s.accounts){
      const el=document.createElement('div');el.className='acct';
      el.innerHTML=`<strong>${escapeHtml(acc.ownerName)}${acc.dateLabel?' · '+escapeHtml(acc.dateLabel):''}${acc.place?' · '+escapeHtml(acc.place):''}</strong>
        <p>“${escapeHtml(acc.quote)}”</p>
        ${acc.translation?`<small>${escapeHtml(acc.translation)}</small>`:''}`;
      box.appendChild(el);
    }
    if(s.proposedLink){
      const prop=document.createElement('p');prop.className='evidence-sub';
      prop.innerHTML=`<strong>Possible explanation (${escapeHtml(s.theoryState)}):</strong> ${escapeHtml(s.proposedLink)}`;
      box.appendChild(prop);
    }
    const votes=document.createElement('div');votes.className='vote-row';
    for(const [v,lbl] of [['endorse',`Endorse (${s.voteCounts.endorse})`],['dispute',`Dispute (${s.voteCounts.dispute})`],['open','Leave open']]){
      const b=document.createElement('button');b.type='button';b.className='mini';
      if(s.myVote===v)b.style.borderColor='var(--gold)';
      b.textContent=lbl;
      b.addEventListener('click',async()=>{
        await fetch(`/api/stories/vote?as=${encodeURIComponent(viewerId)}`,{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({storyId:s.id,vote:v}),
        });
      });
      votes.appendChild(b);
    }
    box.appendChild(votes);

    const form=document.createElement('form');form.className='card-form';
    form.innerHTML=`<label>Add your perspective (preserves all earlier accounts)</label>
      <input name="quote" maxlength="500" placeholder="What do you remember?">
      <div class="owner-row mt-6">
        <input name="date" placeholder="Year" style="max-width:72px">
        <input name="place" placeholder="Place">
        <button type="submit" class="mini">Add</button>
      </div>`;
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      const q=form.quote.value.trim();if(!q)return;
      await fetch(`/api/stories/account?as=${encodeURIComponent(viewerId)}`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({storyId:s.id,quote:q,dateLabel:form.date.value.trim(),place:form.place.value.trim()}),
      });
      form.reset();
    });
    box.appendChild(form);
    return box;
  }));
}

function renderCapsules(){
  const list=snapshot?.capsules||[];
  if(!list.length){
    $('capsules-list').innerHTML=`<p class="intro">No visible capsules for ${escapeHtml(snapshot?.viewer.name||'you')}.</p>`;
    return;
  }
  $('capsules-list').replaceChildren(...list.map(c=>{
    const box=document.createElement('div');box.className='card-box';
    const trigger=c.triggerType==='milestone'?`${c.milestone} · Guardian: ${c.guardianName||'none'}`:`Date release`;
    const fallback=c.releaseAt?` · Fallback: ${new Date(c.releaseAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})}`:'';
    box.innerHTML=`<h4>${escapeHtml(c.title)}</h4>
      <p class="evidence-sub">From ${escapeHtml(c.ownerName)} to ${escapeHtml(c.recipientNames.join(', '))} · ${escapeHtml(c.status.toUpperCase())}</p>
      <p class="evidence-sub">${escapeHtml(c.visibility==='hidden'?'Hidden surprise':'Sealed envelope')} · ${escapeHtml(trigger)}${escapeHtml(fallback)}</p>`;
    if(c.canOpen && c.contentText){
      const sec=document.createElement('div');sec.className='cap-secret';sec.textContent=c.contentText;
      box.appendChild(sec);
    } else {
      const sealed=document.createElement('div');sealed.className='cap-sealed';
      sealed.textContent=c.canConfirmEvent?'As Memory Guardian, you can confirm the event below. This role grants no access to the contents.':'Contents remain sealed until release.';
      box.appendChild(sealed);
    }
    const row=document.createElement('div');row.className='vote-row';
    if(c.canConfirmEvent){
      const b=document.createElement('button');b.type='button';b.className='primary';b.style.fontSize='11px';b.style.padding='4px 8px';
      b.textContent=`Confirm ${c.milestone}`;
      b.addEventListener('click',async()=>{
        const r=await fetch(`/api/capsules/confirm?as=${encodeURIComponent(viewerId)}`,{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({capsuleId:c.id,token:c.guardianToken}),
        });
        toast(r.ok?'Event confirmed — capsule released once.':(await r.json()).error);
      });
      row.appendChild(b);
    }
    if(c.canManage && c.status==='sealed'){
      const cancelBtn=document.createElement('button');cancelBtn.type='button';cancelBtn.className='mini danger';
      cancelBtn.textContent='Cancel release';
      cancelBtn.addEventListener('click',async()=>{
        await fetch(`/api/capsules/modify?as=${encodeURIComponent(viewerId)}`,{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({capsuleId:c.id,action:'cancel'}),
        });
        toast('Capsule cancelled. Any old confirmation link is now invalid.');
      });
      row.appendChild(cancelBtn);
    }
    if(row.childNodes.length)box.appendChild(row);
    return box;
  }));
}

$('capsule-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const title=$('cap-title').value.trim()||'Family time capsule';
  const contentText=$('cap-content').value.trim();
  if(!contentText){$('cap-status').textContent='Write a message to seal.';return;}
  const delaySec=Number($('cap-delay').value||0);
  const releaseAt=delaySec>0?new Date(Date.now()+delaySec*1000).toISOString():null;
  const r=await fetch(`/api/capsules?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
      title,recipientIds:[$('cap-recipient').value],visibility:$('cap-visibility').value,
      triggerType:$('cap-trigger').value,milestone:'Graduation',guardianId:$('cap-guardian').value,
      releaseAt,contentText,
    }),
  });
  if(r.ok){
    $('cap-status').textContent=releaseAt?`Sealed! Fallback opens in ${delaySec}s.`:'Sealed.';
    $('cap-title').value='';$('cap-content').value='';$('cap-delay').value='';
  } else $('cap-status').textContent=(await r.json()).error;
});

function renderInvites(){
  const list=snapshot?.invitations||[];
  $('invites-list').replaceChildren(...list.map(i=>{
    const box=document.createElement('div');box.className='card-box mt-6';
    const fullUrl=`${location.origin}/invite/${i.token}`;
    box.innerHTML=`<h4>${escapeHtml(i.question)}</h4>
      <small>Asked by ${escapeHtml(i.ownerName)}</small>
      <a class="invite-link" href="${fullUrl}" target="_blank" rel="noreferrer">${escapeHtml(fullUrl)}</a>`;
    for(const rep of i.replies){
      const el=document.createElement('div');el.className='acct';
      el.innerHTML=`<strong>${escapeHtml(rep.speakerName)}</strong><p>${escapeHtml(rep.text)}</p>`;
      if(rep.audioUrl){
        const a=document.createElement('audio');a.controls=true;a.src=rep.audioUrl;el.appendChild(a);
      }
      box.appendChild(el);
    }
    return box;
  }));
}

$('invite-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const q=$('inv-question').value.trim();if(!q)return;
  const r=await fetch(`/api/invitations?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({question:q,context:'Reply without installing an app. You choose who hears your reply.'}),
  });
  if(r.ok){
    const d=await r.json();
    $('inv-question').value='';
    $('inv-status').textContent=`Created link: ${location.origin}${d.link}`;
  }
});

function escapeHtml(s){
  return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

const world=createWorld(
  $('map'),
  ()=>state,
  reveal,
  item=>{
    const nextId=item?.id||'';
    if(nextId===lastNearbyId)return;
    lastNearbyId=nextId;
    const hint=$('listen-hint');
    if(item && $('notice').hidden){hint.textContent=`Press E · Listen to ${item.label}`;hint.hidden=false;}
    else hint.hidden=true;
  },
  sendMove,
  portal=>{
    const key=portal?`${portal.to}:${portal.label}`:'';
    if(key===lastPortalKey)return;
    lastPortalKey=key;
    const btn=$('portal-btn');
    if(portal){
      btn.textContent=`→ ${portal.label}`;
      btn.onclick=()=>setScene(portal.to);
      btn.hidden=false;
    } else btn.hidden=true;
  }
);

window.addEventListener('keydown',event=>{
  if(event.key.toLowerCase()!=='e'||event.repeat||event.target.closest('input,textarea,button,dialog,select'))return;
  const closest=state.saved.filter(x=>(x.scene||'courtyard')===state.scene&&x.revealed&&!x.offMap)
    .map(item=>({item,distance:Math.hypot(item.x-world.x,item.y-world.y)}))
    .sort((a,b)=>a.distance-b.distance)[0];
  if(closest?.distance<43)inspect(closest.item);
});

for(const [value,label] of [['','Natural'],...Object.keys(colors).map(value=>[value,value[0].toUpperCase()+value.slice(1)])]){
  $('color').add(new Option(label,value));
}

function cancelRequest(){version++;requestController?.abort();pending=false;}
function resetDraft(){
  cancelRequest();
  state.draft=[];state.selected=null;state.mode='explore';
  setSuggestion(null);showQuestion('');setDraftAudio(null);
  undo.length=0;sourceAudio=null;recordedTranscript='';appliedTranscript='';draftOrigin='';language='';lastTimingMs=null;
}

function preview(items,origin,transcript,question=''){
  const old=state.draft;
  const normalized=normalizeObjects(items);
  state.draft=arrange(normalized,old,state.saved.filter(i=>(i.scene||'courtyard')===state.scene));
  for(const item of state.draft){
    const previous=matchPrevious(item,normalized,old);
    if(previous?.manualColor && previous.inferredColor===item.color){
      item.inferredColor=item.color;item.color=previous.color;item.manualColor=true;
    }
  }
  if(!state.draft.some(item=>item.id===state.selected))state.selected=state.draft[0]?.id??null;
  draftOrigin=origin;appliedTranscript=transcript.trim();
  showQuestion(question);setSuggestion(null);
  state.mode=recording||connecting||finishing?'remember':'refine';
  if(!state.draft.length)state.mode=recording||finishing?'remember':'explore';
  controls();
}

async function interpret(transcript,{quiet=false}={}){
  transcript=transcript.trim();
  if(!transcript){feedback('Say or type a memory first.');return;}
  if(!keyReady){$('api-dialog').showModal();return;}
  requestController?.abort();requestController=new AbortController();
  const revision=++version;pending=true;
  if(!quiet)feedback('Finding the objects in your memory…');
  controls();
  try{
    const started=performance.now();
    const response=await fetch('/api/interpret',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({transcript}),signal:requestController.signal,
    });
    const result=await response.json();
    if(revision!==version)return;
    if(!response.ok)throw new Error(result.error);
    lastTimingMs=Math.round(result.elapsedMs??(performance.now()-started));
    preview(result.objects,'Sarvam 105B',transcript,result.question||'');
    const timing=lastTimingMs?` · ${(lastTimingMs/1000).toFixed(1)}s`:'';
    feedback(result.objects.length
      ? `${result.objects.length} ${result.objects.length===1?'object':'objects'} • ${language?'Saaras '+language+' · ':''}Sarvam 105B${timing}`
      : 'No placeable objects found. Try adding a detail about what was there.');
  }catch(error){
    if(revision===version&&error.name!=='AbortError')feedback(error.message,true);
  }finally{
    if(revision===version){pending=false;controls();}
  }
}

$('editor').addEventListener('submit',event=>event.preventDefault());
$('transcript').addEventListener('input',()=>{
  cancelRequest();setSuggestion(null);feedback('Preview the edited text before confirming.');controls();
});
$('interpret').addEventListener('click',()=>interpret($('transcript').value));
$('example').addEventListener('click',()=>{
  resetDraft();$('transcript').value=exampleText;
  preview(exampleObjects,'Sample',exampleText);
  feedback('Built-in sample • Try moving, recolouring, or choosing audience.');
  $('map').focus();
});
$('record').addEventListener('click',async()=>{
  if(recording){finishing=true;recording.stop();controls();return;}
  if(!keyReady){$('api-dialog').showModal();return;}
  resetDraft();$('transcript').value='';connecting=true;state.mode='remember';
  feedback('Waiting for your microphone and Saaras…');controls();
  try{
    recording=await listen({
      partial(text){$('transcript').value=text;},
      pause(text,heard){$('transcript').value=text;language=heard||language;if(text&&!finishing)interpret(text,{quiet:true});},
      finish(text,audio,error){
        recording=null;finishing=false;
        sourceAudio=audio.size>44?audio:null;setDraftAudio(sourceAudio);
        recordedTranscript=text.trim();$('transcript').value=recordedTranscript;
        if(error)feedback(error,true);
        if(recordedTranscript&&appliedTranscript!==recordedTranscript)interpret(recordedTranscript);
        else if(recordedTranscript&&state.draft.length){state.mode='refine';if(!error)feedback('Review your memory, then confirm.');}
        else {state.mode='explore';if(!error)feedback('No speech detected. Try recording again.');}
        controls();
      },
    });
    feedback('Saaras is listening. Pause briefly to see a preview.');
  }catch(error){state.mode='explore';feedback(error.message,true);}
  finally{connecting=false;controls();}
});

function rememberEdit(){undo.push(structuredClone(state.draft));}
$('undo').addEventListener('click',()=>{
  if(!undo.length)return;
  state.draft=undo.pop();
  if(!state.draft.some(item=>item.id===state.selected))state.selected=state.draft[0]?.id??null;
  setSuggestion(null);controls();
});
$('color').addEventListener('change',event=>{
  const item=state.draft.find(entry=>entry.id===state.selected);if(!item)return;
  rememberEdit();
  if(!item.manualColor)item.inferredColor=item.color;
  item.color=event.target.value;item.manualColor=true;controls();
});
$('apply-suggestion').addEventListener('click',()=>{
  const sug=state.suggestion;if(!sug)return;
  const item=state.draft.find(entry=>entry.id===sug.id);
  if(!item){setSuggestion(null);return;}
  rememberEdit();item.x=sug.x;item.y=sug.y;item.fixed=true;item.approximate=false;
  state.selected=item.id;setSuggestion(null);feedback(`Moved ${item.label} to the clear spot.`);controls();
});
$('dismiss-suggestion').addEventListener('click',()=>setSuggestion(null));
$('discard').addEventListener('click',()=>{
  if(recording){feedback('Stop recording before discarding.');return;}
  resetDraft();$('transcript').value='';feedback('Draft discarded.');controls();$('map').focus();
});

$('confirm').addEventListener('click',async()=>{
  if($('confirm').disabled)return;
  const transcript=$('transcript').value.trim();
  const origin=draftOrigin;
  const payload={
    scene:state.scene,
    audience:$('draft-audience').value,
    origin,language,transcript,recordedTranscript,
    corrected:Boolean(sourceAudio&&transcript!==recordedTranscript),
    objects:state.draft,
  };
  if(sourceAudio){
    payload.audioBase64=await blobToBase64(sourceAudio);
    payload.audioMime='audio/wav';
  }
  const r=await fetch(`/api/memories?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),
  });
  if(!r.ok){feedback((await r.json()).error,true);return;}
  resetDraft();$('transcript').value='';
  feedback(`${origin} saved to the shared world. Walk to the gold marker.`);
  controls();$('map').focus();
});

const canvas=$('map');
function point(event){
  const rect=canvas.getBoundingClientRect();
  return [(event.clientX-rect.left)*WIDTH/rect.width,(event.clientY-rect.top)*HEIGHT/rect.height];
}
canvas.addEventListener('pointerdown',event=>{
  if(state.mode!=='refine')return;
  const [x,y]=point(event);
  const item=[...state.draft].reverse().find(entry=>!entry.offMap&&Math.abs(entry.x-x)<19&&y>entry.y-catalog[entry.kind].height&&y<entry.y+9);
  if(!item)return;
  state.selected=item.id;setSuggestion(null);
  drag={id:item.id,x:item.x,y:item.y,dx:item.x-x,dy:item.y-y,lastAttempt:null,before:structuredClone(state.draft)};
  canvas.setPointerCapture(event.pointerId);controls();
});
canvas.addEventListener('pointermove',event=>{
  if(!drag)return;
  const item=state.draft.find(entry=>entry.id===drag.id);if(!item)return;
  const [x,y]=point(event);
  const nextX=Math.round(x+drag.dx),nextY=Math.round(y+drag.dy);
  drag.lastAttempt=[nextX,nextY];
  const others=[...state.saved.filter(i=>(i.scene||'courtyard')===state.scene),...state.draft].filter(entry=>entry!==item&&!entry.offMap).map(entry=>[entry.x,entry.y,catalog[entry.kind].radius]);
  if(canPlace(nextX,nextY,catalog[item.kind].radius,others)){
    item.x=nextX;item.y=nextY;item.fixed=true;item.approximate=false;
    if(state.suggestion)setSuggestion(null);
  }
});
canvas.addEventListener('pointerup',()=>{
  if(!drag)return;
  const item=state.draft.find(entry=>entry.id===drag.id);
  const attempt=drag.lastAttempt;
  if(item&&(item.x!==drag.x||item.y!==drag.y))undo.push(drag.before);
  if(item && attempt && Math.hypot(attempt[0]-item.x,attempt[1]-item.y)>16){
    const radius=catalog[item.kind].radius;
    const others=[...state.saved.filter(i=>(i.scene||'courtyard')===state.scene),...state.draft].filter(entry=>entry!==item&&!entry.offMap).map(entry=>[entry.x,entry.y,catalog[entry.kind].radius]);
    const reason=blockReason(attempt[0],attempt[1],radius,others);
    if(['doorway','gate','well','object'].includes(reason)){
      const spot=findNearbyClearSpot(attempt[0],attempt[1],radius,others);
      if(spot && (spot[0]!==item.x||spot[1]!==item.y))setSuggestion({id:item.id,label:item.label,reason,x:spot[0],y:spot[1],radius});
    }
  }
  drag=null;controls();
});
canvas.addEventListener('pointercancel',()=>{if(drag)state.draft=drag.before;drag=null;controls();});

function connection(configured){
  keyReady=configured;
  $('connection').textContent=configured?'Sarvam key set':'Sarvam not connected';
  $('connection').dataset.ready=String(configured);
}
async function updateKey(key){
  try{
    const r=await fetch('/api/key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key})});
    if(!r.ok)throw new Error('The local server could not set the key.');
    connection((await r.json()).configured);
    $('api-key').value='';$('api-dialog').close();
    feedback(keyReady?'Key set. Record a memory to test the live connection.':'Sarvam key cleared.');
  }catch(error){$('key-status').textContent=error.message;}
}
$('settings').addEventListener('click',()=>$('api-dialog').showModal());
$('close-settings').addEventListener('click',()=>$('api-dialog').close());
$('api-dialog').addEventListener('close',()=>{$('api-key').value='';$('key-status').textContent='';});
$('key-form').addEventListener('submit',event=>{
  event.preventDefault();const key=$('api-key').value.trim();
  if(!key){$('key-status').textContent='Paste your Sarvam API key first.';return;}
  updateKey(key);
});
$('remove-key').addEventListener('click',()=>updateKey(''));
fetch('/api/status').then(r=>r.json()).then(d=>{connection(d.configured);if(keyReady)feedback('Record a memory to start.');}).catch(()=>connection(false));
connectWorld();
controls();
