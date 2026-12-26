const $=id=>document.getElementById(id);
const token=location.pathname.split('/').pop();
let recordedBlob=null,recorder=null,chunks=[];
let savedSpeaker='',savedAudience='family',interviewStep=1,lastAnswer='';

function blobToBase64(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=reject;
    reader.readAsDataURL(blob);
  });
}

async function load(){
  try{
    const res=await fetch(`/api/invite/${encodeURIComponent(token)}`);
    if(!res.ok)throw new Error('This invitation link could not be found.');
    const inv=await res.json();
    $('inv-title').textContent=inv.question;
    $('inv-from').textContent=`Asked by ${inv.ownerName} · Reply without installing an app.`;
    $('inv-context').textContent=inv.context||'';
    $('reply-audience').replaceChildren(...inv.audienceOptions.map(opt=>new Option(opt.label,opt.id)));
    $('reply-form').hidden=false;
  }catch(err){
    $('inv-title').textContent='Invitation unavailable';
    $('inv-from').textContent=err.message;
  }
}

$('reply-rec').addEventListener('click',async()=>{
  if(recorder){
    recorder.stop();
    $('reply-rec').textContent='Record voice reply (optional)';
    return;
  }
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    chunks=[];
    recorder=new MediaRecorder(stream);
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    recorder.onstop=()=>{
      stream.getTracks().forEach(t=>t.stop());
      recordedBlob=new Blob(chunks,{type:recorder.mimeType||'audio/webm'});
      $('reply-audio').src=URL.createObjectURL(recordedBlob);
      $('reply-audio').hidden=false;
      recorder=null;
    };
    recorder.start();
    $('reply-rec').textContent='Stop recording';
    $('reply-status').textContent='Recording your reply…';
  }catch{
    $('reply-status').textContent='Microphone unavailable. You can still type your reply below.';
  }
});

async function offerFollowUp(answer){
  $('interview-q').textContent='Thinking of one gentle follow-up question…';
  $('interview-panel').hidden=false;
  try{
    const r=await fetch(`/api/invite/${encodeURIComponent(token)}/interview`,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({answer,step:interviewStep}),
    });
    const d=await r.json();
    if(!r.ok)throw new Error(d.error);
    $('interview-q').textContent=d.followUp;
    interviewStep=d.step||interviewStep+1;
    if(d.done)$('interview-skip').hidden=true;
  }catch{
    $('interview-q').textContent='Is there one small detail—like a colour, sound, or person nearby—that stands out?';
  }
}

$('reply-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const text=$('reply-text').value.trim();
  if(!text&&!recordedBlob){$('reply-status').textContent='Please write or record a reply first.';return;}
  $('reply-status').textContent='Sending…';
  try{
    savedSpeaker=$('speaker').value.trim()||'Invited relative';
    savedAudience=$('reply-audience').value;
    lastAnswer=text||'Voice reply shared.';
    const payload={speakerName:savedSpeaker,text,audience:savedAudience};
    if(recordedBlob){
      payload.audioBase64=await blobToBase64(recordedBlob);
      payload.audioMime=recordedBlob.type||'audio/webm';
    }
    const res=await fetch(`/api/invite/${encodeURIComponent(token)}/reply`,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),
    });
    if(!res.ok)throw new Error((await res.json()).error||'Could not send reply.');
    $('reply-form').hidden=true;
    await offerFollowUp(lastAnswer);
  }catch(err){
    $('reply-status').textContent=err.message;
  }
});

$('interview-send').addEventListener('click',async()=>{
  const ans=$('interview-answer').value.trim();
  if(!ans){$('interview-status').textContent='Type a short answer or click Skip / Stop.';return;}
  $('interview-status').textContent='Saving your follow-up…';
  const res=await fetch(`/api/invite/${encodeURIComponent(token)}/reply`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({speakerName:savedSpeaker,text:ans,audience:savedAudience}),
  });
  if(!res.ok){$('interview-status').textContent='Could not save answer.';return;}
  $('interview-answer').value='';
  $('interview-status').textContent='Follow-up saved with the same audience.';
  if(interviewStep>2){
    $('interview-panel').innerHTML=`<p class="cap-secret">Thank you, ${savedSpeaker}! All of your answers are saved solely with the audience you chose.</p>`;
  } else {
    await offerFollowUp(ans);
  }
});

$('interview-skip').addEventListener('click',()=>offerFollowUp('Keep it brief and ask one different gentle detail.'));
$('interview-stop').addEventListener('click',()=>{
  $('interview-panel').innerHTML=`<p class="cap-secret">Thank you! Your saved replies remain private to the audience you chose.</p>`;
});

load();
