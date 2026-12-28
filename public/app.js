import {arrange,blockReason,canPlace,catalog,colors,exampleObjects,exampleText,findNearbyClearSpot,matchPrevious,normalizeObjects} from './model.js';
import {createWorld,WIDTH,HEIGHT} from './world.js';
import {listen} from './mic.js';
import {languages, languageCode} from './languages.js';
import {spriteToDataUrl} from './pixel-art.js';

const $=id=>document.getElementById(id);
const urlParams=new URLSearchParams(location.search);
let viewerId=urlParams.get('as')||'ananya';
const state={
  mode:'explore',scene:'courtyard',era:'twilight',viewerColor:'#607e72',
  draft:[],saved:[],peers:[],destinations:[],selected:null,inspectedId:null,suggestion:null,
  reducedMotion:false,soundOff:false,shutterColor:'',
};
let snapshot=null,worldSocket=null,inspectedItem=null;
let evidenceTranslation=null, translationRevision=0;
for (const [code, name] of languages) $('ev-language').add(new Option(name, code));
const undo=[];
let keyReady=false,recording=null,connecting=false,finishing=false,pending=false;
let version=0,requestController,sourceAudio=null,draftOrigin='';
let drag=null,noticeTimer,currentAudioUrl='',draftAudioUrl='';
let appliedTranscript='',recordedTranscript='',recordedSegments=[];
let language='',pendingQuestion='',lastTimingMs=null,lastNearbyId='',lastPortalKey='';
// WebRTC proximity voice state (starts muted / listen-only)
let localVoiceStream=null,voiceCtx=null;
let rewindRecorder=null,rewindStream=null,rewindChunks=[];
const peerConns=new Map(); // peerId -> { pc, gain, audio }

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

// Guided 5-step stranger-ready journey state
const journey={sample:false,explore:false,question:false,invite:false,reply:false};
const journeyHints={
  sample:'New here? Click <strong>1 · Place a memory</strong> to watch Dadi’s neem tree appear in the courtyard.',
  explore:'Walk with <strong>WASD / Arrows</strong> to a glowing gold clue (or pick a memory on the right) and press <strong>E</strong>.',
  question:'Click <strong>3 · Follow a clue</strong> to see how Virasat turns a hearsay story into a gentle question.',
  invite:'Open the private link in <strong>4 · Ask a relative</strong> in a second tab and send a reply.',
  reply:'Waiting for your relative’s words — reply in the invite tab to watch it arrive here.',
  complete:'<strong>You’ve walked the whole path!</strong> Switch <strong>Viewing as</strong> to Mausi to see private memories stay hidden, or visit <a href="/family">Family space ↗</a>.',
};
function updateJourney(){
  if(!document.getElementById('journey-steps'))return;
  const hasReply=(snapshot?.invitations||[]).some(i=>(i.replies||[]).length>0);
  if(hasReply)journey.reply=true;
  const order=['sample','explore','question','invite','reply'];
  const next=order.find(k=>!journey[k])||null;
  document.querySelectorAll('.j-step').forEach(btn=>{
    const key=btn.dataset.jstep;
    btn.dataset.state=journey[key]?'done':(key===next?'next':'');
    const badge=btn.querySelector('span');
    if(badge)badge.textContent=journey[key]?'✓':String(order.indexOf(key)+1);
  });
  $('journey-next').innerHTML=next?journeyHints[next]:journeyHints.complete;
}
document.querySelectorAll('.j-step').forEach(btn=>{
  btn.addEventListener('click',()=>{
    const k=btn.dataset.jstep;
    if(k==='sample'){
      selectTab('journal');setJournalView('record');
      $('example')?.click();
    } else if(k==='explore'){
      setDrawerOpen(false);
      $('map')?.focus();
      toast('Use WASD, Arrow keys, or tap to reach a gold marker, then press E.');
    } else if(k==='question'){
      selectTab('guide');
      $('guide-example')?.click();
      journey.question=true;updateJourney();
    } else if(k==='invite'){
      selectTab('invite');
      journey.invite=true;updateJourney();
    } else if(k==='reply'){
      selectTab('invite');
    }
  });
});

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
  $('dictate-row').hidden=!draftAudioUrl;
  $('dictate-status').textContent='';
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
// Docked Studio drawer & Journal sub-view state
let drawerOpen=false, journalView='record', activeTab='journal';
function setDrawerOpen(open){
  drawerOpen=Boolean(open);
  const layout=$('app-layout'), drawer=$('workspace-drawer'), btn=$('drawer-toggle');
  if(layout) layout.dataset.drawerOpen=String(drawerOpen);
  if(drawer) drawer.hidden=!drawerOpen;
  if(btn){
    btn.setAttribute('aria-expanded',String(drawerOpen));
    btn.textContent=drawerOpen?'Close Studio':'Open Studio';
  }
  if(!drawerOpen) $('map')?.focus();
}
function setJournalView(view){
  journalView=['record','memories','evidence'].includes(view)?view:'record';
  const panel=$('panel-journal');
  if(panel) panel.dataset.jview=journalView;
  document.querySelectorAll('.subnav-btn').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.jviewBtn===journalView)));
  document.querySelectorAll('.jview-pane').forEach(p=>p.hidden=p.dataset.jviewPane!==journalView);
  if($('evidence-empty')) $('evidence-empty').hidden=Boolean(inspectedItem);
}
function selectTab(target,{openDrawer=true}={}){
  if(openDrawer) setDrawerOpen(true);
  activeTab=target;
  document.querySelectorAll('.tab').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===target)));
  document.querySelectorAll('.tab-panel').forEach(p=>p.hidden=p.id!==`panel-${target}`);
}
$('drawer-toggle')?.addEventListener('click',()=>setDrawerOpen(!drawerOpen));
$('drawer-close')?.addEventListener('click',()=>setDrawerOpen(false));
$('quick-tools')?.addEventListener('click',()=>setDrawerOpen(!drawerOpen));
$('quick-record')?.addEventListener('click',()=>{selectTab('journal');setJournalView('record');$('record')?.click();});
$('quick-sample')?.addEventListener('click',()=>{selectTab('journal');setJournalView('record');$('example')?.click();});
$('quick-inspect')?.addEventListener('click',()=>triggerInspectNearest());
$('journey-minimize')?.addEventListener('click',()=>{
  const body=$('journey-body'), btn=$('journey-minimize');
  const nextHidden=!body.hidden;
  body.hidden=nextHidden;
  btn.setAttribute('aria-expanded',String(!nextHidden));
  btn.textContent=nextHidden?'Show guide':'Hide';
});
document.querySelectorAll('.subnav-btn').forEach(btn=>{
  btn.addEventListener('click',()=>setJournalView(btn.dataset.jviewBtn));
});
// Touch D-pad controls
document.querySelectorAll('#mobile-dpad [data-dx]').forEach(btn=>{
  const dx=Number(btn.dataset.dx), dy=Number(btn.dataset.dy);
  const start=e=>{e.preventDefault();world.setDirection(dx,dy);};
  const stop=()=>world.setDirection(0,0);
  btn.addEventListener('pointerdown',start);
  btn.addEventListener('pointerup',stop);
  btn.addEventListener('pointerleave',stop);
  btn.addEventListener('pointercancel',stop);
});
$('dpad-inspect')?.addEventListener('click',()=>triggerInspectNearest());
// Tap-to-walk on courtyard canvas in Explore mode (never interferes with refine dragging)
$('map')?.addEventListener('pointerup',e=>{
  if(state.mode!=='explore'||drag)return;
  const rect=$('map').getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const tx=(e.clientX-rect.left)*(WIDTH/rect.width);
  const ty=(e.clientY-rect.top)*(HEIGHT/rect.height);
  world.stepTo(tx,ty);
});

document.querySelectorAll('.tab').forEach(btn=>{
  btn.addEventListener('click',()=>selectTab(btn.dataset.tab,{openDrawer:true}));
});

// Era lighting toggle (preserves selected tab/story when switching eras or travelling)
document.querySelectorAll('.era-btn').forEach(btn=>{
  btn.addEventListener('click',()=>{
    state.era=btn.dataset.era;
    document.querySelectorAll('.era-btn').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
    if(state.era==='1940s')toast('Viewing in 1940s heirloom tone (imagined layout).');
  });
});

