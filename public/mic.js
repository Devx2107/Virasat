function makeWav(chunks) {
  const length=chunks.reduce((total,buffer)=>total+buffer.byteLength,0);
  const header=new DataView(new ArrayBuffer(44));
  function code(offset,text){[...text].forEach((char,index)=>header.setUint8(offset+index,char.charCodeAt(0)));}
  code(0,'RIFF');header.setUint32(4,length+36,true);code(8,'WAVE');code(12,'fmt ');
  header.setUint32(16,16,true);header.setUint16(20,1,true);header.setUint16(22,1,true);
  header.setUint32(24,16000,true);header.setUint32(28,32000,true);
  header.setUint16(32,2,true);header.setUint16(34,16,true);
  code(36,'data');header.setUint32(40,length,true);
  return new Blob([header.buffer,...chunks],{type:'audio/wav'});
}

function micErrorMessage(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
    return 'Microphone access was denied. Allow mic access in your browser, or type your memory below.';
  }
  if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
    return 'No microphone was found. Connect one to record, or type your memory below.';
  }
  if (error?.name === 'NotReadableError') {
    return 'Your microphone is busy in another app. Close it and retry, or type below.';
  }
  return error?.message || 'Could not start recording. You can still type your memory below.';
}

export async function listen(callbacks) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Open Virasat on localhost in a desktop browser to record.');
  const context=new AudioContext();
  let stream,socket,node,source,stopped=false,finished=false,stopTimer,flushTimer,limit;
  const chunks=[];
  const finals=new Map();
  const segments=new Map();
  const startedAt=Date.now();
  let lastFinalSec=0;
  let partial='',partialIndex=-1;
  function current(){return [...finals.entries()].sort((a,b)=>a[0]-b[0]).map(([,text])=>text).join(' ');}
  function getSegments(){return [...segments.entries()].sort((a,b)=>a[0]-b[0]).map(([,seg])=>seg);}
  function cleanup(){
    clearTimeout(limit);clearTimeout(stopTimer);clearTimeout(flushTimer);
    source?.disconnect();node?.disconnect();stream?.getTracks().forEach(track=>track.stop());
    if(context.state!=='closed')context.close().catch(()=>{});
    if(socket&&socket.readyState<2) socket.close();
  }
  function finish(reason) {
    if(finished)return;
    finished=true;
    cleanup();
    const text=[current(),partial&&!finals.has(partialIndex)?partial:''].filter(Boolean).join(' ').trim();
    callbacks.finish(text,makeWav(chunks),reason,getSegments());
  }
  function stop(){
    if(stopped||finished)return;
    stopped=true;
    source?.disconnect();
    node.port.postMessage('flush');
    flushTimer=setTimeout(end,250);
  }
  function end(){
    clearTimeout(flushTimer);
    if(socket.readyState===WebSocket.OPEN){
      socket.send('end');
      stopTimer=setTimeout(()=>finish('Saaras did not finish in time. Review the draft.'),4500);
    }else finish('The connection closed. Review what was captured.');
  }
  try {
    await context.resume();
    stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true}});
    const track = stream.getAudioTracks()[0];
    if (track) track.addEventListener('ended', () => {
      if (!stopped && !finished) finish('Microphone disconnected mid-recording. Review what was captured.');
    }, { once: true });
    await context.audioWorklet.addModule('/pcm.js');
    socket = new WebSocket(location.origin.replace(/^http/,'ws')+'/api/listen');
    let failed='';
    await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(new Error('Saaras connection timed out.')),10000);
      function fail(message){clearTimeout(timeout);reject(new Error(message));}
      socket.addEventListener('error',()=>fail('Could not open the Saaras connection.'),{once:true});
      socket.addEventListener('close',()=>fail(failed||'Saaras closed the connection.'),{once:true});
      socket.addEventListener('message',event=>{
        if(finished)return;
        let data;
        try{data=JSON.parse(event.data);}catch{return;}
        if(data.event==='ready'){clearTimeout(timeout);resolve();}
        if(data.event==='transcript.partial'){
          partial=data.text??'';
          partialIndex=data.utterance_idx??finals.size;
          callbacks.partial([current(),partial].filter(Boolean).join(' '));
        }
        if(data.event==='transcript.final'){
          const index=data.utterance_idx??finals.size;
          const txt=(data.text??'').trim();
          const nowSec=Math.max(lastFinalSec+0.4,+(Math.max(0,(Date.now()-startedAt)/1000)).toFixed(2));
          finals.set(index,txt);
          if(txt){
            segments.set(index,{text:txt,startSec:+lastFinalSec.toFixed(2),endSec:nowSec});
            lastFinalSec=nowSec;
          }
          if(partialIndex<=index)partial='';
          callbacks.pause(current(),data.language,getSegments());
        }
        if(data.event==='session.end')finish();
        if(data.event==='bridge.error'||data.event==='error'&&data.is_fatal){
          failed=data.message||'Saaras reported an error.';
          fail(failed);
          if(node)finish(failed);
        }
      });
    });
    socket.addEventListener('close',()=>finish(stopped?undefined:'The live connection closed. Review the recorded draft.'),{once:true});
    node=new AudioWorkletNode(context,'pcm-capture',{outputChannelCount:[1]});
    node.port.onmessage=event=>{
      if(event.data==='flushed'){end();return;}
      chunks.push(event.data);
      if(socket.readyState===WebSocket.OPEN)socket.send(event.data);
    };
    source=context.createMediaStreamSource(stream);
    source.connect(node);
    node.connect(context.destination); // The worklet writes silence to its output.
    limit=setTimeout(stop,60000);
    return {stop};
  }catch(error) {
    finished=true;
    cleanup();
    throw new Error(micErrorMessage(error));
  }
}
