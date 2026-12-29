const $=id=>document.getElementById(id);
const token=location.pathname.split('/').pop();
const qs=new URLSearchParams(location.search);
const ERA_THEME_COLORS={twilight:'#101420','1940s':'#0f0f0f',afternoon:'#f5efe3'};
try{
  const savedEra=localStorage.getItem('virasat_era');
  const nextEra=(savedEra && Object.hasOwn(ERA_THEME_COLORS,savedEra))?savedEra:'afternoon';
  document.documentElement.dataset.era=nextEra;
  const themeMeta=document.querySelector('meta[name="theme-color"]');
  if(themeMeta)themeMeta.setAttribute('content',ERA_THEME_COLORS[nextEra]);
}catch{}
let recordedBlob=null,recordedUrl='',recorder=null,chunks=[];
let savedSpeaker='',savedAudience='private',interviewStep=1,lastAnswer='';
let activeReceiptUrl='',activeReplyId='',activeReceipt='';
function setInviteStep(step){
  document.querySelectorAll('.inv-step').forEach(el=>{
    const n=Number(el.dataset.istep);
    el.dataset.state=n<step?'done':n===step?'active':'';
  });
}

function blobToBase64(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=reject;
    reader.readAsDataURL(blob);
  });
}

function showReceipt({ replyId, receipt, manageLink, summary }){
  activeReplyId=replyId;activeReceipt=receipt;
  activeReceiptUrl=manageLink.startsWith('http')?manageLink:`${location.origin}${manageLink}`;
  $('receipt-summary').textContent=summary||'Save this private link if you ever want to return, review, or withdraw your reply.';
  $('receipt-link-text').textContent=activeReceiptUrl;
  $('receipt-panel').hidden=false;
  setInviteStep(3);
  $('receipt-withdraw').disabled=false;
  $('receipt-withdraw').textContent='Withdraw my reply';
  try{localStorage.setItem(`virasat_receipt_${token}`,JSON.stringify({replyId,receipt,manageLink:activeReceiptUrl}));}catch{}
}

async function loadManageReceipt(replyId, receipt){
  try{
    const res=await fetch(`/api/invite/${encodeURIComponent(token)}/reply/${encodeURIComponent(replyId)}?receipt=${encodeURIComponent(receipt)}`);
    if(!res.ok)throw new Error('This private receipt link is invalid or expired.');
    const info=await res.json();
    $('inv-title').textContent=info.question;
    $('inv-from').textContent=`Private receipt for ${info.speakerName} · asked by ${info.ownerName}`;
    $('inv-context').textContent=`Audience: ${info.audience}`;
    $('reply-form').hidden=true;
    $('interview-panel').hidden=true;
    showReceipt({
      replyId:info.id,receipt,
      manageLink:`/invite/${token}?manage=${encodeURIComponent(info.id)}&receipt=${encodeURIComponent(receipt)}`,
      summary:info.withdrawn
        ?'This reply has been withdrawn. Its text and audio are no longer available to the family.'
        :`Saved reply: “${info.text||'(Voice recording)'}”${info.hasAudio?' · audio attached':''}`,
    });
    if(info.withdrawn){
      $('receipt-withdraw').disabled=true;
      $('receipt-withdraw').textContent='Already withdrawn';
    }
  }catch(err){
    $('inv-title').textContent='Receipt unavailable';
    $('inv-from').textContent=err.message;
  }
}

async function load(){
  const manageId=qs.get('manage'), receipt=qs.get('receipt');
  if(manageId && receipt) return loadManageReceipt(manageId, receipt);
  try{
    const res=await fetch(`/api/invite/${encodeURIComponent(token)}`);
    if(!res.ok)throw new Error('This invitation link could not be found.');
    const inv=await res.json();
    $('inv-title').textContent=inv.question;
    $('inv-from').textContent=`Asked by ${inv.ownerName} · Reply without installing an app.`;
    $('inv-context').textContent=inv.context||'';
    // Default new replies to private-first ("Only me & sender") per virasat.md open question.
    const sorted=[...inv.audienceOptions].sort((a,b)=>(a.id==='private'?-1:b.id==='private'?1:0));
    $('reply-audience').replaceChildren(...sorted.map(opt=>new Option(opt.label,opt.id)));
    $('reply-audience').value='private';
    $('reply-form').hidden=false;
    setInviteStep(2);
    try{
      const saved=JSON.parse(localStorage.getItem(`virasat_receipt_${token}`)||'null');
      if(saved?.replyId && saved?.receipt){
        showReceipt({...saved,summary:'You sent an earlier reply from this browser. Open your private receipt link to review or withdraw it.'});
      }
    }catch{}
  }catch(err){
    $('inv-title').textContent='Invitation unavailable';
    $('inv-from').textContent=err.message;
  }
}