// Permission-scoped global search (keyword or EmbeddingGemma 2 semantic mode)
let searchTimer=null, semanticSearch=false;
$('search-semantic')?.addEventListener('click',()=>{
  semanticSearch=!semanticSearch;
  $('search-semantic').setAttribute('aria-pressed',String(semanticSearch));
  $('global-search').placeholder=semanticSearch?'Search (10 langs)…':'Search memories…';
  if($('global-search').value.trim())runSearch();
});
async function runSearch(){
  const q=$('global-search').value.trim();
  const pop=$('search-results');
  if(!q){pop.hidden=true;return;}
  const modeParam=semanticSearch?'&mode=semantic':'';
  const r=await fetch(`/api/search?as=${encodeURIComponent(viewerId)}&q=${encodeURIComponent(q)}${modeParam}`);
  if(!r.ok){pop.hidden=true;return;}
  const {results,mode,elapsedMs}=await r.json();
  if(!results.length){
    pop.innerHTML='<small style="padding:8px 10px;display:block">No accessible matches found.</small>';
    pop.hidden=false;return;
  }
  const badge=mode==='semantic'?` · EmbeddingGemma 2 (${elapsedMs||0}ms)`:'';
  pop.replaceChildren(...results.map(hit=>{
    const b=document.createElement('button');b.type='button';b.className='search-hit';
    const scoreTxt=typeof hit.score==='number'?` · ${Math.round(hit.score*100)}%`:'';
    b.innerHTML=`<strong>${escapeHtml(hit.title)}</strong><small>${escapeHtml(hit.type.toUpperCase())}${scoreTxt} · ${escapeHtml(hit.subtitle)}${escapeHtml(badge)}</small>`;
    b.addEventListener('click',()=>{
      if(hit.scene&&state.destinations.some(d=>d.id===hit.scene))setScene(hit.scene);
      if(hit.tab){selectTab(hit.tab);if(hit.tab==='journal')setJournalView(hit.type==='photo'?'memories':'evidence');}
      pop.hidden=true;$('global-search').value='';
    });
    return b;
  }));
  pop.hidden=false;
}
$('global-search').addEventListener('input',()=>{
  clearTimeout(searchTimer);searchTimer=setTimeout(runSearch,160);
});
$('global-search').addEventListener('keydown',e=>{if(e.key==='Escape'){$('search-results').hidden=true;}});
document.addEventListener('click',e=>{
  if(!e.target.closest('.search-wrap'))$('search-results').hidden=true;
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
    $('viewer').replaceChildren(...data.members.map(m=>new Option(`${m.name} · ${m.relation}`,m.id)));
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
  // Apply accessible veranda shutter colour if present (e.g. Dadi's blue shutters vs green version)
  const shutterObj=state.saved.find(o=>/shutter/i.test(o.label||''));
  if(shutterObj){
    const activeVer=shutterObj.versions?.find(v=>v.id===selectedShutterVersionId) || shutterObj.versions?.[shutterObj.versions.length-1];
    state.shutterColor=activeVer?.color||shutterObj.color||'';
  } else {
    state.shutterColor='';
  }
  if(inspectedItem){
    const stillThere=state.saved.find(o=>o.id===inspectedItem.id);
    if(!stillThere){inspectedItem=null;state.inspectedId=null;$('evidence').hidden=true;if($('evidence-empty'))$('evidence-empty').hidden=false;}
    else inspectedItem=stillThere;
  }
  renderDestinations();
  paintJournal();
  renderPhotos();
  renderGuide();
  renderGather();
  renderStories();
  renderCapsules();
  renderInvites();
  updateJourney();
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
      updateProximityAudio();
    }
    if(msg.event==='rtc.offer'||msg.event==='rtc.answer'||msg.event==='rtc.ice'){
      handleRtcSignal(msg).catch(()=>{});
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
  if($('app-layout')) $('app-layout').dataset.mode=state.mode;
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
    if(selected.customSprite)notes.push('custom pixel art accepted');
    $('prop-note').textContent=notes.length?`${notes.join(' · ')} · Drag on the map to move.`:'Drag the selected object on the map to move it.';
    $('art-box').hidden=selected.kind!=='unknown';
    if(selected.kind!=='unknown')$('art-preview').hidden=true;
  } else {
    $('art-box').hidden=true;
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

function formatSec(sec){
  const s=Math.max(0,Math.floor(sec||0));
  return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
}

function renderPhotos(){
  const photos=snapshot?.photos||[];
  $('photos-section').hidden=!photos.length;
  $('photos-grid').replaceChildren(...photos.map(p=>{
    const card=document.createElement('div');card.className='photo-card';
    const img=document.createElement('img');img.src=p.photoUrl;img.alt=p.caption||'Family photo';
    const cap=document.createElement('small');cap.textContent=p.caption||p.ownerName;
    card.append(img,cap);
    if(p.linkedLabel){
      const link=document.createElement('div');link.className='photo-link';
      link.textContent=`◈ ${p.linkedLabel}`;
      card.appendChild(link);
    }
    return card;
  }));
}

function renderEvidence(item){
  translationRevision++;
  evidenceTranslation=null;
  inspectedItem=item;
  state.inspectedId=item.id;
  if($('evidence-empty')) $('evidence-empty').hidden=true;
  $('evidence').hidden=false;
  $('ev-translation').hidden=true;
  $('evidence-title').textContent=item.label;
  $('evidence-origin').textContent=[item.ownerName,item.origin,item.language?`Saaras ${item.language}`:''].filter(Boolean).join(' · ');
  $('evidence-photo').hidden=!item.photoUrl;
  if(item.photoUrl)$('evidence-photo').src=item.photoUrl;
  const quote=item.quote||'';
  $('evidence-quote').textContent=quote?`“${quote}”`:'';
  $('evidence-quote').hidden=!quote;
  // Clickable timestamped lines for jumping directly to words in the audio clip
  const segs=(item.segments&&item.segments.length)?item.segments:[];
  const fallbackLines=!segs.length&&item.audioUrl&&item.transcript?item.transcript.split(/(?<=[.!?।])\s+/).filter(Boolean):[];
  const linesWrap=$('evidence-lines');
  if(segs.length){
    linesWrap.hidden=false;
    linesWrap.replaceChildren(...segs.map(seg=>{
      const b=document.createElement('button');b.type='button';b.className='line-btn';
      b.innerHTML=`<span class="line-ts">${formatSec(seg.startSec)}</span><span>${escapeHtml(seg.text)}</span>`;
      b.addEventListener('click',()=>{
        const a=$('audio');
        if(!a.src)return;
        a.currentTime=Math.max(0,seg.startSec||0);
        a.play().catch(()=>{});
      });
      return b;
    }));
  } else if(fallbackLines.length>1){
    linesWrap.hidden=false;
    linesWrap.replaceChildren(...fallbackLines.map((ln,idx)=>{
      const line=document.createElement('p');line.className='line-btn';
      line.innerHTML=`<span class="line-ts">#${idx+1}</span><span>${escapeHtml(ln)}</span>`;
      return line;
    }));
  } else linesWrap.hidden=true;
  const tags=[];
  const addTag=(text,kind='speech')=>{
    const s=document.createElement('span');s.className='tag';s.dataset.kind=kind;s.textContent=text;tags.push(s);
  };
  if(item.kind==='unknown')addTag('Custom keepsake','speech');
  if(item.age)addTag(item.age==='old'?'Older piece':'Newer piece','speech');
  if(item.manualColor)addTag(`Edited colour: ${item.inferredColor||'natural'} → ${item.color||'natural'}`,'edit');
  else if(item.color)addTag(`Colour: ${item.color}`,'speech');
  if(item.fixed)addTag('Placed by hand','edit');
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
  if($('ev-prism-out')){$('ev-prism-out').hidden=true;$('ev-prism-out').textContent='';}
  // Multi-version colour recollections (preserves every speaker's version side-by-side)
  const vBox=$('ev-versions-box'), vList=$('ev-versions-list');
  if(vBox && vList){
    const isDetail=Boolean(item.versions?.length || /shutter/i.test(item.label||''));
    vBox.hidden=!isDetail;
    if(isDetail){
      const vers=item.versions?.length?item.versions:[{id:'orig',ownerName:item.ownerName,color:item.color||'blue',quote:item.quote||item.transcript}];
      vList.replaceChildren(...vers.map(v=>{
        const b=document.createElement('button');b.type='button';b.className='chip';
        b.title=v.quote||'';
        b.textContent=`${v.ownerName}: ${v.color}`;
        if(/shutter/i.test(item.label||'') && (v.id===selectedShutterVersionId || (!selectedShutterVersionId && v===vers[vers.length-1]))) b.style.borderColor='var(--gold)';
        b.addEventListener('click',()=>{
          if(/shutter/i.test(item.label||'')){
            selectedShutterVersionId=v.id;
            state.shutterColor=v.color;
          }
          renderEvidence(item);
          $('evidence-quote').hidden=false;
          $('evidence-quote').textContent=`“${v.quote}” — ${v.ownerName} (${v.color})`;
        });
        return b;
      }));
    }
  }
  if(item.replyCount>0){
    const badge=document.createElement('span');badge.className='tag';badge.dataset.kind='speech';
    badge.textContent=`✦ ${item.replyCount} new repl${item.replyCount===1?'y':'ies'}`;
    $('evidence-tags').appendChild(badge);
  }
  // Owner-only audience & withdraw controls
  $('ev-owner-controls').hidden=!item.canWithdraw;
  if(item.canWithdraw){
    $('ev-audience').value=item.audience==='private'?'private':'family';
  }
}

$('ev-translate').addEventListener('click',async()=>{
  if(!inspectedItem)return;
  const text=inspectedItem.quote||inspectedItem.transcript;
  const item=inspectedItem;
  const viewer=viewerId;
  const target=$('ev-language').value;
  const revision=++translationRevision;
  evidenceTranslation=null;
  if(!keyReady){$('api-dialog').showModal();return;}
  $('ev-translation').hidden=false;$('ev-translation').textContent='Translating with Mayura…';
  try{
    const r=await fetch('/api/translate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,target})});
    const d=await r.json();
    if(revision!==translationRevision||viewer!==viewerId||!inspectedItem||inspectedItem.memoryId!==item.memoryId||inspectedItem.id!==item.id)return;
    if(!r.ok)throw new Error(d.error);
    if(!d.translatedText)throw new Error('Translation returned no text. Try again.');
    evidenceTranslation={text:d.translatedText,language:target};
    $('ev-translation').textContent=`${languages.find(([code])=>code===target)?.[1]}: ${d.translatedText}`;
  }catch(err){if(revision===translationRevision&&viewer===viewerId&&inspectedItem?.id===item.id)$('ev-translation').textContent=err.message;}
});

$('ev-prism')?.addEventListener('click',async()=>{
  if(!inspectedItem)return;
  const text=inspectedItem.quote||inspectedItem.transcript;
  if(!text)return;
  if(!keyReady){$('api-dialog').showModal();return;}
  const out=$('ev-prism-out');
  out.hidden=false;out.textContent='Checking claim certainty with Sarvam Prism…';
  try{
    const r=await fetch('/api/prism/check',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({text}),
    });
    const d=await r.json();
    if(!r.ok)throw new Error(d.error);
    const kind=String(d.memoryKind?.choice||'').replace('_',' ');
    const conf=typeof d.memoryKind?.confidence==='number'?`${Math.round(d.memoryKind.confidence*100)}%`:'';
    const place=typeof d.hasSpecificPlace==='number'?` · Specific place: ${Math.round(d.hasSpecificPlace*100)}%`:'';
    out.textContent=`Sarvam Prism (${d.elapsedMs}ms): ${kind}${conf?` (${conf})`:''}${place}`;
  }catch(err){out.textContent=err.message;}
});

let selectedShutterVersionId=null;
$('ev-ver-add')?.addEventListener('click',async()=>{
  if(!inspectedItem)return;
  const quote=$('ev-ver-quote').value.trim();
  const color=$('ev-ver-color').value;
  if(!quote){toast('Add a short note describing the colour you remember.');return;}
  const r=await fetch(`/api/memories/version?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({memoryId:inspectedItem.memoryId,color,quote}),
  });
  if(r.ok){
    const d=await r.json();
    $('ev-ver-quote').value='';
    selectedShutterVersionId=d.version?.id||null;
    if(/shutter/i.test(inspectedItem.label||'')) state.shutterColor=color;
    toast(`Saved ${color} version alongside earlier accounts.`);
  } else toast((await r.json()).error);
});

$('ev-replay')?.addEventListener('click',()=>{
  if(!inspectedItem)return;
  inspectedItem.revealedAt=performance.now();
  toast(`Replaying reveal for ${inspectedItem.label}.`);
});

$('ev-close')?.addEventListener('click',()=>{
  $('evidence').hidden=true;
  inspectedItem=null;
  state.inspectedId=null;
  setJournalView('memories');
  $('map').focus();
});

document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  if(!$('search-results').hidden){$('search-results').hidden=true;return;}
  if($('api-dialog')?.open)return;
  if(document.activeElement && ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName))return;
  if(!$('evidence').hidden && drawerOpen){
    $('evidence').hidden=true;
    inspectedItem=null;
    state.inspectedId=null;
    setJournalView('memories');
    $('map').focus();
    return;
  }
  if(drawerOpen){
    setDrawerOpen(false);
  }
});

$('toggle-motion')?.addEventListener('click',()=>{
  state.reducedMotion=!state.reducedMotion;
  $('toggle-motion').setAttribute('aria-pressed',String(state.reducedMotion));
  $('toggle-motion').textContent=state.reducedMotion?'Still mode ON':'Still mode';
});

$('toggle-sound')?.addEventListener('click',()=>{
  state.soundOff=!state.soundOff;
  $('toggle-sound').setAttribute('aria-pressed',String(state.soundOff));
  $('toggle-sound').textContent=state.soundOff?'Sound off':'Sound on';
  if(state.soundOff){$('audio').pause();$('draft-audio').pause();}
});

$('retry-preview')?.addEventListener('click',()=>{
  $('retry-preview').hidden=true;
  interpret($('transcript').value);
});

$('ev-ask')?.addEventListener('click',async()=>{
  if(!inspectedItem)return;
  const label=inspectedItem.label||'this memory';
  const q=`Who remembers more about “${label}”${inspectedItem.scene?` in ${inspectedItem.scene}`:''}?`;
  const r=await fetch(`/api/invitations?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({question:q,context:`Follow-up about ${label}. Your reply stays private to the audience you choose.`}),
  });
  if(r.ok){
    const d=await r.json();
    journey.question=true;journey.invite=true;updateJourney();
    toast(`Invite link ready: ${d.link}`);
    selectTab('invite');
  }
});

$('ev-language').addEventListener('change',()=>{
  translationRevision++;
  evidenceTranslation=null;
  $('ev-translation').hidden=true;
});

$('ev-speak').addEventListener('click',async()=>{
  if(!inspectedItem)return;
  const item=inspectedItem;
  const viewer=viewerId;
  const text=evidenceTranslation?.text||item.quote||item.transcript;
  const speechLanguage=evidenceTranslation?.language||languageCode(item.language);
  const revision=translationRevision;
  if(!keyReady){$('api-dialog').showModal();return;}
  if(!speechLanguage){$('ev-translation').hidden=false;$('ev-translation').textContent='Translate to a supported language before listening.';return;}
  try{
    const r=await fetch('/api/speak',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,language:speechLanguage})});
    const d=await r.json();
    if(revision!==translationRevision||viewer!==viewerId||inspectedItem?.id!==item.id||inspectedItem?.memoryId!==item.memoryId)return;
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
  journey.explore=true;updateJourney();
  selectTab('journal');
  setJournalView('evidence');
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
  journey.explore=true;updateJourney();
  toast(`${item.label} revealed · Press E to listen`);
  paintJournal();
  fetch(`/api/memories/reveal?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({memoryId:item.memoryId,objectId:item.id}),
  }).catch(()=>{});
}

let guideDraft=null;
let micMuted=true;

async function analyzeGuideText(text){
  const r=await fetch(`/api/onboarding/parse?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text}),
  });
  if(!r.ok){toast((await r.json()).error||'Could not analyse.');return;}
  const data=await r.json();
  guideDraft={...data,rawText:text};
  $('guide-preview').hidden=false;
  $('guide-people').replaceChildren(...(data.people||[]).map(p=>{
    const s=document.createElement('span');s.className='chip';
    s.textContent=`${p.name} · ${p.roleInStory==='source'?'source':'in story'}`;
    return s;
  }));
  const certaintyLabel=data.certainty==='unconfirmed'?'Unconfirmed memory':data.certainty==='open-question'?'Open question for family':'Recalled detail';
  $('guide-claim').textContent=`${certaintyLabel}${data.claim?`: “${data.claim}”`:''}${data.place?` · Place: ${data.place}`:''}`;
  $('guide-followup').textContent=data.followUp;
  $('guide-rel-q').value=data.questionForRelative||'';
  journey.question=true;updateJourney();
}

