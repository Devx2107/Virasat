import {arrange,blockReason,canPlace,catalog,colors,exampleObjects,exampleText,findNearbyClearSpot,matchPrevious,normalizeObjects} from './model.js';
import {createWorld,WIDTH,HEIGHT} from './world.js';
import {listen} from './mic.js';

const $=id=>document.getElementById(id);
const state={mode:'explore',draft:[],saved:[],selected:null,suggestion:null};
const undo=[];
let keyReady=false,recording=null,connecting=false,finishing=false,pending=false;
let version=0,requestController,sourceAudio=null,draftOrigin='';
let drag=null,noticeTimer,currentAudioUrl='',draftAudioUrl='';
let appliedTranscript='',recordedTranscript='',saveRevision=0;
let language='',pendingQuestion='',lastTimingMs=null;

const blockLabels={
  doorway:'the doorway path',
  gate:'the gate entrance',
  well:'the stone well',
  player:'where you are standing',
  wall:'the courtyard wall',
  object:'another object',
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
    if(selected.manualColor)notes.push(`edited colour`);
    if(selected.fixed)notes.push('moved by hand');
    else if(selected.approximate)notes.push('approximate spot');
    $('prop-note').textContent=notes.length?`${notes.join(' · ')} · Drag on the map to move.`:'Drag the selected object on the map to move it.';
  }
  $('objects').replaceChildren(...state.draft.map(item=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='outline object';
    button.textContent=item.label+(item.offMap?' · journal only':item.uncertain?'?':'');
    button.title=item.quote||item.label;
    button.setAttribute('aria-pressed',String(item.id===state.selected));
    button.addEventListener('click',()=>{state.selected=item.id;controls();$('color').focus();});
    return button;
  }));
}

function paintJournal(){
  $('count').textContent=state.saved.length;
  const entries=state.saved.map(item=>{
    const button=document.createElement('button');
    button.type='button';button.className='outline discovery';
    button.textContent=(item.revealed?'◈ ':'◇ ')+item.label+(item.revealed?'':' · Follow the clue');
    button.addEventListener('click',()=>{
      if(item.revealed) inspect(item);
      else {$('map').focus();toast('Walk to the gold marker to reveal this memory.');}
    });
    return button;
  });
  if(!entries.length){
    const empty=document.createElement('p');empty.textContent='Confirmed memories will appear here.';entries.push(empty);
  }
  $('discoveries').replaceChildren(...entries);
}

function renderEvidence(item){
  $('evidence').hidden=false;
  $('evidence-title').textContent=item.label;
  $('evidence-origin').textContent=[item.origin,item.language?`Saaras ${item.language}`:''].filter(Boolean).join(' · ');
  const quote=item.quote||'';
  $('evidence-quote').textContent=quote?`“${quote}”`:'';
  $('evidence-quote').hidden=!quote;
  const tags=[];
  const addTag=(text,kind='speech')=>{
    const span=document.createElement('span');
    span.className='tag';
    span.dataset.kind=kind;
    span.textContent=text;
    tags.push(span);
  };
  if(item.kind==='unknown') addTag('Memory marker · custom object','speech');
  if(item.age) addTag(`Age: ${item.age}`,'speech');
  if(item.manualColor) addTag(`Edited colour: ${item.inferredColor||'natural'} → ${item.color||'natural'}`,'edit');
  else if(item.color) addTag(`Colour: ${item.color}`,'speech');
  if(item.fixed) addTag('Moved by storyteller','edit');
  else if(item.approximate) addTag('Approximate spot','speech');
  if(item.corrected) addTag('Transcript edited','edit');
  if(item.audio) addTag('Original audio attached','speech');
  $('evidence-tags').replaceChildren(...tags);
  if(item.corrected && item.recordedTranscript){
    $('evidence-transcript').textContent=`Original speech: “${item.recordedTranscript}”`;
    $('evidence-transcript').hidden=false;
  } else {
    $('evidence-transcript').hidden=true;
  }
}

function inspect(item){
  if(!item)return;
  renderEvidence(item);
  const note=item.quote||item.transcript;
  feedback(`${item.label} · ${note}${item.approximate?' · Approximate placement.':''}`);
  if(currentAudioUrl)URL.revokeObjectURL(currentAudioUrl);
  currentAudioUrl=item.audio?URL.createObjectURL(item.audio):'';
  $('audio').hidden=!currentAudioUrl;
  if(currentAudioUrl){
    $('audio').src=currentAudioUrl;
    $('audio').play().catch(()=>{});
  } else {
    $('audio').removeAttribute('src');
    $('audio').load();
  }
}

function reveal(id,timestamp){
  const item=state.saved.find(entry=>entry.id===id);
  if(!item||item.revealed)return;
  item.revealed=true;
  item.revealedAt=timestamp||performance.now();
  toast(`${item.label} revealed · Press E to listen`);
  paintJournal();
}

