const $=id=>document.getElementById(id);
const token=location.pathname.split('/').pop();
let recordedBlob=null,recorder=null,chunks=[];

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

$('reply-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const text=$('reply-text').value.trim();
  if(!text&&!recordedBlob){$('reply-status').textContent='Please write or record a reply first.';return;}
  $('reply-status').textContent='Sending…';
  try{
    const payload={
      speakerName:$('speaker').value.trim()||'Invited relative',
      text,
      audience:$('reply-audience').value,
    };
    if(recordedBlob){
      payload.audioBase64=await blobToBase64(recordedBlob);
      payload.audioMime=recordedBlob.type||'audio/webm';
    }
    const res=await fetch(`/api/invite/${encodeURIComponent(token)}/reply`,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),
    });
    if(!res.ok)throw new Error((await res.json()).error||'Could not send reply.');
    $('reply-form').innerHTML=`<p class="cap-secret">Thank you! Your reply has been shared only with the audience you selected.</p>`;
  }catch(err){
    $('reply-status').textContent=err.message;
  }
});

load();