$('guide-example').addEventListener('click',()=>{
  const sample='Mum said Nana might have had a shop in Lahore.';
  $('guide-input').value=sample;
  analyzeGuideText(sample);
});
$('guide-idk').addEventListener('click',()=>{
  $('guide-input').value='I don’t know';
  analyzeGuideText('I don’t know');
});
$('guide-form').addEventListener('submit',e=>{
  e.preventDefault();
  const text=$('guide-input').value.trim();
  if(!text)return;
  analyzeGuideText(text);
});
$('guide-save').addEventListener('click',async()=>{
  if(!guideDraft)return;
  const r=await fetch(`/api/onboarding/save?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...guideDraft,questionForRelative:$('guide-rel-q').value.trim()}),
  });
  if(r.ok){
    $('guide-preview').hidden=true;guideDraft=null;$('guide-input').value='';
    toast('First discovery saved with its source and question.');
  }
});
$('guide-ask').addEventListener('click',async()=>{
  const q=$('guide-rel-q').value.trim();if(!q)return;
  const r=await fetch(`/api/invitations?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({question:q,context:'Reply without installing an app. You choose who hears your reply.'}),
  });
  if(r.ok){
    const d=await r.json();
    journey.question=true;journey.invite=true;updateJourney();
    toast(`Invite link ready in Invite tab: ${d.link}`);
    selectTab('invite');
  }
});