let lastNearbyId='';
const world=createWorld($('map'),()=>state,reveal,item=>{
  const nextId=item?.id||'';
  if(nextId===lastNearbyId)return;
  lastNearbyId=nextId;
  const hint=$('listen-hint');
  if(item && $('notice').hidden){
    hint.textContent=`Press E · Listen to ${item.label}`;
    hint.hidden=false;
  } else {
    hint.hidden=true;
  }
});
window.addEventListener('keydown',event=>{
  if(event.key.toLowerCase()!=='e'||event.repeat||event.target.closest('input,textarea,button,dialog,select'))return;
  const closest=state.saved.filter(x=>x.revealed&&!x.offMap)
    .map(item=>({item,distance:Math.hypot(item.x-world.x,item.y-world.y)}))
    .sort((a,b)=>a.distance-b.distance)[0];
  if(closest?.distance<43)inspect(closest.item);
});

for(const [value,label] of [['','Natural'],...Object.keys(colors).map(value=>[value,value[0].toUpperCase()+value.slice(1)])]){
  $('color').add(new Option(label,value));
}

function cancelRequest(){
  version++;
  requestController?.abort();
  pending=false;
}

function resetDraft(){
  cancelRequest();
  state.draft=[];
  state.selected=null;
  state.mode='explore';
  setSuggestion(null);
  showQuestion('');
  setDraftAudio(null);
  undo.length=0;
  sourceAudio=null;
  recordedTranscript='';
  appliedTranscript='';
  draftOrigin='';
  language='';
  lastTimingMs=null;
}

function preview(items,origin,transcript,question='') {
  const old=state.draft;
  const normalized=normalizeObjects(items);
  state.draft=arrange(normalized,old,state.saved);
  for(const item of state.draft){
    const previous=matchPrevious(item,normalized,old);
    // Keep a deliberate visual colour choice until speech updates that attribute.
    if(previous?.manualColor && previous.inferredColor===item.color){
      item.inferredColor=item.color;item.color=previous.color;item.manualColor=true;
    }
  }
  if(!state.draft.some(item=>item.id===state.selected))state.selected=state.draft[0]?.id??null;
  draftOrigin=origin;
  appliedTranscript=transcript.trim();
  showQuestion(question);
  setSuggestion(null);
  state.mode=recording||connecting||finishing?'remember':'refine';
  if (!state.draft.length) state.mode=recording||finishing?'remember':'explore';
  controls();
}

async function interpret(transcript,{quiet=false}={}){
  transcript=transcript.trim();
  if(!transcript){feedback('Say or type a memory first.');return;}
  if(!keyReady){$('api-dialog').showModal();return;}
  requestController?.abort();
  requestController=new AbortController();
  const revision=++version;
  pending=true;
  if(!quiet) feedback('Finding the objects in your memory…');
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
  cancelRequest();
  setSuggestion(null);
  feedback('Preview the edited text before confirming.');
  controls();
});
$('interpret').addEventListener('click',()=>interpret($('transcript').value));
$('example').addEventListener('click',()=>{
  resetDraft();
  $('transcript').value=exampleText;
  preview(exampleObjects,'Sample',exampleText);
  feedback('Built-in sample • Try moving or recolouring the charpai.');
  $('map').focus();
});
$('record').addEventListener('click',async()=>{
  if(recording){
    finishing=true;
    recording.stop();
    controls();
    return;
  }
  if(!keyReady){$('api-dialog').showModal();return;}
  resetDraft();
  $('transcript').value='';
  connecting=true;
  state.mode='remember';
  feedback('Waiting for your microphone and Saaras…');
  controls();
  try{
    recording=await listen({
      partial(text){$('transcript').value=text;},
      pause(text,heard){
        $('transcript').value=text;
        language=heard||language;
        if(text&&!finishing) interpret(text,{quiet:true});
      },
      finish(text,audio,error){
        recording=null;finishing=false;
        sourceAudio=audio.size>44?audio:null;
        setDraftAudio(sourceAudio);
        recordedTranscript=text.trim();
        $('transcript').value=recordedTranscript;
        if(error)feedback(error,true);
        if(recordedTranscript&&appliedTranscript!==recordedTranscript)interpret(recordedTranscript);
        else if(recordedTranscript&&state.draft.length){
          state.mode='refine';
          if(!error)feedback('Review your memory, then confirm.');
        }else{
          state.mode='explore';
          if(!error)feedback('No speech detected. Try recording again.');
        }
        controls();
      },
    });
    feedback('Saaras is listening. Pause briefly to see a preview.');
  }catch(error){
    state.mode='explore';
    feedback(error.message,true);
  }finally{connecting=false;controls();}
});