$('receipt-copy')?.addEventListener('click',async()=>{
  if(!activeReceiptUrl)return;
  try{await navigator.clipboard.writeText(activeReceiptUrl);$('receipt-status').textContent='Private receipt link copied.';}
  catch{$('receipt-status').textContent='Copy the link above manually.';}
});

$('receipt-withdraw')?.addEventListener('click',async()=>{
  if(!activeReplyId||!activeReceipt)return;
  $('receipt-withdraw').disabled=true;$('receipt-status').textContent='Withdrawing…';
  try{
    const res=await fetch(`/api/invite/${encodeURIComponent(token)}/reply/${encodeURIComponent(activeReplyId)}?receipt=${encodeURIComponent(activeReceipt)}`,{method:'DELETE'});
    if(!res.ok)throw new Error((await res.json().catch(()=>({}))).error||'Could not withdraw reply.');
    $('receipt-summary').textContent='Your reply has been withdrawn. Its text and audio are no longer visible or playable in the family museum.';
    $('receipt-withdraw').textContent='Withdrawn';
    $('receipt-status').textContent='Withdrawn successfully.';
  }catch(err){
    $('receipt-withdraw').disabled=false;
    $('receipt-status').textContent=err.message;
  }
});

$('reply-rec').addEventListener('click',async()=>{
  if(recorder){
    recorder.stop();
    $('reply-rec').textContent='Record voice reply (optional)';
    return;
  }
  if(typeof MediaRecorder==='undefined'||!navigator.mediaDevices?.getUserMedia){
    $('reply-status').textContent='Voice recording is unavailable in this browser. You can still type your reply below.';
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
      if(recordedUrl)URL.revokeObjectURL(recordedUrl);
      recordedUrl=URL.createObjectURL(recordedBlob);
      $('reply-audio').src=recordedUrl;
      $('reply-audio').hidden=false;
      $('reply-status').textContent='Voice reply attached. Add a note or click Send reply.';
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
  const submitBtn=$('reply-form').querySelector('button[type="submit"]');
  if(submitBtn)submitBtn.disabled=true;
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
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.error||'Could not send reply.');
    $('reply-form').hidden=true;
    if(data.receipt && data.manageLink && data.reply?.id){
      showReceipt({replyId:data.reply.id,receipt:data.receipt,manageLink:data.manageLink});
    }
    await offerFollowUp(lastAnswer);
  }catch(err){
    $('reply-status').textContent=err.message;
  }finally{
    if(submitBtn)submitBtn.disabled=false;
  }
});

$('interview-send').addEventListener('click',async()=>{
  const ans=$('interview-answer').value.trim();
  if(!ans){$('interview-status').textContent='Type a short answer or click Skip / Stop.';return;}
  const sendBtn=$('interview-send');
  sendBtn.disabled=true;
  $('interview-status').textContent='Saving your follow-up…';
  try{
    const res=await fetch(`/api/invite/${encodeURIComponent(token)}/reply`,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({speakerName:savedSpeaker,text:ans,audience:savedAudience}),
    });
    if(!res.ok){
      const err=await res.json().catch(()=>({}));
      $('interview-status').textContent=err.error||'Could not save answer.';
      return;
    }
    $('interview-answer').value='';
    $('interview-status').textContent='Follow-up saved with the same audience.';
    if(interviewStep>2){
      const p=document.createElement('p');
      p.className='cap-secret';
      p.textContent=`Thank you, ${savedSpeaker}! All of your answers are saved solely with the audience you chose. Keep your private receipt link above to withdraw at any time.`;
      $('interview-panel').replaceChildren(p);
    } else {
      await offerFollowUp(ans);
    }
  }catch{
    $('interview-status').textContent='Network error. Your answer is still in the box.';
  }finally{
    sendBtn.disabled=false;
  }
});

$('interview-skip').addEventListener('click',()=>offerFollowUp('Keep it brief and ask one different gentle detail.'));
$('interview-stop').addEventListener('click',()=>{
  $('interview-panel').innerHTML=`<p class="cap-secret">Thank you! Your saved replies remain private to the audience you chose. Keep your private receipt link above to withdraw at any time.</p>`;
});

load();