function renderGuide(){
  const nodes=snapshot?.familyNodes||[];
  $('family-nodes').replaceChildren(...(nodes.length?nodes.map(n=>{
    const s=document.createElement('span');s.className='chip';
    s.textContent=`${n.nickname||n.name} (${n.unidentified?'unidentified':n.relation})`;
    return s;
  }):[Object.assign(document.createElement('small'),{textContent:'Private to family circle.'})]));
  const discs=snapshot?.discoveries||[];
  $('guide-saved').replaceChildren(...discs.map(d=>{
    const el=document.createElement('div');el.className='acct';
    el.innerHTML=`<strong>${escapeHtml(d.certainty.toUpperCase())}${d.source?' · Source: '+escapeHtml(d.source):''}</strong>
      <p>${escapeHtml(d.claim||d.rawText)}</p>
      <small>Ask: ${escapeHtml(d.questionForRelative)}</small>`;
    return el;
  }));
}

function renderGather(){
  const g=snapshot?.gathering;if(!g)return;
  if(!$('private-peer').options.length && snapshot?.members){
    $('private-peer').replaceChildren(...snapshot.members.filter(m=>m.id!==viewerId).map(m=>new Option(m.name,m.id)));
  }
  const inPrivate=g.privateCall?.members?.includes(viewerId);
  const myConsent=Boolean(g.consents?.[viewerId]);
  const modeLabel={off:'Recording off',solo:'Solo mic',rewind:'Memory rewind buffer',group:'Group + AI curation'}[g.mode]||'Recording off';
  const bar=$('gather-status');
  bar.textContent=`${micMuted?'Mic muted':'Mic live'} · ${modeLabel}${inPrivate?' · In private call':''}${g.pausedReason?' — '+g.pausedReason:''}`;
  bar.dataset.alert=String(Boolean(g.pausedReason));
  $('gather-mic').textContent=micMuted?'Unmute mic':'Mute mic';
  $('gather-consent').textContent=myConsent?'Withdraw consent':'Grant recording consent';
  $('gather-ai').textContent=`AI guide: ${g.aiGuide?'ON':'OFF'}`;
  if($('gather-suggest'))$('gather-suggest').disabled=!g.aiGuide;
  $('private-end').hidden=!inPrivate;
  $('rewind-note').textContent=g.mode==='rewind'
    ?'Rolling buffer records strictly AFTER consent. Leaving rewind or withdrawing consent wipes unsaved audio immediately.'
    :'Ordinary calls and bonfire chats start with recording OFF.';
  const showRewind=g.mode==='rewind';
  if($('rewind-controls'))$('rewind-controls').hidden=!showRewind;
  if(!showRewind || !myConsent) clearRewindBuffer(false);
  if($('rewind-arm'))$('rewind-arm').disabled=!showRewind||!myConsent||Boolean(rewindRecorder);
  if($('rewind-save'))$('rewind-save').disabled=!rewindChunks.length;
  if($('rewind-status')){$('rewind-status').hidden=!showRewind;if(showRewind&&!myConsent)$('rewind-status').textContent='Grant recording consent first to start the 60s rolling buffer.';}

  // Earshot awareness based on live avatar proximity
  const nearby=state.peers.filter(p=>p.scene===state.scene&&Math.hypot(p.x-world.x,p.y-world.y)<68).map(p=>p.name);
  $('gather-earshot').textContent=inPrivate
    ?'Private call active: nearby listeners cannot hear either side.'
    :nearby.length?`Who can hear you nearby: ${nearby.join(', ')}`:'No other relatives within earshot right now.';

  document.querySelectorAll('[data-recmode]').forEach(btn=>{
    btn.style.borderColor=btn.dataset.recmode===g.mode?'var(--gold)':'';
  });

  // 7-day AI Curation Drafts
  const drafts=snapshot?.curationDrafts||[];
  $('curation-list').replaceChildren(...drafts.map(d=>{
    const box=document.createElement('div');box.className='card-box mt-6';
    const daysLeft=Math.max(0,Math.ceil((Date.parse(d.expiresAt)-Date.now())/86400000));
    box.innerHTML=`<h4>${escapeHtml(d.title)}</h4>
      <small>v${d.version} · ${escapeHtml(d.status.toUpperCase())} · Expires in ${daysLeft}d (from first draft)</small>
      <p class="evidence-sub">${escapeHtml(d.summary)}</p>`;
    for(const seg of d.segments){
      const s=document.createElement('div');s.className='seg';s.dataset.state=seg.state;
      s.innerHTML=`<strong>${escapeHtml(seg.speakerName)}</strong> · <span>${escapeHtml(seg.state)}</span><p>“${escapeHtml(seg.text)}”</p>`;
      if(d.status==='pending' && (seg.speakerId===viewerId || d.ownerId===viewerId)){
        const row=document.createElement('div');row.className='vote-row';
        const appBtn=document.createElement('button');appBtn.type='button';appBtn.className='mini';appBtn.textContent='Approve';
        appBtn.addEventListener('click',()=>reviewSeg(d.id,seg.id,'approve'));
        const decBtn=document.createElement('button');decBtn.type='button';decBtn.className='mini danger';decBtn.textContent='Decline & rebuild';
        decBtn.addEventListener('click',()=>reviewSeg(d.id,seg.id,'decline'));
        const xBtn=document.createElement('button');xBtn.type='button';xBtn.className='mini';xBtn.textContent=seg.overlapWarning?'Restore clip':'Omit crosstalk';
        xBtn.addEventListener('click',()=>reviewSeg(d.id,seg.id,'crosstalk'));
        row.append(appBtn,decBtn,xBtn);s.appendChild(row);
        const trimRow=document.createElement('div');trimRow.className='trim-row';
        const stIn=document.createElement('input');stIn.type='number';stIn.min='0';stIn.max=String((seg.durationSec||60)-1);stIn.value=String(seg.startSec??0);stIn.setAttribute('aria-label','Trim start seconds');
        const enIn=document.createElement('input');enIn.type='number';enIn.min='1';enIn.max=String(seg.durationSec||60);enIn.value=String(seg.endSec??seg.durationSec??30);enIn.setAttribute('aria-label','Trim end seconds');
        const trBtn=document.createElement('button');trBtn.type='button';trBtn.className='mini';trBtn.textContent='Apply trim';
        trBtn.addEventListener('click',()=>reviewSeg(d.id,seg.id,'trim',{startSec:Number(stIn.value),endSec:Number(enIn.value)}));
        trimRow.append('Trim (s):',stIn,'–',enIn,trBtn);s.appendChild(trimRow);
      }
      box.appendChild(s);
    }
    if(d.status==='pending' && d.ownerId===viewerId){
      const pub=document.createElement('button');pub.type='button';pub.className='primary w-full';
      pub.disabled=!d.allApproved;
      pub.textContent=d.allApproved?'Publish approved story to courtyard':'Waiting for all speakers to approve v'+d.version;
      pub.addEventListener('click',async()=>{
        const r=await fetch(`/api/curation/publish?as=${encodeURIComponent(viewerId)}`,{
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({draftId:d.id}),
        });
        toast(r.ok?'Approved story added to the courtyard.':(await r.json()).error);
      });
      box.appendChild(pub);
    }
    return box;
  }));
}