function rememberEdit(){undo.push(structuredClone(state.draft));}
$('undo').addEventListener('click',()=>{
  if(!undo.length)return;
  state.draft=undo.pop();
  if(!state.draft.some(item=>item.id===state.selected))state.selected=state.draft[0]?.id??null;
  setSuggestion(null);
  controls();
});
$('color').addEventListener('change',event=>{
  const item=state.draft.find(entry=>entry.id===state.selected);
  if(!item)return;
  rememberEdit();
  if(!item.manualColor)item.inferredColor=item.color;
  item.color=event.target.value;
  item.manualColor=true;
  controls();
});
$('apply-suggestion').addEventListener('click',()=>{
  const sug=state.suggestion;
  if(!sug)return;
  const item=state.draft.find(entry=>entry.id===sug.id);
  if(!item){setSuggestion(null);return;}
  rememberEdit();
  item.x=sug.x;item.y=sug.y;item.fixed=true;item.approximate=false;
  state.selected=item.id;
  setSuggestion(null);
  feedback(`Moved ${item.label} to the clear spot.`);
  controls();
});
$('dismiss-suggestion').addEventListener('click',()=>setSuggestion(null));
$('discard').addEventListener('click',()=>{
  if(recording){feedback('Stop recording before discarding.');return;}
  resetDraft();$('transcript').value='';feedback('Draft discarded.');controls();$('map').focus();
});
$('confirm').addEventListener('click',()=>{
  if($('confirm').disabled)return;
  const transcript=$('transcript').value.trim();
  const origin=draftOrigin;
  const batch=++saveRevision;
  const originalSpeech=recordedTranscript;
  const heardLanguage=language;
  const audioBlob=sourceAudio;
  state.saved.push(...state.draft.map((item,index)=>({
    ...item,id:`memory-${batch}-${index}`,revealed:item.offMap,transcript,
    recordedTranscript:originalSpeech,language:heardLanguage,
    audio:audioBlob,origin,corrected:Boolean(audioBlob&&transcript!==originalSpeech),
  })));
  resetDraft();$('transcript').value='';
  feedback(`${origin} saved. Walk to the gold marker.`);
  controls();paintJournal();$('map').focus();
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
  state.selected=item.id;
  setSuggestion(null);
  drag={id:item.id,x:item.x,y:item.y,dx:item.x-x,dy:item.y-y,lastAttempt:null,before:structuredClone(state.draft)};
  canvas.setPointerCapture(event.pointerId);
  controls();
});
canvas.addEventListener('pointermove',event=>{
  if(!drag)return;
  const item=state.draft.find(entry=>entry.id===drag.id);
  if(!item)return;
  const [x,y]=point(event);
  const nextX=Math.round(x+drag.dx),nextY=Math.round(y+drag.dy);
  drag.lastAttempt=[nextX,nextY];
  const others=[...state.saved,...state.draft].filter(entry=>entry!==item&&!entry.offMap).map(entry=>[entry.x,entry.y,catalog[entry.kind].radius]);
  if(canPlace(nextX,nextY,catalog[item.kind].radius,others)){
    item.x=nextX;item.y=nextY;item.fixed=true;item.approximate=false;
    if(state.suggestion)setSuggestion(null);
  }
});
canvas.addEventListener('pointerup',()=>{
  if(!drag)return;
  const item=state.draft.find(entry=>entry.id===drag.id);
  const attempt=drag.lastAttempt;
  const moved=Boolean(item&&(item.x!==drag.x||item.y!==drag.y));
  if(moved)undo.push(drag.before);
  if(item && attempt && Math.hypot(attempt[0]-item.x,attempt[1]-item.y)>16){
    const radius=catalog[item.kind].radius;
    const others=[...state.saved,...state.draft].filter(entry=>entry!==item&&!entry.offMap).map(entry=>[entry.x,entry.y,catalog[entry.kind].radius]);
    const reason=blockReason(attempt[0],attempt[1],radius,others);
    if(reason==='doorway'||reason==='gate'||reason==='well'||reason==='object'){
      const spot=findNearbyClearSpot(attempt[0],attempt[1],radius,others);
      if(spot && (spot[0]!==item.x||spot[1]!==item.y)){
        setSuggestion({id:item.id,label:item.label,reason,x:spot[0],y:spot[1],radius});
      }
    }
  }
  drag=null;controls();
});
canvas.addEventListener('pointercancel',()=>{
  if(drag)state.draft=drag.before;
  drag=null;controls();
});

function connection(configured){
  keyReady=configured;
  $('connection').textContent=configured?'Sarvam key set':'Sarvam not connected';
  $('connection').dataset.ready=String(configured);
}
async function updateKey(key){
  try{
    const response=await fetch('/api/key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key})});
    if(!response.ok)throw new Error('The local server could not set the key.');
    connection((await response.json()).configured);
    $('api-key').value='';
    $('api-dialog').close();
    feedback(keyReady?'Key set. Record a memory to test the live connection.':'Sarvam key cleared.');
  }catch(error){$('key-status').textContent=error.message;}
}
$('settings').addEventListener('click',()=>$('api-dialog').showModal());
$('close-settings').addEventListener('click',()=>$('api-dialog').close());
$('api-dialog').addEventListener('close',()=>{$('api-key').value='';$('key-status').textContent='';});
$('key-form').addEventListener('submit',event=>{
  event.preventDefault();
  const key=$('api-key').value.trim();
  if(!key){$('key-status').textContent='Paste your Sarvam API key first.';return;}
  updateKey(key);
});
$('remove-key').addEventListener('click',()=>updateKey(''));
fetch('/api/status').then(response=>response.json()).then(data=>{connection(data.configured);if(keyReady)feedback('Record a memory to start.');}).catch(()=>connection(false));
controls();