// Sarvam Dictate custom-vocabulary pass on the recorded draft clip
$('dictate-btn')?.addEventListener('click',async()=>{
  if(!sourceAudio){toast('Record a voice clip first.');return;}
  if(!keyReady){$('api-dialog').showModal();return;}
  $('dictate-btn').disabled=true;$('dictate-status').textContent='Cleaning with family vocabulary…';
  try{
    const audioBase64=await blobToBase64(sourceAudio);
    const r=await fetch('/api/dictate',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({audioBase64,mime:sourceAudio.type||'audio/wav',language:language||'auto'}),
    });
    const d=await r.json();
    if(!r.ok)throw new Error(d.error);
    if(d.text){$('transcript').value=d.text;interpret(d.text);}
    const fixed=d.corrections?.length||0;
    $('dictate-status').textContent=`Dictate (${d.elapsedMs}ms · ${d.vocabularyCount} terms · ${fixed} correction${fixed===1?'':'s'})`;
  }catch(err){$('dictate-status').textContent=err.message;}
  finally{$('dictate-btn').disabled=false;}
});

// Hybrid pixel-art proposal for unfamiliar ("unknown") memory objects
// Race-guarded by artRequestRev + object id so delayed results never overwrite edits/switches.
let pendingSprite=null, artRequestRev=0;
$('propose-art')?.addEventListener('click',async()=>{
  const selected=state.draft.find(item=>item.id===state.selected);
  if(!selected)return;
  const reqRev=++artRequestRev;
  const reqId=selected.id;
  const reqDraftVer=version;
  $('propose-art').disabled=true;$('art-source').textContent='Designing 12×12 transparent pixel art…';$('art-preview').hidden=false;
  try{
    const r=await fetch('/api/art/propose',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({label:selected.label,quote:selected.quote||''}),
    });
    const d=await r.json();
    if(reqRev!==artRequestRev || reqDraftVer!==version || state.selected!==reqId || !state.draft.some(i=>i.id===reqId)) return;
    if(!r.ok)throw new Error(d.error);
    pendingSprite=d.grid;
    $('art-img').src=spriteToDataUrl(d.grid,4);
    $('art-source').textContent=`Proposed via ${d.source}${d.elapsedMs?` (${d.elapsedMs}ms)`:''} · preview before accepting`;
  }catch(err){
    if(reqRev===artRequestRev){$('art-source').textContent=err.message;pendingSprite=null;}
  }finally{
    if(reqRev===artRequestRev)$('propose-art').disabled=false;
  }
});
$('accept-art')?.addEventListener('click',()=>{
  const selected=state.draft.find(item=>item.id===state.selected);
  if(!selected||!pendingSprite)return;
  remember();
  selected.customSprite=pendingSprite;
  pendingSprite=null;artRequestRev++;
  $('art-preview').hidden=true;
  controls();toast(`Applied custom pixel art for ${selected.label}.`);
});
$('reject-art')?.addEventListener('click',()=>{
  pendingSprite=null;artRequestRev++;$('art-preview').hidden=true;toast('Kept labelled memory marker.');
});

// Memory rewind rolling 60-second buffer (post-consent ONLY; auto-clears on revoke/exit)
function clearRewindBuffer(announce=true){
  if(rewindRecorder && rewindRecorder.state!=='inactive'){try{rewindRecorder.stop();}catch{}}
  rewindStream?.getTracks().forEach(t=>t.stop());
  rewindRecorder=null;rewindStream=null;rewindChunks=[];
  if($('rewind-save'))$('rewind-save').disabled=true;
  if($('rewind-arm'))$('rewind-arm').disabled=snapshot?.gathering?.mode!=='rewind'||!snapshot?.gathering?.consents?.[viewerId];
  if($('rewind-status'))$('rewind-status').textContent=announce?'Rolling buffer cleared. Unsaved audio discarded.':'';
}
$('rewind-arm')?.addEventListener('click',async()=>{
  if(!snapshot?.gathering?.consents?.[viewerId]){toast('Grant recording consent first.');return;}
  if(rewindRecorder)return;
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    rewindStream=stream;rewindChunks=[];
    const mime=['audio/webm','audio/ogg','audio/mp4'].find(t=>MediaRecorder.isTypeSupported(t))||'audio/webm';
    rewindRecorder=new MediaRecorder(stream,{mimeType:mime});
    rewindRecorder.ondataavailable=e=>{
      if(!e.data?.size)return;
      if(!snapshot?.gathering?.consents?.[viewerId]||snapshot?.gathering?.mode!=='rewind'){clearRewindBuffer(true);return;}
      const now=Date.now();
      rewindChunks.push({blob:e.data,ts:now,mime});
      const cutoff=now-60_000;
      rewindChunks=rewindChunks.filter(c=>c.ts>=cutoff);
      const secs=Math.min(60,Math.max(1,Math.round((now-rewindChunks[0].ts)/1000)+1));
      if($('rewind-status'))$('rewind-status').textContent=`Post-consent buffer active: ~${secs}s kept (max 60s).`;
      if($('rewind-save'))$('rewind-save').disabled=false;
    };
    rewindRecorder.start(2000);
    $('rewind-arm').disabled=true;
    $('rewind-status').textContent='Post-consent buffer armed (starts recording now; nothing earlier included).';
  }catch{
    $('rewind-status').textContent='Microphone unavailable for rolling buffer.';
  }
});
$('rewind-save')?.addEventListener('click',()=>{
  if(!rewindChunks.length)return;
  const mime=rewindChunks[0].mime||'audio/webm';
  const clip=new Blob(rewindChunks.map(c=>c.blob),{type:mime});
  sourceAudio=clip;
  setDraftAudio(clip);
  selectTab('journal');setJournalView('record');
  toast('Saved last post-consent buffer to Journal for review.');
});
$('rewind-clear')?.addEventListener('click',()=>clearRewindBuffer(true));

async function reviewSeg(draftId,segmentId,decision,extra={}){
  const r=await fetch(`/api/curation/review?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({draftId,segmentId,decision,...extra}),
  });
  if(!r.ok)toast((await r.json()).error);
  else if(decision==='decline')toast('Removed declined clip and rebuilt draft. Remaining speakers must approve the new version.');
  else if(decision==='crosstalk')toast('Updated overlapping crosstalk flag and rebuilt draft version (original 7-day expiry kept).');
  else if(decision==='trim')toast('Saved clip trim window and reset approvals for the new draft version.');
  else toast('Clip approved.');
}

async function postGather(body){
  const r=await fetch(`/api/gathering?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  });
  if(!r.ok)toast((await r.json()).error);
}

// Live WebRTC proximity voice helpers (muted by default; connects only after unmuting)
function ensureVoiceCtx(){
  if(!voiceCtx)voiceCtx=new (window.AudioContext||window.webkitAudioContext)();
  if(voiceCtx.state==='suspended')voiceCtx.resume().catch(()=>{});
  return voiceCtx;
}
function computePeerGain(peer){
  const g=snapshot?.gathering;
  const pc=g?.privateCall?.members;
  if(pc){
    const amIn=pc.includes(viewerId);
    const peerIn=pc.includes(peer.viewerId);
    return amIn&&peerIn?1:0; // Private call: outsiders hear neither side.
  }
  if(peer.scene!==state.scene)return 0;
  const dist=Math.hypot(peer.x-world.x,peer.y-world.y);
  if(dist<=68)return 1;
  if(dist>=135)return 0;
  return +(1-(dist-68)/(135-68)).toFixed(2);
}
function updateProximityAudio(){
  for(const [pid,entry] of peerConns.entries()){
    const peer=state.peers.find(p=>p.viewerId===pid);
    if(!peer){entry.pc.close();peerConns.delete(pid);continue;}
    if(entry.gain)entry.gain.gain.value=computePeerGain(peer);
  }
}
function getOrCreatePeer(peerId){
  if(peerConns.has(peerId))return peerConns.get(peerId);
  const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
  const entry={pc,gain:null,audio:new Audio()};
  entry.audio.autoplay=true;
  if(localVoiceStream){
    for(const track of localVoiceStream.getAudioTracks())pc.addTrack(track,localVoiceStream);
  }
  pc.onicecandidate=e=>{
    if(e.candidate&&worldSocket?.readyState===WebSocket.OPEN){
      worldSocket.send(JSON.stringify({event:'rtc.ice',to:peerId,data:e.candidate}));
    }
  };
  pc.ontrack=e=>{
    const stream=e.streams[0];if(!stream)return;
    try{
      const ctx=ensureVoiceCtx();
      const src=ctx.createMediaStreamSource(stream);
      const gain=ctx.createGain();
      entry.gain=gain;
      src.connect(gain);gain.connect(ctx.destination);
      updateProximityAudio();
    }catch{
      entry.audio.srcObject=stream;
    }
  };
  peerConns.set(peerId,entry);
  return entry;
}
async function startVoiceConnections(){
  for(const peer of state.peers){
    if(peerConns.has(peer.viewerId))continue;
    const {pc}=getOrCreatePeer(peer.viewerId);
    const offer=await pc.createOffer();
    await pc.setLocalDescription(offer);
    if(worldSocket?.readyState===WebSocket.OPEN){
      worldSocket.send(JSON.stringify({event:'rtc.offer',to:peer.viewerId,data:offer}));
    }
  }
}
async function handleRtcSignal(msg){
  const {event,from,data}=msg;
  const entry=getOrCreatePeer(from);
  if(event==='rtc.offer'){
    await entry.pc.setRemoteDescription(new RTCSessionDescription(data));
    const answer=await entry.pc.createAnswer();
    await entry.pc.setLocalDescription(answer);
    if(worldSocket?.readyState===WebSocket.OPEN){
      worldSocket.send(JSON.stringify({event:'rtc.answer',to:from,data:answer}));
    }
  } else if(event==='rtc.answer'){
    await entry.pc.setRemoteDescription(new RTCSessionDescription(data));
  } else if(event==='rtc.ice'&&data){
    await entry.pc.addIceCandidate(new RTCIceCandidate(data));
  }
}
function stopLocalMic(){
  if(localVoiceStream){
    for(const t of localVoiceStream.getAudioTracks())t.enabled=false;
  }
}

$('gather-mic').addEventListener('click',async()=>{
  if(micMuted){
    try{
      if(!localVoiceStream){
        localVoiceStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      }
      for(const t of localVoiceStream.getAudioTracks())t.enabled=true;
      micMuted=false;
      ensureVoiceCtx();
      await startVoiceConnections();
    }catch{
      toast('Microphone access unavailable — staying in listen-only mode.');
      micMuted=true;
    }
  } else {
    micMuted=true;
    stopLocalMic();
  }
  renderGather();
});
$('gather-consent').addEventListener('click',()=>{
  const current=Boolean(snapshot?.gathering?.consents?.[viewerId]);
  postGather({consent:!current});
});
$('gather-ai').addEventListener('click',()=>{
  postGather({aiGuide:!(snapshot?.gathering?.aiGuide??true)});
});
$('gather-suggest')?.addEventListener('click',async()=>{
  const out=$('gather-prompt-out');
  out.hidden=false;out.textContent='Finding a question grounded only in group-accessible memories…';
  try{
    const peerIds=(state.peers||[]).map(p=>p.viewerId).filter(Boolean);
    const r=await fetch(`/api/gathering/suggest?as=${encodeURIComponent(viewerId)}`,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({participants:[viewerId,...peerIds]}),
    });
    const d=await r.json();
    if(!r.ok)throw new Error(d.error);
    out.textContent=`Bonfire prompt: “${d.question}” — ${d.note}${d.elapsedMs?` (${d.elapsedMs}ms)`:''}`;
  }catch(err){out.textContent=err.message;}
});
document.querySelectorAll('[data-recmode]').forEach(btn=>{
  btn.addEventListener('click',()=>postGather({mode:btn.dataset.recmode}));
});
$('private-start').addEventListener('click',()=>{
  const peer=$('private-peer').value;if(peer)postGather({privateCallWith:peer});
});
$('private-end').addEventListener('click',()=>{
  micMuted=true; // Ending private call leaves mic muted until speaker rejoins.
  stopLocalMic();
  postGather({endPrivateCall:true});
});

function renderStories(){
  const list=snapshot?.stories||[];
  const memoryList=$('investigation-memories');
  const chosen=new Set([...memoryList.querySelectorAll('input:checked')].map(input=>input.value));
  memoryList.replaceChildren(...(snapshot?.memories||[]).filter(m=>m.transcript?.trim()).map(memory=>{
    const label=document.createElement('label');
    const input=document.createElement('input');
    input.type='checkbox'; input.value=memory.id; input.checked=chosen.has(memory.id);
    const text=document.createElement('span');
    text.textContent=` ${memory.ownerName} · ${memory.transcript.slice(0,100)}`;
    label.append(input,text); return label;
  }));
  $('stories-list').replaceChildren(...list.map(s=>{
    const box=document.createElement('div');box.className='card-box';
    box.innerHTML=`<h4>${escapeHtml(s.title)}</h4>
      <div class="neutral-q"><strong>Question first:</strong> ${escapeHtml(s.neutralQuestion)}</div>`;
    const qRow=document.createElement('div');qRow.className='vote-row';
    const speakQ=document.createElement('button');speakQ.type='button';speakQ.className='mini';speakQ.textContent='Listen';speakQ.title='Read question aloud via Bulbul v3';
    speakQ.addEventListener('click',()=>speakText(s.neutralQuestion,'en-IN',speakQ));
    const askLink=document.createElement('button');askLink.type='button';askLink.className='mini';askLink.textContent='Ask a relative';
    askLink.addEventListener('click',async()=>{
      const r=await fetch(`/api/invitations?as=${encodeURIComponent(viewerId)}`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({question:s.suggestedQuestion||s.neutralQuestion,context:'Share your recollection in your own words. All earlier accounts stay preserved.',storyId:s.linkedMemories?s.id:null}),
      });
      if(r.ok){
        const d=await r.json();
        toast(`Invite link ready: ${d.link}`);
        selectTab('invite');
      }
    });
    const cmpBtn=document.createElement('button');cmpBtn.type='button';cmpBtn.className='mini';cmpBtn.textContent='Compare accounts';cmpBtn.title='Compare accessible accounts via Sarvam 105B + Prism';
    const cmpBox=document.createElement('p');cmpBox.className='evidence-sub';cmpBox.hidden=true;
    const prismBox=document.createElement('div');prismBox.className='prism-bars';prismBox.hidden=true;
    cmpBtn.addEventListener('click',async()=>{
      cmpBox.hidden=false;prismBox.hidden=true;cmpBox.textContent='Comparing accessible accounts with Sarvam 105B & Prism…';
      try{
        const r=await fetch(`/api/stories/compare?as=${encodeURIComponent(viewerId)}`,{
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({storyId:s.id}),
        });
        const d=await r.json();
        if(!r.ok)throw new Error(d.error);
        cmpBox.textContent=`${d.comparison}${d.neutralQuestion?' · Ask: '+d.neutralQuestion:''}${d.elapsedMs?` (${d.elapsedMs}ms)`:''}`;
        if(d.prism?.probabilities){
          const p=d.prism.probabilities;
          const pct=v=>`${Math.round((v||0)*100)}%`;
          const settles=typeof d.prism.settlesFact==='number'?`Settles fact: ${pct(d.prism.settlesFact)}`:'';
          prismBox.innerHTML=`<div class="prism-head"><span>Sarvam Prism · ${escapeHtml(String(d.prism.choice||'').replace('_',' '))}</span><span>${escapeHtml(settles)}</span></div>
            <div class="prism-row"><span>Open question</span><div class="prism-track"><div class="prism-fill" data-k="open" style="width:${pct(p.open_question)}"></div></div><span>${pct(p.open_question)}</span></div>
            <div class="prism-row"><span>Conflict</span><div class="prism-track"><div class="prism-fill" data-k="conflict" style="width:${pct(p.conflict)}"></div></div><span>${pct(p.conflict)}</span></div>
            <div class="prism-row"><span>Agree</span><div class="prism-track"><div class="prism-fill" data-k="agree" style="width:${pct(p.agree)}"></div></div><span>${pct(p.agree)}</span></div>`;
          prismBox.hidden=false;
        }
      }catch(err){cmpBox.textContent=err.message;}
    });
    qRow.append(speakQ,askLink,cmpBtn);
    box.append(qRow,cmpBox,prismBox);

    for(const acc of s.accounts){
      const el=document.createElement('div');el.className='acct';
      el.innerHTML=`<strong>${escapeHtml(acc.ownerName)}${acc.dateLabel?' · '+escapeHtml(acc.dateLabel):''}${acc.place?' · '+escapeHtml(acc.place):''}</strong>
        <p>“${escapeHtml(acc.quote)}”</p>
        ${acc.translation?`<small>${escapeHtml(acc.translation)}</small>`:''}`;
      const tools=document.createElement('div');tools.className='vote-row';
      const trBtn=document.createElement('button');trBtn.type='button';trBtn.className='mini';trBtn.textContent='Translate';trBtn.title='Translate via Mayura v1';
      const trOut=document.createElement('small');trOut.hidden=true;
      trBtn.addEventListener('click',async()=>{
        trOut.hidden=false;trOut.textContent='Translating…';
        try{
          const r=await fetch('/api/translate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:acc.quote,target:'en-IN'})});
          const d=await r.json();
          if(!r.ok)throw new Error(d.error);
          trOut.textContent=`Mayura: ${d.translatedText}`;
        }catch(err){trOut.textContent=err.message;}
      });
      const spBtn=document.createElement('button');spBtn.type='button';spBtn.className='mini';spBtn.textContent='Listen';spBtn.title='Read aloud via Bulbul v3';
      spBtn.addEventListener('click',()=>speakText(acc.quote,acc.language||'en-IN',spBtn));
      tools.append(trBtn,spBtn);
      if(acc.audioUrl){
        const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.src=acc.audioUrl;
        audio.setAttribute('aria-label',`Original recording by ${acc.ownerName}`);el.appendChild(audio);
      }
      el.append(tools,trOut);
      box.appendChild(el);
    }
    if(s.proposedLink){
      const prop=document.createElement('p');prop.className='evidence-sub';
      const stateTag=s.theoryState==='rejected'
        ?(s.hasFreshEvidence?'rejected · fresh evidence available':'rejected · dismissed')
        :s.theoryState;
      prop.innerHTML=`<strong>Possible explanation (${escapeHtml(stateTag)}):</strong> ${escapeHtml(s.proposedLink)}`;
      box.appendChild(prop);
    }
    if(s.suggestedQuestion){
      const question=document.createElement('p');question.className='evidence-sub';
      question.textContent=`Suggested question: ${s.suggestedQuestion}`;
      box.appendChild(question);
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
    if(!s.linkedMemories||s.proposedLink)box.appendChild(votes);

    const form=document.createElement('form');form.className='card-form';
    form.innerHTML=`<label>Add your perspective (preserves all earlier accounts)</label>
      <input name="quote" maxlength="500" placeholder="What do you remember?">
      <div class="owner-row mt-6">
        <input name="date" placeholder="Year" style="max-width:72px">
        <input name="place" placeholder="Place">
        <button type="submit" class="mini">Add</button>
        <button type="button" class="mini" data-separate>Save as separate story</button>
      </div>`;
    form.querySelector('[data-separate]').addEventListener('click',async()=>{
      const q=form.quote.value.trim();if(!q){toast('Write a recollection first.');return;}
      const r=await fetch(`/api/stories/separate?as=${encodeURIComponent(viewerId)}`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({quote:q,dateLabel:form.date.value.trim(),place:form.place.value.trim(),sourceStoryTitle:s.title}),
      });
      if(r.ok){form.reset();toast('Saved as a separate story; original question stays open.');}
    });
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      const q=form.quote.value.trim();if(!q)return;
      await fetch(`/api/stories/account?as=${encodeURIComponent(viewerId)}`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({storyId:s.id,quote:q,dateLabel:form.date.value.trim(),place:form.place.value.trim()}),
      });
      form.reset();
    });
    if(!s.linkedMemories){
      box.appendChild(form);
      // Scan a wedding invitation / family letter with Sarvam Document AI (labeled as planned date)
      const docWrap=document.createElement('div');docWrap.className='card-form';
      docWrap.innerHTML=`<label>Scan invitation or letter (Sarvam Document AI)</label>
        <input type="file" accept="application/pdf,image/png,image/jpeg">
        <div class="vote-row">
          <button type="button" class="mini" data-doc-sample>Try sample 1978 invite</button>
          <button type="button" class="mini" data-doc-save hidden>Save as document source</button>
        </div>
        <p class="evidence-sub" hidden></p>`;
      const docInput=docWrap.querySelector('input');
      const docSample=docWrap.querySelector('[data-doc-sample]');
      const docSave=docWrap.querySelector('[data-doc-save]');
      const docOut=docWrap.querySelector('p');
      let scannedDoc=null;
      async function runDocScan(fileBase64,mimeType,fileName){
        docOut.hidden=false;docOut.textContent='Scanning document with Sarvam Document AI…';docSave.hidden=true;
        try{
          const r=await fetch('/api/documents/parse',{
            method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({fileBase64,mimeType,fileName}),
          });
          const d=await r.json();
          if(!r.ok)throw new Error(d.error);
          scannedDoc=d;
          const dateNote=d.plannedDate?` · Planned date: ${d.plannedDate}`:'';
          docOut.textContent=`Document AI (${d.elapsedMs}ms)${dateNote}: ${d.text||'No text found.'}`;
          docSave.hidden=!d.text;
        }catch(err){docOut.textContent=err.message;}
      }
      docInput.addEventListener('change',async()=>{
        const file=docInput.files?.[0];if(!file)return;
        await runDocScan(await blobToBase64(file),file.type||'application/pdf',file.name);
      });
      docSample.addEventListener('click',async()=>{
        const samplePdf=`%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n4 0 obj << /Length 145 >> stream\nBT /F1 18 Tf 72 700 Td (Wedding Invitation) Tj 0 -30 Td (12 February 1978 - Delhi) Tj 0 -30 Td (Family Celebration at 7 PM) Tj ET\nendstream endobj\n5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000438 00000 n \ntrailer << /Size 6 /Root 1 0 R >>\nstartxref\n508\n%%EOF`;
        await runDocScan(btoa(samplePdf),'application/pdf','wedding-invite-1978.pdf');
      });
      docSave.addEventListener('click',async()=>{
        if(!scannedDoc?.text)return;
        const r=await fetch(`/api/stories/account?as=${encodeURIComponent(viewerId)}`,{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({
            storyId:s.id,
            quote:`[Document · ${scannedDoc.fileName}] ${scannedDoc.text.replace(/\s+/g,' ').slice(0,420)}`,
            dateLabel:scannedDoc.plannedDate?`Planned: ${scannedDoc.plannedDate}`:'Document',
            place:'',
          }),
        });
        if(r.ok){scannedDoc=null;docSave.hidden=true;docInput.value='';toast('Added as a document source (kept separate from spoken memories).');}
      });
      box.appendChild(docWrap);
    }
    return box;
  }));
}

$('investigation-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const button=event.currentTarget.querySelector('button[type="submit"]');
  const memoryIds=[...$('investigation-memories').querySelectorAll('input:checked')].map(input=>input.value);
  if(memoryIds.length<2||memoryIds.length>6){$('investigation-status').textContent='Choose between two and six memories.';return;}
  button.disabled=true;
  try{
    const response=await fetch(`/api/stories/create?as=${encodeURIComponent(viewerId)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:$('investigation-title').value,memoryIds})});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error);
    $('investigation-title').value='';
    $('investigation-memories').querySelectorAll('input:checked').forEach(input=>input.checked=false);
    applySnapshot(result.world);
    $('investigation-status').textContent='Investigation created. Select Compare to explore the accounts.';
  }catch(error){$('investigation-status').textContent=error.message;}finally{button.disabled=false;}
});

async function speakText(text,language='en-IN',btn=null){
  if(state.soundOff){toast('Sound is off — click Sound off toggle to enable playback.');return;}
  if(!keyReady){$('api-dialog').showModal();return;}
  const orig=btn?.textContent;
  if(btn){btn.disabled=true;btn.textContent='Speaking…';}
  try{
    const r=await fetch('/api/speak',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,language})});
    const d=await r.json();
    if(!r.ok)throw new Error(d.error);
    if(d.audioBase64){
      const a=new Audio(`data:audio/wav;base64,${d.audioBase64}`);
      a.play().catch(()=>{
        $('audio').src=`data:audio/wav;base64,${d.audioBase64}`;$('audio').hidden=false;
      });
    }
  }catch(err){toast(err.message);}
  finally{if(btn){btn.disabled=false;btn.textContent=orig;}}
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

// Dynamic capsule trigger fields + live birthday & recipient view preview
function updateCapFields(){
  const t=$('cap-trigger').value;
  $('cap-milestone-fields').hidden=t!=='milestone';
  $('cap-date-fields').hidden=t!=='date';
  $('cap-age-fields').hidden=t!=='age';
  let triggerSummary='upon milestone confirmation';
  if(t==='age'){
    const dob=$('cap-dob').value;
    const age=Number($('cap-age').value||0);
    if(dob&&age>=1&&age<=120){
      const [y,m,d]=dob.split('-').map(Number);
      const dt=new Date(Date.UTC(y+Math.floor(age),m-1,d));
      const label=dt.toUTCString().slice(0,16);
      $('cap-age-preview').textContent=`Opens on birthday: ${label}`;
      triggerSummary=`on birthday (${label})`;
    } else {
      $('cap-age-preview').textContent='Enter recipient date of birth and target age to preview release date.';
      triggerSummary='on recipient’s birthday (date missing)';
    }
  } else if(t==='date'){
    triggerSummary=$('cap-date').value?`on ${$('cap-date').value} (${$('cap-tz').value})`:`on chosen date (${$('cap-tz').value})`;
  } else {
    const gName=$('cap-guardian').selectedOptions[0]?.textContent||'guardian';
    triggerSummary=`when ${gName} confirms Graduation (guardian has zero content access)`;
  }
  const vis=$('cap-visibility').value;
  const rec=$('cap-recipient').selectedOptions[0]?.textContent||'recipient';
  const title=$('cap-title').value.trim()||'Untitled capsule';
  const delay=Number($('cap-delay').value||0);
  const fallback=delay>0?` · Fallback timer: ${delay}s.`:'';
  if($('cap-preview-body')){
    $('cap-preview-body').textContent=vis==='hidden'
      ?`Hidden surprise for ${rec}: completely invisible in search, family trees, counts, AI hints, and notifications until it opens ${triggerSummary}.${fallback}`
      :`Visible envelope for ${rec}: shows “${title}” (sealed) and opens ${triggerSummary}. Contents stay private until release.${fallback}`;
  }
}
$('cap-trigger').addEventListener('change',updateCapFields);
$('cap-dob').addEventListener('input',updateCapFields);
$('cap-age').addEventListener('input',updateCapFields);
for(const id of ['cap-title','cap-recipient','cap-visibility','cap-guardian','cap-date','cap-tz','cap-delay']){
  $(id)?.addEventListener('input',updateCapFields);
  $(id)?.addEventListener('change',updateCapFields);
}
updateCapFields();

$('capsule-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const title=$('cap-title').value.trim()||'Family time capsule';
  const contentText=$('cap-content').value.trim();
  if(!contentText){$('cap-status').textContent='Write a message to seal.';return;}
  const triggerType=$('cap-trigger').value;
  const delaySec=Number($('cap-delay').value||0);
  let releaseAt=delaySec>0?new Date(Date.now()+delaySec*1000).toISOString():null;
  if(triggerType==='date'&&$('cap-date').value){
    releaseAt=new Date($('cap-date').value).toISOString();
  }
  const r=await fetch(`/api/capsules?as=${encodeURIComponent(viewerId)}`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
      title,recipientIds:[$('cap-recipient').value],visibility:$('cap-visibility').value,
      triggerType,milestone:'Graduation',guardianId:$('cap-guardian').value,
      releaseAt,timezone:$('cap-tz').value||'Asia/Kolkata',
      recipientDob:$('cap-dob').value,targetAge:$('cap-age').value,contentText,
    }),
  });
  if(r.ok){
    $('cap-status').textContent=delaySec>0?`Sealed! Fallback opens in ${delaySec}s.`:'Sealed.';
    $('cap-title').value='';$('cap-content').value='';$('cap-delay').value='';
  } else $('cap-status').textContent=(await r.json()).error;
});

function renderInvites(){
  const list=snapshot?.invitations||[];
  $('invites-list').replaceChildren(...list.map(i=>{
    const box=document.createElement('div');box.className='card-box mt-6';
    const fullUrl=`${location.origin}/invite/${i.token}`;
    box.innerHTML=`<h4>${escapeHtml(i.question)}</h4>
      <small>Asked by ${escapeHtml(i.ownerName)} · ${i.replies.length} ${i.replies.length===1?'reply':'replies'}</small>
      <a class="invite-link" href="${fullUrl}" target="_blank" rel="noreferrer">${escapeHtml(fullUrl)}</a>`;
    const btnRow=document.createElement('div');btnRow.className='vote-row';
    const copyBtn=document.createElement('button');copyBtn.type='button';copyBtn.className='mini';copyBtn.textContent='Copy link';
    copyBtn.addEventListener('click',()=>{
      navigator.clipboard?.writeText(fullUrl).then(()=>toast('Invitation link copied.')).catch(()=>toast(fullUrl));
      journey.invite=true;updateJourney();
    });
    const openBtn=document.createElement('a');openBtn.className='mini';openBtn.href=fullUrl;openBtn.target='_blank';openBtn.rel='noreferrer';openBtn.textContent='Open invite ↗';
    openBtn.addEventListener('click',()=>{journey.invite=true;updateJourney();});
    btnRow.append(copyBtn,openBtn);
    box.appendChild(btnRow);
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
    if($('quick-inspect')){
      $('quick-inspect').disabled=!item;
      $('quick-inspect').textContent=item?`Inspect ${item.label} (E)`:'Inspect nearby (E)';
    }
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

function triggerInspectNearest(){
  const closest=state.saved.filter(x=>(x.scene||'courtyard')===state.scene&&x.revealed&&!x.offMap)
    .map(item=>({item,distance:Math.hypot(item.x-world.x,item.y-world.y)}))
    .sort((a,b)=>a.distance-b.distance)[0];
  if(closest?.distance<46)inspect(closest.item);
  else toast('Walk closer to a revealed memory to inspect it.');
}
window.addEventListener('keydown',event=>{
  if(event.key.toLowerCase()!=='e'||event.repeat||event.target.closest('input,textarea,button,dialog,select,[data-drawer]'))return;
  triggerInspectNearest();
});

for(const [value,label] of [['','Natural'],...Object.keys(colors).map(value=>[value,value[0].toUpperCase()+value.slice(1)])]){
  $('color').add(new Option(label,value));
}

function cancelRequest(){version++;requestController?.abort();pending=false;}
function resetDraft(){
  cancelRequest();
  artRequestRev++;pendingSprite=null;
  if($('art-preview'))$('art-preview').hidden=true;
  if($('retry-preview'))$('retry-preview').hidden=true;
  state.draft=[];state.selected=null;state.mode='explore';
  setSuggestion(null);showQuestion('');setDraftAudio(null);
  if($('draft-photo'))$('draft-photo').value='';
  undo.length=0;sourceAudio=null;recordedTranscript='';recordedSegments=[];appliedTranscript='';draftOrigin='';language='';lastTimingMs=null;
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
    if($('retry-preview'))$('retry-preview').hidden=true;
    preview(result.objects,'Sarvam 105B',transcript,result.question||'');
    const timing=lastTimingMs?` · ${(lastTimingMs/1000).toFixed(1)}s`:'';
    feedback(result.objects.length
      ? `${result.objects.length} ${result.objects.length===1?'object':'objects'} • ${language?'Saaras '+language+' · ':''}Sarvam 105B${timing}`
      : 'No placeable objects found. Try adding a detail about what was there.');
  }catch(error){
    if(revision===version&&error.name!=='AbortError'){
      feedback(error.message,true);
      if($('retry-preview'))$('retry-preview').hidden=false;
    }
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
  selectTab('journal');setJournalView('record');
  resetDraft();$('transcript').value=exampleText;
  preview(exampleObjects,'Sample',exampleText);
  journey.sample=true;updateJourney();
  feedback('Built-in sample • Click Confirm, or drag/recolour the charpai first.');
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
      pause(text,heard,segs){$('transcript').value=text;language=heard||language;if(Array.isArray(segs))recordedSegments=segs;if(text&&!finishing)interpret(text,{quiet:true});},
      finish(text,audio,error,segs){
        recording=null;finishing=false;
        if(Array.isArray(segs))recordedSegments=segs;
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
    segments:recordedSegments,
    objects:state.draft,
  };
  if(sourceAudio){
    payload.audioBase64=await blobToBase64(sourceAudio);
    payload.audioMime='audio/wav';
  }
  const photoFile=$('draft-photo')?.files?.[0];
  if(photoFile){
    payload.photoBase64=await blobToBase64(photoFile);
    payload.photoMime=photoFile.type||'image/jpeg';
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
  $('connection').textContent=configured?'Voice ready':'Offline mode';
  $('connection').title=configured
    ?'Sarvam AI connected (Saaras · 105B · Prism · Dictate · Embeddings · Mayura · Bulbul · Document AI)'
    :'Connect a Sarvam API key to enable live voice and AI';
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
$('test-key').addEventListener('click',async()=>{
  $('key-status').textContent='Checking live Sarvam 105B access…';
  try{
    const r=await fetch('/api/check-sarvam',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    const d=await r.json();
    if(!r.ok)throw new Error(d.error);
    $('key-status').textContent=`Connected! ${d.model} responded in ${d.elapsedMs}ms.`;
  }catch(err){$('key-status').textContent=err.message;}
});
fetch('/api/status').then(r=>r.json()).then(d=>{
  connection(d.configured);
  if(d.canEditKey===false)$('settings').hidden=true;
  if(keyReady)feedback('Record a memory to start.');
}).catch(()=>connection(false));
connectWorld();
controls();
