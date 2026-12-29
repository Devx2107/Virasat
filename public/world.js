import {catalog,colors} from './model.js';
import {drawCustomSprite} from './pixel-art.js';
import {drawWorldCharacter,getSelectedCharacter} from './characters.js';

export const WIDTH = 400;
export const HEIGHT = 272;
const olive = ['#273f34','#3e5840','#596e45','#75834f','#99a25d'];

function block(ctx,x,y,w,h,fill) {
  ctx.fillStyle=fill;
  ctx.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h));
}

function shape(ctx,points,fill) {
  ctx.beginPath();
  points.forEach(([x,y],i) => i ? ctx.lineTo(Math.round(x),Math.round(y)) : ctx.moveTo(Math.round(x),Math.round(y)));
  ctx.closePath();
  ctx.fillStyle=fill;
  ctx.fill();
}

function ring(ctx,x,y,r,color) {
  ctx.strokeStyle=color;
  ctx.beginPath();
  ctx.ellipse(Math.round(x),Math.round(y),r,r*.39,0,0,Math.PI*2);
  ctx.stroke();
}

function oval(ctx,x,y,rx,ry,fill) {
  ctx.fillStyle=fill;
  ctx.beginPath();
  ctx.ellipse(Math.round(x),Math.round(y),Math.max(1,rx),Math.max(1,ry),0,0,Math.PI*2);
  ctx.fill();
}

function shadow(ctx,x,y,width) {
  ctx.globalAlpha *= .28;
  shape(ctx,[[x-width,y],[x-width+5,y-4],[x+width-4,y-4],[x+width+6,y],[x+width-4,y+4],[x-width+3,y+4]],'#534932');
  ctx.globalAlpha /= .28;
}

function noise(seed) {
  let n=seed;
  return () => {
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    return n/4294967296;
  };
}

function tree(ctx,x,y,neem=false,scale=1) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(scale,scale);
  shadow(ctx,7,1,29);
  shape(ctx,[[-7,1],[-3,-5],[-3,-30],[-13,-43],[-10,-46],[-1,-36],[4,-48],[9,-48],[4,-29],[4,-4],[11,1],[6,3],[-1,2]],'#4d3e2c');
  block(ctx,-2,-31,3,29,'#93634a');
  const blobs=[[-23,-43,21],[-12,-62,19],[8,-63,18],[25,-45,17],[0,-44,24],[-30,-57,11],[22,-65,11]];
  const rnd=noise(neem?27:67);
  const palette=neem?['#253f36','#3a563f','#516d4c','#6e8452','#8f9a5a']:olive;
  for(let layer=0;layer<4;layer++) {
    for(const [cx,cy,r] of blobs) {
      const s=r-layer*3;
      if(s<3)continue;
      const dx=cx-layer*2,dy=cy-layer*3;
      shape(ctx,[[dx-s,dy+4],[dx-s+2,dy-s*.55],[dx-s*.55,dy-s*.55],[dx-s*.55,dy-s*.82],[dx+s*.25,dy-s*.82],[dx+s*.25,dy-s*.62],[dx+s*.76,dy-s*.62],[dx+s*.76,dy-s*.25],[dx+s,dy-s*.25],[dx+s,dy+s*.35],[dx+s*.52,dy+s*.35],[dx+s*.52,dy+s*.65],[dx-s*.43,dy+s*.65],[dx-s*.43,dy+s*.48],[dx-s,dy+s*.48]],palette[layer]);
    }
  }
  for(let i=0;i<54;i++) {
    let tx=(rnd()-.5)*73,ty=-40-rnd()*33;
    if((tx/40)**2+((ty+54)/23)**2<1) block(ctx,tx,ty,2+rnd()*4,1+rnd()*2,palette[3+((rnd()>.45)?1:0)]);
  }
  if(!neem) for(const [fx,fy] of [[-27,-47],[18,-38],[31,-47],[-10,-38],[8,-57]]) {
    block(ctx,fx,fy,3,4,'#db9c54'); block(ctx,fx,fy,2,2,'#e9be67');
  }
  ctx.restore();
}

function planter(ctx,x,y,size=1) {
  ctx.save(); ctx.translate(x,y); ctx.scale(size,size);
  shadow(ctx,2,0,7);
  shape(ctx,[[-6,-8],[6,-8],[4,0],[-4,0]],'#965941');
  block(ctx,-7,-9,14,2,'#c47e59');
  block(ctx,-1,-18,2,10,'#485b39');
  shape(ctx,[[-1,-11],[-9,-15],[-10,-20],[-6,-20],[-1,-16],[3,-22],[8,-22],[7,-17],[1,-12]],'#586f45');
  block(ctx,3,-21,3,2,'#91a15f'); block(ctx,-9,-19,3,2,'#819455');
  ctx.restore();
}

function drawHouse(ctx) {
  shape(ctx,[[67,124],[170,150],[339,124],[339,76],[62,78]],'#927651');
  block(ctx,80,53,244,50,'#bb9767');
  block(ctx,82,53,239,41,'#dbc095');
  block(ctx,81,90,243,11,'#b39b73');
  block(ctx,88,57,226,3,'#e2caa2');
  shape(ctx,[[54,48],[83,17],[319,17],[349,46],[331,60],[69,60]],'#663c39');
  for(let row=0;row<9;row++) {
    const y=19+row*4, left=84-row*3,right=318+row*3;
    block(ctx,left,y,right-left,4,['#9d5849','#ad6650','#a6624d'][row%3]);
    for(let x=left+3;x<right-3;x+=9) {
      block(ctx,x,y,5,1,'#c47b58'); block(ctx,x+5,y+1,1,3,'#784139');
    }
  }
  block(ctx,69,54,264,4,'#653d38');
  block(ctx,73,59,258,3,'#a97d53');
  block(ctx,170,62,61,35,'#ad8e64');
  for(const x of [104,268]) {
    block(ctx,x,66,30,23,'#876748');
    block(ctx,x+2,67,26,18,'#47655f');
    for(let i=4;i<27;i+=6)block(ctx,x+i,68,1,17,'#6f8c75');
    block(ctx,x+1,76,28,2,'#314d48');
    block(ctx,x-2,87,34,3,'#e0ae7a');
  }
  block(ctx,179,61,44,41,'#7f6249');
  block(ctx,182,64,38,37,'#36534d');
  block(ctx,184,65,16,33,'#55766b'); block(ctx,202,65,16,33,'#537268');
  for(const x of [186,204]) {block(ctx,x,69,11,12,'#46665e'); block(ctx,x,85,11,10,'#46665e');}
  block(ctx,197,82,2,2,'#e9be72'); block(ctx,204,82,2,2,'#e9be72');
  block(ctx,171,102,61,4,'#8f7554'); block(ctx,172,106,60,3,'#e0be8a');
  block(ctx,164,111,76,4,'#9d7c54'); block(ctx,164,109,76,2,'#eac796');
  const rnd=noise(52);
  for(let i=0;i<40;i++) {
    const x=83+rnd()*236,y=59+rnd()*35;
    if((x<102 || x>136&&x<175 || x>232&&x<265 || x>300)&&rnd()>.2) block(ctx,x,y,2+rnd()*6,1,'#c4aa83');
  }
  planter(ctx,157,104,1.12); planter(ctx,243,104,.95);
}

function isDiscoParty() {
  return typeof document !== 'undefined' && Boolean(document.body?.classList?.contains('is-disco-party'));
}
const DISCO_COLORS = ['#ff6ad5', '#57f0ff', '#ffd85b', '#7eff9b', '#b88cff'];

function drawTwinkleLights(ctx,t) {
  // Warm marigold fairy-light garland draped along the veranda eaves (cycles neon in disco party!)
  const disco = isDiscoParty();
  const points=[[74,58],[94,63],[116,60],[138,64],[160,60],[182,63],[204,60],[226,63],[248,60],[270,64],[292,60],[314,63],[332,58]];
  ctx.save();
  ctx.strokeStyle='#3f3554';
  ctx.lineWidth=1;
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.stroke();
  for(const [i,[x,y]] of points.entries()){
    const pulse=t?0.65+0.35*Math.sin(t/(disco?180:520)+i*1.1):0.9;
    const bulbColor=disco?DISCO_COLORS[(i+Math.floor((t||0)/240))%DISCO_COLORS.length]:(i%2===0?'#ffd87a':'#ffaa3b');
    ctx.globalAlpha=(disco?0.52:0.28)*pulse;
    ctx.fillStyle=disco?bulbColor:'#ffbd4a';
    ctx.beginPath();ctx.arc(x,y+1,disco?7:5,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=1;
    block(ctx,x-1,y,2,2,bulbColor);
  }
  ctx.restore();
}

function drawFireflies(ctx,t,scene) {
  if(!t)return;
  const disco=isDiscoParty();
  const seeds=scene==='courtyard'?14:scene==='lahore'?10:8;
  ctx.save();
  for(let i=0;i<seeds;i++){
    const bx=42+((i*97)%316);
    const by=96+((i*53)%132);
    const fx=bx+Math.sin(t/(disco?580:1400+i*130)+i*2.1)*(disco?18:12);
    const fy=by+Math.cos(t/(disco?520:1100+i*95)+i*1.4)*(disco?11:7);
    const glow=0.25+0.75*Math.max(0,Math.sin(t/(disco?220:620+i*85)+i*3.7));
    const col=disco?DISCO_COLORS[(i+Math.floor(t/260))%DISCO_COLORS.length]:'#fff3c4';
    ctx.globalAlpha=glow*(disco?0.48:0.32);
    ctx.fillStyle=disco?col:'#ffd269';
    ctx.beginPath();ctx.arc(fx,fy,disco?6:4.5,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=glow;
    ctx.fillStyle=col;
    ctx.fillRect(Math.round(fx),Math.round(fy),disco?3:2,disco?3:2);
  }
  ctx.restore();
}

function drawTwilightWash(ctx,kind='courtyard') {
  // Subtle slate-dusk twilight wash that keeps the pixel-art courtyard crisp and vivid
  const sky=ctx.createLinearGradient(0,0,0,HEIGHT);
  if(kind==='courtyard'){
    sky.addColorStop(0,'rgba(22,30,62,0.26)');
    sky.addColorStop(0.45,'rgba(32,38,76,0.10)');
    sky.addColorStop(1,'rgba(16,20,42,0.24)');
  } else if(kind==='station'){
    sky.addColorStop(0,'rgba(20,26,58,0.34)');
    sky.addColorStop(0.5,'rgba(38,34,70,0.14)');
    sky.addColorStop(1,'rgba(14,18,38,0.28)');
  } else {
    sky.addColorStop(0,'rgba(28,22,54,0.24)');
    sky.addColorStop(0.55,'rgba(44,32,62,0.10)');
    sky.addColorStop(1,'rgba(16,18,40,0.26)');
  }
  ctx.fillStyle=sky;
  ctx.fillRect(0,0,WIDTH,HEIGHT);

  // Warm lantern-lit window glow pools on the courtyard house
  if(kind==='courtyard'){
    for(const [wx,wy,wr] of [[119,77,26],[283,77,26],[201,82,32]]){
      const g=ctx.createRadialGradient(wx,wy,3,wx,wy,wr);
      g.addColorStop(0,'rgba(255,196,86,0.34)');
      g.addColorStop(1,'rgba(255,152,54,0)');
      ctx.fillStyle=g;
      ctx.fillRect(wx-wr,wy-wr,wr*2,wr*2);
    }
    // Warm amber glow around well lantern reflection
    const wg=ctx.createRadialGradient(324,151,2,324,151,26);
    wg.addColorStop(0,'rgba(105,220,210,0.20)');
    wg.addColorStop(1,'rgba(105,220,210,0)');
    ctx.fillStyle=wg;ctx.fillRect(298,125,52,52);
  } else if(kind==='station'){
    for(const lx of [46,246]){
      const g=ctx.createRadialGradient(lx,87,2,lx,87,42);
      g.addColorStop(0,'rgba(255,198,92,0.46)');
      g.addColorStop(1,'rgba(255,152,54,0)');
      ctx.fillStyle=g;ctx.fillRect(lx-42,45,84,84);
    }
  } else if(kind==='lahore'){
    const g=ctx.createRadialGradient(200,82,4,200,82,78);
    g.addColorStop(0,'rgba(255,192,84,0.34)');
    g.addColorStop(1,'rgba(255,140,48,0)');
    ctx.fillStyle=g;ctx.fillRect(122,4,156,156);
    for(const gx of [71,329]){
      const gg=ctx.createRadialGradient(gx,106,3,gx,106,42);
      gg.addColorStop(0,'rgba(255,204,108,0.40)');
      gg.addColorStop(1,'rgba(255,148,54,0)');
      ctx.fillStyle=gg;ctx.fillRect(gx-42,64,84,84);
    }
  }
}

function drawBonfire(ctx,x,y,t) {
  ctx.save();
  ctx.translate(Math.round(x),Math.round(y));
  // Soft warm glow ring
  const flicker=t?Math.sin(t/190)*2:0;
  ctx.globalAlpha=0.20+(t?Math.sin(t/260)*0.04:0);
  ctx.fillStyle='#ffbe63';
  ctx.beginPath();
  ctx.ellipse(0,-1,20+flicker*.6,9+flicker*.3,0,0,Math.PI*2);
  ctx.fill();
  ctx.globalAlpha=1;
  // Stone ring
  for(const [sx,sy] of [[-7,2],[-3,4],[3,4],[7,2],[-6,-2],[6,-2]]){
    block(ctx,sx-2,sy-1,4,3,'#776b59');
    block(ctx,sx-1,sy-1,2,1,'#a3947a');
  }
  // Crossed logs
  block(ctx,-6,-1,12,2,'#5e3e28');
  block(ctx,-4,1,8,2,'#4a301f');
  // Animated flame
  const h=t?Math.round(Math.sin(t/140)*2):0;
  shape(ctx,[[-5,-1],[-2,-8-h],[0,-11-h],[2,-8-h],[5,-1]],'#d96b3b');
  shape(ctx,[[-3,-1],[0,-7-h],[3,-1]],'#f0a94c');
  block(ctx,-1,-3,2,2,'#ffe496');
  // Rainbow confetti sparks shooting from bonfire during Disco Party mode!
  if(t && isDiscoParty()){
    for(let i=0;i<6;i++){
      const life=((t/42+i*13)%32)/32;
      const sx=Math.sin(t/200+i*2.2)*(3+life*14);
      const sy=-8-life*24;
      ctx.globalAlpha=1-life;
      ctx.fillStyle=DISCO_COLORS[(i+Math.floor(t/220))%DISCO_COLORS.length];
      ctx.fillRect(Math.round(sx),Math.round(sy),2,2);
    }
    ctx.globalAlpha=1;
  }
  ctx.restore();
}

function handPump(ctx,x,y) {
  ctx.save();
  ctx.translate(Math.round(x),Math.round(y));
  shadow(ctx,2,2,10);
  // Concrete drainage apron
  shape(ctx,[[-10,-3],[10,-3],[12,5],[-12,5]],'#9e8e74');
  shape(ctx,[[-7,-2],[7,-2],[8,3],[-8,3]],'#7c7361');
  block(ctx,-5,0,10,2,'#537470');
  // Cast-iron pump body & spout
  block(ctx,-2,-15,4,15,'#3d4a46');
  block(ctx,-3,-16,6,3,'#52625b');
  block(ctx,2,-10,5,2,'#495853');
  block(ctx,5,-8,1,3,'#8bb1aa');
  // Handle lever
  shape(ctx,[[-2,-14],[-10,-19],[-9,-21],[-1,-16]],'#52625b');
  block(ctx,-11,-20,3,2,'#9b634b');
  // Small steel bucket
  block(ctx,4,-4,5,5,'#8d9891');
  block(ctx,4,-4,5,1,'#b5bfb6');
  ctx.restore();
}

function drawClothesline(ctx,t) {
  // Anchored along the sunlit right side beside the veranda and courtyard wall
  const x1=258,y1=92,x2=342,y2=100;
  ctx.save();
  ctx.strokeStyle='#6e5b44';
  ctx.lineWidth=1;
  ctx.beginPath();
  ctx.moveTo(x1,y1);
  ctx.quadraticCurveTo((x1+x2)/2,y1+11,x2,y2);
  ctx.stroke();
  const sway=Math.sin(t/1200)*1.5;
  const items=[
    {x:274,y:98,w:10,h:12,fill:'#d79678',trim:'#c1755c'},
    {x:292,y:101,w:11,h:14,fill:'#6c9290',trim:'#8fb3aa'},
    {x:312,y:102,w:9,h:11,fill:'#e3cb99',trim:'#c9ac74'},
  ];
  for(const [i,c] of items.entries()){
    const dx=Math.round(sway*(i%2===0?1:.7));
    shape(ctx,[[c.x,c.y],[c.x+c.w,c.y],[c.x+c.w+dx,c.y+c.h],[c.x+dx,c.y+c.h]],c.fill);
    block(ctx,c.x+1,c.y+c.h-2,c.w-2,2,c.trim);
    block(ctx,c.x+2,c.y-1,1,2,'#7c563a');
    block(ctx,c.x+c.w-3,c.y-1,1,2,'#7c563a');
  }
  ctx.restore();
}

function drawTag(ctx,text,x,y,accent='#f6d8a5',border='#8b8064') {
  ctx.save();
  ctx.font='bold 8px "Segoe UI",system-ui,sans-serif';
  const label=text.length>18?text.slice(0,17)+'…':text;
  const width=Math.ceil(ctx.measureText(label).width)+10;
  const height=13;
  const left=Math.max(4,Math.min(WIDTH-width-4,Math.round(x-width/2)));
  const top=Math.max(4,Math.min(HEIGHT-height-4,Math.round(y-height)));
  ctx.fillStyle='#1f2821eb';
  ctx.fillRect(left,top,width,height);
  ctx.strokeStyle=border;
  ctx.lineWidth=1;
  ctx.strokeRect(left+.5,top+.5,width-1,height-1);
  ctx.fillStyle=accent;
  ctx.textBaseline='middle';
  ctx.fillText(label,left+5,top+height/2+0.5);
  ctx.restore();
}

function drawGround(ctx) {
  block(ctx,0,0,WIDTH,HEIGHT,'#5f6744');
  shape(ctx,[[19,66],[380,59],[390,235],[351,265],[45,258],[22,228]],'#ad8c5f');
  shape(ctx,[[32,83],[365,80],[370,224],[344,247],[55,243],[36,224]],'#bf9f72');
  shape(ctx,[[39,93],[360,93],[360,222],[330,239],[67,234],[44,221]],'#c8aa7c');
  const rnd=noise(11);
  for(let i=0;i<1600;i++){
    const x=rnd()*400,y=rnd()*272;
    const inside=x>47&&x<351&&y>98&&y<234;
    const fill=inside?['#bfa175','#c1a577','#ddba86','#c09f70']:['#7b794d','#ad8b58','#59633d','#8b8453'];
    block(ctx,x,y,2+rnd()*5,1+(rnd()>.75),fill[Math.floor(rnd()*4)]);
  }
  for(let y=116;y<228;y+=12){
    for(let x=52+(y%24===8?7:0);x<353;x+=17){
      if(rnd()<.18)continue;
      block(ctx,x,y,13,1,'#bda074');
      block(ctx,x+12,y-5,1,5,'#bda074');
    }
  }
  // Courtyard walls and the open gate.
  for(const [x,y,w,h] of [[24,71,13,157],[364,66,13,162],[30,222,265,15],[342,222,32,15]]) {
    block(ctx,x,y,w,h,'#a78256'); block(ctx,x,y,w,4,'#d6b281');
    block(ctx,x,y+4,w,2,'#bd9565'); block(ctx,x,y+h-3,w,3,'#88674d');
  }
  for(const x of [293,340]) {
    block(ctx,x,210,9,28,'#ac885b'); block(ctx,x-1,208,11,4,'#e3bd83');
    block(ctx,x+2,216,2,21,'#c8a674');
  }
  for(let x=39;x<291;x+=12)block(ctx,x,226,8,1,'#d0a875');
  shape(ctx,[[302,234],[339,234],[351,271],[296,271]],'#c0a173');
  for(let i=0;i<9;i++)block(ctx,307+rnd()*31,239+rnd()*31,5,1,'#ac8b61');
  // Subtle warm stone path from veranda to courtyard and gate.
  for(const [px,py,pw] of [[194,117,18],[195,129,16],[196,141,15],[197,153,16],[198,165,15],[200,177,15],[224,185,17],[244,193,17],[266,199,18],[290,206,22]]) {
    block(ctx,px,py,pw,7,'#d7b98c');
    block(ctx,px+1,py+1,pw-2,2,'#e4caa0');
  }
  tree(ctx,23,130,true,.68);tree(ctx,387,128,true,.85);
  tree(ctx,28,217,true,.57);tree(ctx,389,220,false,.58);
  drawHouse(ctx);
  for(const [x,y,s] of [[49,111,.9],[57,124,.7],[344,112,1],[353,122,.75],[45,207,.8],[278,217,.9],[82,212,.7]]) planter(ctx,x,y,s);
  // Hand pump near the veranda
  handPump(ctx,72,132);
  // Stone well with a turquoise inset.
  const wx=324,wy=151;
  shadow(ctx,wx+5,wy+8,17);
  shape(ctx,[[wx-17,wy-6],[wx-10,wy-12],[wx+10,wy-12],[wx+17,wy-6],[wx+16,wy+6],[wx+9,wy+10],[wx-10,wy+10],[wx-17,wy+6]],'#8e775f');
  shape(ctx,[[wx-17,wy-6],[wx-10,wy-12],[wx+10,wy-12],[wx+17,wy-6],[wx+10,wy+1],[wx-10,wy+1]],'#d0b18a');
  shape(ctx,[[wx-12,wy-6],[wx-7,wy-9],[wx+7,wy-9],[wx+12,wy-6],[wx+6,wy-2],[wx-7,wy-2]],'#456560');
  block(ctx,wx-4,wy-5,9,1,'#77978a');
  block(ctx,wx-12,wy+3,23,1,'#ae9370');
  // Tulsi platform by the veranda.
  block(ctx,56,166,18,5,'#b08159');block(ctx,60,162,10,4,'#c89f69');planter(ctx,65,163,.84);
  drawTwilightWash(ctx,'courtyard');
}

function object(ctx,item,t,revealAge=Infinity) {
  const {x,y,kind}=item;
  const tint=colors[item.color];
  ctx.save();ctx.translate(Math.round(x),Math.round(y));
  if(kind==='mango'||kind==='neem')tree(ctx,0,0,kind==='neem',kind==='neem'?.93:1);
  else if(kind==='charpai'){
    shadow(ctx,0,1,16);
    for(const px of [-14,12]) {block(ctx,px,-9,3,11,'#624933');block(ctx,px,-2,2,3,'#bd8c58');}
    shape(ctx,[[-15,-13],[11,-13],[16,-6],[-11,-6]],'#5d4435');
    shape(ctx,[[-13,-12],[10,-12],[13,-7],[-10,-7]],tint||'#bf945d');
    for(let i=-11;i<12;i+=3)block(ctx,i,-11,1,4,'#d7b88a');
    block(ctx,-11,-8,24,1,'#e1bc87'); block(ctx,-11,-5,26,2,'#80553e');
  } else if(kind==='bicycle') {
    shadow(ctx,1,1,16);
    for(const cx of [-11,11]) {
      shape(ctx,[[cx-6,-9],[cx-3,-12],[cx+3,-12],[cx+6,-9],[cx+6,-4],[cx+3,-1],[cx-3,-1],[cx-6,-4]],'#413b34');
      shape(ctx,[[cx-4,-8],[cx-2,-10],[cx+2,-10],[cx+4,-8],[cx+4,-5],[cx+2,-3],[cx-2,-3],[cx-4,-5]],'#bda681');
      block(ctx,cx,-10,1,7,'#e8cda4');block(ctx,cx-4,-6,8,1,'#d7bc95');
    }
    ctx.strokeStyle=tint||'#699292';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-11,-6);ctx.lineTo(-5,-15);ctx.lineTo(3,-6);ctx.lineTo(7,-15);ctx.lineTo(-5,-13);ctx.lineTo(-11,-6);ctx.lineTo(3,-6);ctx.moveTo(11,-6);ctx.lineTo(6,-18);ctx.stroke();
    block(ctx,5,-20,7,2,'#524435');block(ctx,-8,-17,7,2,'#524435');block(ctx,2,-6,3,3,'#6f614a');
  } else if(kind==='matka'){
    shadow(ctx,0,0,7);
    shape(ctx,[[-4,-13],[4,-13],[3,-10],[6,-7],[6,-3],[3,0],[-3,0],[-6,-3],[-6,-7],[-3,-10]],tint||'#a65e45');
    block(ctx,-4,-13,8,2,'#e1a06a');block(ctx,-4,-7,2,4,'#d18758');
  } else if(kind==='swing'){
    // Move once on reveal, then settle softly to rest.
    const damping=revealAge<2600?Math.max(0,1-revealAge/2600):0;
    const shift=damping?Math.round(Math.sin(revealAge/220)*4*damping):0;
    shadow(ctx,shift,1,11);
    block(ctx,-9+shift,-26,1,24,'#caa574');block(ctx,8+shift,-26,1,24,'#caa574');
    block(ctx,-10+shift,-4,20,4,tint||'#7097a4');block(ctx,-7+shift,-3,13,1,'#b2d4c7');
  } else if(kind==='lantern'){
    shadow(ctx,0,0,5);
    const flicker=t?Math.sin(t/280)*.08:0;
    ctx.globalAlpha*=(.3+flicker);
    shape(ctx,[[-8,-6],[0,-13],[8,-6],[0,1]],'#f7ce74');
    ctx.globalAlpha/=(.3+flicker);
    block(ctx,-4,-10,8,9,'#644c37');block(ctx,-2,-8,4,5,tint||'#f0be63');block(ctx,-3,-12,6,2,'#7c6148');
  } else {
    shadow(ctx,0,0,7);
    if(item.customSprite && drawCustomSprite(ctx,item.customSprite,0,0,1.5)){
      // Custom accepted pixel-art heirloom sprite
    } else {
      shape(ctx,[[0,-15],[6,-9],[0,-3],[-6,-9]],'#655c4b');
      block(ctx,-1,-12,2,5,'#ead09b');
    }
  }
  if(item.age==='old'&&['charpai','bicycle','matka'].includes(kind)) {
    block(ctx,-4,-6,2,1,'#927457');block(ctx,2,-8,1,1,'#a7875f');
  }
  ctx.restore();
}

function avatar(ctx,x,y,t,moving,facing,shirt='#607e72',label='') {
  const disco=isDiscoParty()&&t;
  const bounce=disco?Math.round(Math.abs(Math.sin(t/210))*4):0;
  const step=moving&&Math.sin(t/78)>.1?2:(disco&&Math.sin(t/210)>0?1:0);
  const armWave=disco?Math.round(Math.sin(t/180+x*0.1)*4):0;
  shadow(ctx,x+1,y,8);
  const by=y-bounce;
  block(ctx,x-4,by-8,4,7-step,'#414a4c');
  block(ctx,x+1,by-8,4,5+step,'#424e52');
  block(ctx,x-5,by-2-step,5,2,'#34332e');block(ctx,x+1,by-2+step,5,2,'#34332e');
  block(ctx,x-6,by-17,12,10,'#344c4a');block(ctx,x-5,by-16,10,9,shirt);
  block(ctx,x-7,by-15+step-armWave,3,6,'#a8664a');block(ctx,x+5,by-15-step+armWave,3,6,'#b67854');
  block(ctx,x-4,by-26,8,10,'#564034');block(ctx,x-3,by-24,7,7,'#be8863');
  block(ctx,x-4,by-26,8,3,'#403632');block(ctx,x-5,by-25,2,5,'#493932');
  if(facing!=='up')block(ctx,x+(facing==='left'?-3:2),by-21,1,1,'#42372f');
  else block(ctx,x-4,by-25,8,7,'#493932');
  block(ctx,x-4,by-16,3,3,'#b7a078');
  if(label) drawTag(ctx,label,x,by-29,disco?DISCO_COLORS[Math.floor(t/260)%DISCO_COLORS.length]:'#f3e6c7',disco?'#1b1428':'#8b8064');
}

function drawStation(ctx) {
  // Ground & grassy embankments
  block(ctx,0,0,WIDTH,HEIGHT,'#535d40');
  shape(ctx,[[0,58],[400,58],[400,192],[0,192]],'#bda178');
  // Cobblestone platform
  for(let y=102;y<188;y+=12){
    for(let x=0;x<WIDTH;x+=18){
      block(ctx,x,y,16,10,(x+y)%36===0?'#c6aa80':'#c1a479');
      block(ctx,x,y+10,16,1,'#a68b65');
    }
  }
  // Platform safety edge
  block(ctx,0,186,WIDTH,6,'#d9be92');
  block(ctx,0,190,WIDTH,3,'#8e7657');
  // Gravel rail bed & steel tracks
  block(ctx,0,193,WIDTH,48,'#6c6252');
  for(let x=6;x<WIDTH;x+=12) block(ctx,x,198,6,26,'#4b3d30');
  block(ctx,0,202,WIDTH,3,'#9ea4a0');
  block(ctx,0,217,WIDTH,3,'#9ea4a0');
  // Brick station shelter
  block(ctx,92,38,216,66,'#9e5c4a');
  block(ctx,82,28,236,14,'#5e3b35');
  block(ctx,90,40,220,4,'#c47c62');
  // Arched doors & ticket window
  for(const x of [118,184,250]){
    block(ctx,x,58,34,46,'#3d4f49');
    block(ctx,x+4,62,26,42,'#506b61');
    block(ctx,x-2,55,38,4,'#d9bc8e');
  }
  // Hanging railway signboard (golden mustard like classic Indian stations)
  block(ctx,148,14,104,22,'#d9ae55');
  block(ctx,150,16,100,18,'#e5be6a');
  ctx.fillStyle='#2b261b';
  ctx.font='bold 9px "Segoe UI",system-ui,sans-serif';
  ctx.textAlign='center';
  ctx.fillText('STATION · PLATFORM 1',200,28);
  ctx.textAlign='left';
  // Vintage train carriage resting at right side of platform
  block(ctx,268,162,130,36,'#3d5a4f');
  block(ctx,268,158,130,5,'#2f443c');
  block(ctx,268,182,130,4,'#d9b468');
  for(const wx of [282,306,330,354]){
    block(ctx,wx,168,16,11,'#ebd298');
    block(ctx,wx+1,169,14,9,'#5f7d74');
  }
  // Iron bench & lamp posts
  block(ctx,64,132,36,4,'#5a4a3a');
  block(ctx,64,136,4,8,'#3a3c39');block(ctx,96,136,4,8,'#3a3c39');
  for(const lx of [46,246]){
    block(ctx,lx,88,3,68,'#3c443f');
    block(ctx,lx-4,84,11,6,'#f0c46b');
  }
  // Warm path back to home at left
  shape(ctx,[[10,122],[44,122],[44,174],[10,174]],'#d8be92');
  // Dusk twilight wash with warm lamp halos
  drawTwilightWash(ctx,'station');
}

function drawLahore(ctx) {
  // Old market lane & imagined fabric shop facade
  block(ctx,0,0,WIDTH,HEIGHT,'#6c5b46');
  // Warm sandstone bazaar courtyard / lane
  for(let y=126;y<240;y+=12){
    for(let x=0;x<WIDTH;x+=18){
      block(ctx,x,y,16,10,(x+y)%36===0?'#c9a67a':'#be9a6e');
      block(ctx,x,y+10,16,1,'#a1805b');
    }
  }
  // Surrounding old brick & limewash facades
  block(ctx,0,18,400,110,'#9e7b56');
  block(ctx,22,26,356,98,'#c8a173');
  // Ornamental roof parapet & scalloped arches
  for(let x=22;x<378;x+=20){
    block(ctx,x,18,14,8,'#d9b88c');
    block(ctx,x+4,26,6,4,'#875b44');
  }
  // Main fabric shop storefront (center)
  block(ctx,124,42,152,86,'#7c533c');
  block(ctx,134,54,132,74,'#3e322a');
  // Rolled fabric bolts on wooden shelves (indigo, crimson, saffron, cream)
  const bolts=[
    ['#4f7680',142,64],['#a6594c',164,64],['#c99c52',186,64],['#62858a',208,64],['#d7c199',230,64],
    ['#547f8c',142,84],['#7e8f66',164,84],['#b5715c',186,84],['#4c6e85',208,84],['#d4aa62',230,84],
  ];
  for(const [col,bx,by] of bolts){
    block(ctx,bx,by,18,10,col);
    block(ctx,bx+1,by+1,16,2,'#ffffff33');
    block(ctx,bx,by+10,18,2,'#5e4635');
  }
  // Low shop counter & woven carpet outside
  block(ctx,136,108,128,16,'#8d6042');
  block(ctx,138,106,124,3,'#c49464');
  block(ctx,160,126,80,18,'#9d5044');
  block(ctx,166,130,68,10,'#d4a664');
  // Painted awning
  for(let x=122;x<278;x+=16){
    shape(ctx,[[x,42],[x+16,42],[x+14,56],[x-2,56]],((x/16)%2===0)?'#496f75':'#d7b887');
  }
  // Signboard above shop (note: street address unknown)
  block(ctx,146,26,108,15,'#2e4747');
  ctx.fillStyle='#f3dfb0';
  ctx.font='bold 8px "Segoe UI",system-ui,sans-serif';
  ctx.textAlign='center';
  ctx.fillText('FABRIC SHOP',200,36);
  ctx.textAlign='left';
  // Functional left & right bazaar gates (Courtyard & Rasoi)
  for(const [gx,label] of [[40,'COURTYARD'],[298,'RASOI']]){
    const cx=gx+31;
    // Wooden lintel signboard above gate
    block(ctx,gx+2,53,58,12,'#2e4747');
    ctx.fillStyle='#f5e0b0';
    ctx.font='bold 6px "Segoe UI",system-ui,sans-serif';
    ctx.textAlign='center';
    ctx.fillText(label,cx,61);
    ctx.textAlign='left';
    // Stone/timber arch frame
    block(ctx,gx,68,62,60,'#a67c56');
    block(ctx,gx+2,66,58,3,'#d9b88c');
    // Open dark doorway with warm amber interior light
    const dg=ctx.createLinearGradient(0,78,0,128);
    dg.addColorStop(0,'#463326');
    dg.addColorStop(0.55,'#755033');
    dg.addColorStop(1,'#c28a4f');
    ctx.fillStyle=dg;
    ctx.fillRect(gx+8,78,46,50);
    // Open double wooden door leaves tucked inside frame
    block(ctx,gx+8,78,7,50,'#63432c');
    block(ctx,gx+9,84,5,14,'#4d3320');
    block(ctx,gx+9,104,5,14,'#4d3320');
    block(ctx,gx+47,78,7,50,'#63432c');
    block(ctx,gx+48,84,5,14,'#4d3320');
    block(ctx,gx+48,104,5,14,'#4d3320');
    // Stone threshold step
    block(ctx,gx+6,125,50,4,'#d9be94');
    // Hanging brass gate lantern
    block(ctx,cx-1,78,2,5,'#3d2c22');
    block(ctx,cx-3,83,6,5,'#ffd479');
    block(ctx,cx-2,84,4,3,'#fff0ba');
  }
  // Warm bazaar twilight glow
  drawTwilightWash(ctx,'lahore');
}

function drawTerrace(ctx) {
  // Evening sky horizon
  const sky=ctx.createLinearGradient(0,0,0,104);
  sky.addColorStop(0,'#2e335c');sky.addColorStop(0.55,'#5e496e');sky.addColorStop(1,'#c78868');
  ctx.fillStyle=sky;ctx.fillRect(0,0,WIDTH,104);
  // Distant neighbourhood rooftop silhouettes & water tank
  for(const [rx,rw,rh] of [[0,54,32],[48,66,44],[108,42,26],[146,72,38],[212,52,28],[260,76,46],[332,68,36]]){
    block(ctx,rx,104-rh,rw,rh,'#2c2740');
    if(rx%3===0) block(ctx,rx+12,104-rh+8,4,4,'#ffcb69');
  }
  block(ctx,286,44,32,20,'#39344d');
  block(ctx,292,64,4,10,'#282338');block(ctx,308,64,4,10,'#282338');
  block(ctx,284,42,36,3,'#4a4462');
  // Sandstone parapet wall
  block(ctx,0,100,WIDTH,18,'#b5936a');
  block(ctx,0,98,WIDTH,4,'#d9bc92');
  for(let x=12;x<WIDTH;x+=28) block(ctx,x,104,16,9,'#9f7c56');
  // Terracotta rooftop floor tiles (warm grout base first)
  block(ctx,0,118,WIDTH,HEIGHT-118,'#966048');
  for(let y=118;y<HEIGHT;y+=12){
    for(let x=0;x<WIDTH;x+=16){
      block(ctx,x,y,15,11,((x/16)+(y/12))%2===0?'#b87c5d':'#ad7256');
    }
  }
  // Low stairhead room (mumty) on left
  block(ctx,16,58,64,62,'#c9ab80');
  block(ctx,12,54,72,6,'#8d5a48');
  block(ctx,34,76,26,44,'#4d3c34');
  block(ctx,36,78,22,40,'#635045');
  block(ctx,53,97,2,2,'#e6be72');
  // Corner woven rug & cushions
  block(ctx,258,154,84,42,'#7a4649');
  block(ctx,264,160,72,30,'#a66353');
  block(ctx,268,164,64,22,'#c99c62');
  block(ctx,274,162,18,8,'#e5c994');
  block(ctx,308,162,18,8,'#547980');
  // Potted terrace plants along parapet
  for(const px of [104,148,226,348]) planter(ctx,px,120,0.88);
  drawTwilightWash(ctx,'soft');
}

function drawKitchen(ctx) {
  // Warm plaster upper wall
  block(ctx,0,0,WIDTH,124,'#d9c39f');
  block(ctx,0,0,WIDTH,14,'#a37f5a');
  // Lower ceramic backsplash band (soft grout base first)
  block(ctx,0,82,WIDTH,42,'#8fa69b');
  for(let y=82;y<124;y+=10){
    for(let x=0;x<WIDTH;x+=10){
      block(ctx,x,y,9,9,((x+y)/10)%2===0?'#c7d4cb':'#9eb8ad');
    }
  }
  // Arched kitchen window showing twilight sky
  block(ctx,156,28,88,58,'#785942');
  block(ctx,162,34,76,46,'#2d395c');
  block(ctx,162,62,76,18,'#4f5b78');
  for(const gx of [186,212]) block(ctx,gx,34,2,46,'#8d6d50');
  block(ctx,162,56,76,2,'#8d6d50');
  block(ctx,152,82,96,5,'#a8815c');
  // Wooden spice shelves (left & right)
  for(const [sx,sy] of [[24,42],[24,68],[282,42],[282,68]]){
    block(ctx,sx,sy,92,4,'#7a5136');
    block(ctx,sx,sy+4,92,2,'#4d311f');
  }
  // Steel dabbas & brass jars
  const jars=[[32,30,'#c9a252'],[46,32,'#b8c2cc'],[60,28,'#9ea9b5'],[76,32,'#c97b52'],[92,30,'#d4b468'],
              [290,30,'#b8c2cc'],[306,28,'#c9a252'],[322,32,'#9ea9b5'],[338,30,'#b86d54'],[354,32,'#d4b468']];
  for(const [jx,jy,jc] of jars){block(ctx,jx,jy,11,12,jc);block(ctx,jx+1,jy,9,2,'#ffffff44');}
  // Hanging copper pots beneath right shelf
  for(const px of [298,324,350]){
    block(ctx,px,74,1,8,'#4a372a');
    oval(ctx,px,86,7,6,'#b86d46');
    oval(ctx,px-2,84,2,2,'#e6a67c');
  }
  // Kitchen floor mosaic (warm grout base first)
  block(ctx,0,124,WIDTH,HEIGHT-124,'#9c7f62');
  for(let y=124;y<HEIGHT;y+=14){
    for(let x=0;x<WIDTH;x+=16){
      block(ctx,x,y,15,13,((x/16)+(y/14))%2===0?'#c4a784':'#b08e6e');
    }
  }
  // Long stone counter on left + clay chulha hearth
  block(ctx,20,118,128,28,'#8f745c');
  block(ctx,18,114,132,6,'#d9c5a8');
  // Earthen chulha
  block(ctx,46,104,34,12,'#b06b4c');
  block(ctx,54,108,18,8,'#2e1c14');
  // Cooking pot on chulha
  oval(ctx,63,100,12,5,'#c9a45c');
  block(ctx,52,96,22,4,'#a68342');
  // Low wooden chauki / dining mat on right
  block(ctx,258,158,92,40,'#8c5e3c');
  block(ctx,262,162,84,32,'#b07d52');
  oval(ctx,284,178,8,5,'#ccd4db');oval(ctx,320,178,8,5,'#ccd4db');
  block(ctx,298,172,8,8,'#d4a652');
  drawTwilightWash(ctx,'soft');
}

function drawGhat(ctx) {
  // Calm twilight sky
  const sky=ctx.createLinearGradient(0,0,0,92);
  sky.addColorStop(0,'#20294d');sky.addColorStop(0.6,'#4d466e');sky.addColorStop(1,'#c48d72');
  ctx.fillStyle=sky;ctx.fillRect(0,0,WIDTH,92);
  // Distant temple spire & bank silhouette
  block(ctx,0,76,WIDTH,18,'#2a2a42');
  shape(ctx,[[68,78],[80,44],[92,78]],'#362e4a');
  block(ctx,78,38,4,8,'#e0b464');
  shape(ctx,[[106,78],[114,56],[122,78]],'#362e4a');
  shape(ctx,[[294,78],[308,40],[322,78]],'#362e4a');
  block(ctx,306,34,4,8,'#e0b464');
  // River water band (lower half of horizon before ghat steps)
  const water=ctx.createLinearGradient(0,92,0,158);
  water.addColorStop(0,'#2f566b');water.addColorStop(0.5,'#26485e');water.addColorStop(1,'#1e3b52');
  ctx.fillStyle=water;ctx.fillRect(0,92,WIDTH,66);
  // Subtle reflected golden sky shimmer
  for(let y=96;y<144;y+=6){
    block(ctx,160+((y*7)%40),y,48+((y*3)%36),2,'#e0ad6e33');
  }
  // Timber mooring bollard on top ghat step (live boat renders in frame loop)
  block(ctx,308,149,5,10,'#5c3e2b');
  block(ctx,307,148,7,2,'#8c6244');
  // Stepped sandstone ghat descending from foreground up to the river
  const stepColors=['#c9a67d','#bf9b72','#b59068','#ab855f','#9f7a56'];
  for(let i=0;i<5;i++){
    const sy=156+i*12;
    block(ctx,0,sy,WIDTH,11,stepColors[i]);
    block(ctx,0,sy+10,WIDTH,2,'#7d5f42');
  }
  block(ctx,0,216,WIDTH,HEIGHT-216,'#d1b28a');
  // Tall stone lamp pillars (deepstambh) on left & right
  for(const lx of [58,342]){
    block(ctx,lx-8,142,16,38,'#9c7a56');
    block(ctx,lx-11,138,22,5,'#c9a67d');
    block(ctx,lx-5,112,10,26,'#b59068');
    oval(ctx,lx,110,6,3,'#ffd278');
  }
  // Lower landing rug & marigold basket
  block(ctx,148,188,68,20,'#9e4b45');
  block(ctx,154,192,56,12,'#d4a25e');
  oval(ctx,118,198,8,5,'#f09c24');
  // Warm glow pools right over the two stone lamp pillars
  for(const lx of [58,342]){
    const g=ctx.createRadialGradient(lx,110,2,lx,110,36);
    g.addColorStop(0,'rgba(255,204,102,0.42)');g.addColorStop(1,'rgba(255,152,54,0)');
    ctx.fillStyle=g;ctx.fillRect(lx-36,74,72,72);
  }
  drawTwilightWash(ctx,'soft');
}

function drawVeranda(ctx) {
  // Warm ivory living-room wall
  block(ctx,0,0,WIDTH,116,'#e3d2b4');
  block(ctx,0,104,WIDTH,12,'#9c7a54');
  block(ctx,0,0,WIDTH,14,'#7a5a3f');
  // Central arched doorway
  block(ctx,168,40,64,76,'#6e4f38');
  shape(ctx,[[172,116],[172,56],[184,44],[216,44],[228,56],[228,116]],'#39544e');
  block(ctx,198,44,4,72,'#6e4f38');
  // Framed sepia family portraits on the gallery wall
  for(const [fx,fy,fw,fh] of [[56,42,30,36],[98,48,26,30],[276,42,32,38],[320,48,26,30]]){
    block(ctx,fx,fy,fw,fh,'#5c3e2b');
    block(ctx,fx+3,fy+3,fw-6,fh-6,'#d9c39f');
    oval(ctx,fx+fw/2,fy+fh/2-4,4,5,'#7a634f');
    block(ctx,fx+fw/2-6,fy+fh/2+2,12,7,'#5c4a3c');
  }
  // Classic checkered terrazzo floor (warm grout base first)
  block(ctx,0,116,WIDTH,HEIGHT-116,'#8d8a7a');
  for(let y=116;y<HEIGHT;y+=16){
    for(let x=0;x<WIDTH;x+=16){
      block(ctx,x,y,15,15,((x/16)+(y/16))%2===0?'#d9c9ad':'#5b7573');
    }
  }
  // Woven heritage central rug
  block(ctx,118,148,164,58,'#8c443e');
  block(ctx,126,156,148,42,'#b8634f');
  block(ctx,134,164,132,26,'#d4a96a');
  // Wooden diwan with bolsters along the back-left wall
  block(ctx,32,120,108,26,'#6e4730');
  block(ctx,36,114,100,12,'#f2e4c7');
  oval(ctx,44,116,8,6,'#c95d46');oval(ctx,128,116,8,6,'#c95d46');
  block(ctx,36,126,100,6,'#a34a3e');
  // Brass standing lamp & side table on right
  block(ctx,334,76,4,54,'#c99c4c');
  shape(ctx,[[324,78],[348,78],[342,64],[330,64]],'#f5d996');
  oval(ctx,336,130,10,4,'#a67e3b');
  block(ctx,284,122,34,20,'#7a5136');
  planter(ctx,268,122,0.85);
  // Warm glow pool right on the brass standing lamp
  const lg=ctx.createRadialGradient(336,72,3,336,72,44);
  lg.addColorStop(0,'rgba(255,214,122,0.38)');lg.addColorStop(1,'rgba(255,168,64,0)');
  ctx.fillStyle=lg;ctx.fillRect(292,28,88,88);
  drawTwilightWash(ctx,'soft');
}

function drawOrchard(ctx) {
  // Golden-dusk orchard horizon
  const sky=ctx.createLinearGradient(0,0,0,76);
  sky.addColorStop(0,'#2c385e');sky.addColorStop(0.55,'#6b5878');sky.addColorStop(1,'#e0a46e');
  ctx.fillStyle=sky;ctx.fillRect(0,0,WIDTH,76);
  // Distant rolling orchard hills
  shape(ctx,[[0,76],[70,56],[160,70],[260,52],[350,68],[400,58],[400,88],[0,88]],'#415c46');
  // Lush layered orchard grass
  block(ctx,0,76,WIDTH,HEIGHT-76,'#5c7849');
  const rnd=noise(88);
  for(let i=0;i<180;i++){
    block(ctx,rnd()*WIDTH,80+rnd()*(HEIGHT-84),3+rnd()*5,2,i%2===0?'#6e8c54':'#4c663d');
  }
  // Winding warm dirt footpath
  shape(ctx,[[172,HEIGHT],[184,180],[194,132],[204,76],[214,76],[214,132],[232,180],[248,HEIGHT]],'#b8966b');
  shape(ctx,[[184,HEIGHT],[192,180],[200,132],[208,76],[212,76],[208,132],[222,180],[232,HEIGHT]],'#cca97c');
  // Wooden rail fence along top edge
  block(ctx,0,90,WIDTH,3,'#7a5a3a');
  block(ctx,0,98,WIDTH,3,'#6b4e32');
  for(let x=12;x<WIDTH;x+=36) block(ctx,x,84,5,24,'#593f28');
  // Mango orchard trees flanking the path (with subtle golden mangoes!)
  for(const [tx,ty,sc] of [[68,128,1.0],[132,118,0.88],[278,118,0.9],[336,130,1.0],[52,208,0.92],[348,208,0.92]]){
    oval(ctx,tx,ty+6,18*sc,6*sc,'#364d2c');
    block(ctx,tx-3,ty-22*sc,6,28*sc,'#694a31');
    oval(ctx,tx,ty-30*sc,22*sc,16*sc,'#466b3c');
    oval(ctx,tx-6*sc,ty-34*sc,14*sc,10*sc,'#5a8248');
    oval(ctx,tx+8*sc,ty-30*sc,12*sc,9*sc,'#678f50');
    block(ctx,tx-8*sc,ty-28*sc,3,3,'#e6b347');
    block(ctx,tx+6*sc,ty-32*sc,3,3,'#e6b347');
  }
  // Low stone well edge on right clearing
  oval(ctx,296,176,18,9,'#6f7e8a');
  oval(ctx,296,174,12,5,'#355c6e');
  drawTwilightWash(ctx,'soft');
}

export function drawCourtyardPreview(canvas, item) {
  const ctx = canvas.getContext('2d');
  drawGround(ctx);
  ctx.globalAlpha = 0.7;
  object(ctx, item, 0);
  ctx.globalAlpha = 1;
  ring(ctx, item.x, item.y, 12, '#fff3b0');
  drawTag(ctx, item.label, item.x, item.y - Math.min(48, catalog[item.kind].height) - 4, '#ffe5a5', '#e2bb78');
}

function drawGhatBoat(ctx,boat,now,chosenChar,discoOn,showHint,isReduced){
  const bob=isReduced||!now?0:Math.sin(now/640)*1.3;
  const bx=Math.round(boat.x);
  const by=Math.round(boat.y+bob);
  const dir=boat.dir<0?-1:1;

  // Mooring rope to bollard when docked right beside the landing post
  if(!boat.riding && Math.abs(boat.x-290)<22){
    ctx.save();
    ctx.strokeStyle='#a88662';
    ctx.lineWidth=1;
    ctx.beginPath();
    ctx.moveTo(bx+20,by+2);
    ctx.quadraticCurveTo(bx+24,by+14,310,151);
    ctx.stroke();
    ctx.restore();
  }

  // Animated water V-wake & soft oar splashes while riding and moving
  if(boat.riding && boat.moving && !isReduced){
    ctx.save();
    const sternX=bx-dir*30;
    for(let i=0;i<3;i++){
      const p=((now/260)+i*0.33)%1;
      const wx=sternX-dir*(4+p*22);
      const spread=2+p*7;
      ctx.globalAlpha=(1-p)*0.55;
      block(ctx,wx,by+5-spread*0.4,5,1,'#d4f0fa');
      block(ctx,wx,by+8+spread*0.35,5,1,'#d4f0fa');
    }
    ctx.restore();
  }

  // Water reflection & hull shadow
  ctx.save();
  ctx.globalAlpha=0.38;
  oval(ctx,bx,by+10,33,5,'#0e2436');
  ctx.restore();

  // Back gunwale & dark interior bench
  shape(ctx,[[bx-34,by-2],[bx+34,by-2],[bx+28,by+3],[bx-28,by+3]],'#472c1e');
  block(ctx,bx-18,by-1,36,3,'#6b452e');

  // Seated chosen character inside the boat (clipped behind front hull!)
  if(boat.riding){
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx-24,by-48,48,50);
    ctx.clip();
    drawWorldCharacter(ctx,bx-dir*4,by+11,now,false,dir<0?'left':'right',chosenChar,'',discoOn,block,()=>{},drawTag);
    ctx.restore();
  }

  // Front curved wooden hull & teak trim
  shape(ctx,[[bx-36,by],[bx+36,by],[bx+25,by+10],[bx-25,by+10]],'#6e4630');
  shape(ctx,[[bx-34,by+2],[bx+34,by+2],[bx+28,by+6],[bx-28,by+6]],'#85573c');
  block(ctx,bx-33,by,66,2,'#ab7752');
  block(ctx,bx-22,by+8,44,2,'#442a1b');

  // Wooden oar (sweeps gently while sailing, rests on rim when moored)
  const sweep=boat.riding && boat.moving && !isReduced ? Math.sin(boat.oarT)*5 : 0;
  ctx.save();
  ctx.strokeStyle='#c99b6a';
  ctx.lineWidth=2;
  ctx.beginPath();
  ctx.moveTo(bx-dir*2,by+2);
  ctx.lineTo(bx-dir*14+sweep,by+12+(boat.riding&&boat.moving?Math.cos(boat.oarT)*2:0));
  ctx.stroke();
  ctx.fillStyle='#a8764a';
  ctx.fillRect(Math.round(bx-dir*16+sweep),Math.round(by+11),5,3);
  ctx.restore();

  // Bow lantern pole & warm golden glowing lantern
  const poleX=bx+dir*26;
  block(ctx,poleX,by-14,2,16,'#3f2b1e');
  block(ctx,poleX+(dir<0?-4:0),by-14,6,2,'#5e3e28');
  const lampX=poleX+(dir<0?-3:4);
  const lampY=by-10;
  ctx.save();
  const lg=ctx.createRadialGradient(lampX,lampY,1,lampX,lampY,22);
  lg.addColorStop(0,'rgba(255,216,120,0.62)');
  lg.addColorStop(1,'rgba(255,152,48,0)');
  ctx.fillStyle=lg;
  ctx.fillRect(lampX-22,lampY-22,44,44);
  ctx.restore();
  block(ctx,lampX-2,lampY-2,4,5,'#ffdc82');
  block(ctx,lampX-1,lampY-1,2,3,'#fff5c8');

  // Subtle interactive beacon when docked and player is nearby
  if(!boat.riding && showHint){
    ctx.save();
    ctx.strokeStyle='#ffe29c';
    ctx.globalAlpha=0.75+(isReduced?0:Math.sin(now/280)*0.22);
    ctx.beginPath();
    ctx.ellipse(bx,by+11,38,9,0,0,Math.PI*2);
    ctx.stroke();
    ctx.restore();
    drawTag(ctx,'Ride boat · E',bx,by-22,'#ffe5a5','#c99c4c');
  }
}

function drawMarigoldToran(ctx,now){
  ctx.save();
  const sway=now?Math.sin(now/680)*1.2:0;
  for(let i=0;i<=8;i++){
    const tx=172+i*8;
    const dip=Math.sin((i/8)*Math.PI)*5;
    const ty=Math.round(62+dip+(i%2===0?sway*0.4:0));
    block(ctx,tx-1,ty,3,4,i%2===0?'#48703e':'#5e8a4c');
    block(ctx,tx-1,ty+2,3,3,i%3===0?'#ff9824':'#ffd24c');
    if(i%4===0) block(ctx,tx,ty+5,2,3,'#e65a2a');
  }
  ctx.restore();
}

function drawSparrow(ctx,now){
  const cycle=now?(now/1800)%6:1;
  const x=Math.round(108+(cycle<3?cycle*8:(6-cycle)*8));
  const hop=now&&Math.sin(now/180)>0.65?-2:0;
  const peck=now&&cycle>2.6&&cycle<3.4?1:0;
  const dir=cycle<3?1:-1;
  const y=206+hop;
  ctx.save();
  ctx.globalAlpha=0.28;
  block(ctx,x-3,208,6,2,'#2d241c');
  ctx.globalAlpha=1;
  block(ctx,x-3,y-2,6,3,'#7d5b42');
  block(ctx,x-2,y-1,4,2,'#cbb392');
  block(ctx,x+(dir>0?2:-4),y-4+peck,3,3,'#5c3f2c');
  block(ctx,x+(dir>0?5:-5),y-3+peck,2,1,'#e6b347');
  block(ctx,x+(dir>0?-4:2),y-2,2,1,'#4d3422');
  ctx.restore();
}

function drawStationLife(ctx,now){
  if(!now) return;
  ctx.save();
  // Soft pulsing golden locomotive headlight cone
  const pulse=0.14+0.06*Math.sin(now/420);
  ctx.globalAlpha=pulse;
  ctx.fillStyle='#ffe29c';
  shape(ctx,[[278,122],[210,104],[210,144]],'#ffe29c');
  ctx.globalAlpha=1;

  // Passing vintage Indian Railways express train along foreground rail tracks (~18s cycle)
  const cycle=((now/1000)+14)%18;
  if(cycle<7.2){
    const tx=Math.round(-310+(cycle/7.2)*(WIDTH+620));
    const ty=194;
    // Soft locomotive headlight beam sweeping forward
    ctx.globalAlpha=0.22;
    shape(ctx,[[tx+290,ty+14],[tx+356,ty+2],[tx+356,ty+30]],'#ffe4a0');
    ctx.globalAlpha=1;
    // Three vintage cream-and-forest-green passenger carriages + engine
    for(let c=0;c<3;c++){
      const cx=tx+c*74;
      block(ctx,cx,ty,70,26,'#315249');
      block(ctx,cx-1,ty-2,72,4,'#223832');
      block(ctx,cx,ty+17,70,3,'#d9b468');
      block(ctx,cx,ty+25,70,3,'#1e2321');
      for(let wx=cx+8;wx<cx+60;wx+=15){
        block(ctx,wx,ty+6,10,8,'#ffdf94');
        block(ctx,wx+1,ty+7,8,6,'#fff4cb');
      }
      // Red tail lamp on rear carriage
      if(c===0){
        block(ctx,cx-2,ty+10,3,4,'#ff4a4a');
      }
      // Coupler link
      block(ctx,cx+70,ty+20,4,2,'#1e2321');
    }
    // Engine cab & dark smokestack
    const ex=tx+222;
    block(ctx,ex,ty-2,68,28,'#2a3b38');
    block(ctx,ex+44,ty-10,8,10,'#1f2927');
    block(ctx,ex+4,ty-4,24,26,'#9e4b45');
    block(ctx,ex+8,ty+2,16,9,'#ffe8a3');
    block(ctx,ex,ty+16,68,3,'#e0b454');
    block(ctx,ex+66,ty+8,4,6,'#fff4ba');
    // Drifting smoke puffs behind engine chimney
    for(let s=0;s<4;s++){
      const sp=((now/90)+s*0.25)%1;
      ctx.globalAlpha=(1-sp)*0.44;
      oval(ctx,ex+46-sp*34,ty-14-sp*16,4+sp*6,3+sp*3,'#eef2f7');
    }
    ctx.globalAlpha=1;
  }
  ctx.restore();
}

function drawShopLife(ctx,now){
  ctx.save();
  const cols=['#e05a47','#f2b749','#4c969b','#a86ea6','#5ea368'];
  const flutter=now?Math.sin(now/340)*1.4:0;
  // Festive bazaar bunting garland overhead across the shop lane
  for(let x=104;x<296;x+=12){
    const dip=Math.sin(((x-104)/192)*Math.PI)*7;
    const y=Math.round(44+dip);
    const sway=x%24===0?flutter:-flutter;
    shape(ctx,[[x,y],[x+9,y],[x+4.5+sway,y+7]],cols[Math.floor((x-104)/12)%cols.length]);
  }
  // Subtle shimmering glint across silk bolts & gramophone corner
  if(now){
    const idx=Math.floor(now/480)%10;
    const bx=142+(idx%5)*22;
    const by=64+Math.floor(idx/5)*20;
    ctx.globalAlpha=0.55;
    block(ctx,bx+4,by+2,4,2,'#fff8d6');
    block(ctx,bx+5,by+1,2,4,'#fff8d6');
  }
  ctx.restore();
}

function drawAtmosphere(ctx,now,era,visual){
  const isIndoor=visual==='kitchen'||visual==='veranda';
  const outdoor=!isIndoor;
  const isNightScene=visual==='ghat'||visual==='terrace';
  const isRaining=typeof window!=='undefined' && Boolean(window.__virasatRain);
  const isDiwali=typeof window!=='undefined' && Boolean(window.__virasatDiwali);
  // Sunbeams + pollen ONLY on clear, daytime outdoor scenes (never indoors, never at night/rain/Diwali)
  if(era==='afternoon' && outdoor && !isNightScene && !isRaining && !isDiwali){
    ctx.save();
    for(const [sx,sw,alpha] of [[68,42,0.09],[176,56,0.11],[292,38,0.08]]){
      ctx.fillStyle=`rgba(255,244,196,${alpha})`;
      shape(ctx,[[sx,0],[sx+sw,0],[sx+sw-48,HEIGHT],[sx-48,HEIGHT]],`rgba(255,242,190,${alpha})`);
    }
    if(now){
      for(let i=0;i<14;i++){
        const px=((i*59)+(now*0.012))%WIDTH;
        const py=((i*43)+Math.sin(now/900+i)*8+HEIGHT)%HEIGHT;
        ctx.globalAlpha=0.45+0.35*Math.sin(now/480+i);
        block(ctx,px,py,2,2,'#fff6cc');
      }
    }
    ctx.restore();
  }
  // 1940s vintage film dust motes & warm sepia edge flicker
  if(era==='1940s' && now){
    ctx.save();
    for(let i=0;i<10;i++){
      const mx=(i*73+Math.sin(now/1100+i)*24+WIDTH)%WIDTH;
      const my=(i*41+((now*0.018+i*19)%HEIGHT))%HEIGHT;
      ctx.globalAlpha=0.22+(i%3)*0.06;
      block(ctx,mx,my,1,i%4===0?3:1,'#f2dfb8');
    }
    ctx.restore();
  }
  // Occasional twilight shooting star across sky scenes
  if(era==='twilight' && outdoor && now && ['courtyard','ghat','terrace','station','orchard'].includes(visual)){
    const period=(now/1000)%9.5;
    if(period<0.65){
      const p=period/0.65;
      const sx=60+p*210;
      const sy=12+p*36;
      ctx.save();
      ctx.globalAlpha=(1-p)*0.85;
      ctx.strokeStyle='#fff4cc';
      ctx.lineWidth=1.5;
      ctx.beginPath();
      ctx.moveTo(sx,sy);
      ctx.lineTo(sx-22,sy-4);
      ctx.stroke();
      block(ctx,sx-1,sy-1,2,2,'#ffffff');
      ctx.restore();
    }
  }
  // Global Diwali / Festival Lantern Night toggle (window.__virasatDiwali)
  if(typeof window!=='undefined' && window.__virasatDiwali){
    ctx.save();
    // Subtle warm golden festive wash
    ctx.fillStyle='rgba(255,156,56,0.06)';
    ctx.fillRect(0,0,WIDTH,HEIGHT);
    // Flickering row of clay diyas lining each room's iconic ledge
    const diyaRow=visual==='courtyard'?[[92,99],[124,99],[156,99],[244,99],[276,99],[308,99]]
      :visual==='ghat'?[[88,155],[124,155],[160,155],[196,155],[232,155],[268,155]]
      :visual==='lahore'?[[140,106],[164,106],[188,106],[212,106],[236,106],[260,106]]
      :visual==='terrace'?[[32,98],[88,98],[144,98],[200,98],[256,98],[312,98],[368,98]]
      :visual==='station'?[[46,186],[98,186],[150,186],[202,186],[254,186]]
      :[[116,122],[168,122],[232,122],[284,122]];
    for(const [i,[dx,dy]] of diyaRow.entries()){
      const f=now?0.75+0.25*Math.sin(now/180+i*1.9):0.9;
      ctx.globalAlpha=0.38*f;
      ctx.fillStyle='#ffbd4a';
      ctx.beginPath();ctx.arc(dx,dy-2,7,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=1;
      block(ctx,dx-2,dy,4,2,'#b85c3e');
      block(ctx,dx-1,dy-2,2,2,'#ffe9a3');
    }
    // Warm glowing sky lanterns drifting upward on outdoor scenes
    if(outdoor && now){
      for(let i=0;i<6;i++){
        const p=((now/5500)+i*0.18)%1;
        const lx=48+i*58+Math.sin(now/900+i*2.1)*12;
        const ly=128-p*140;
        if(ly>-16 && ly<HEIGHT){
          ctx.globalAlpha=0.32*(1-p*0.4);
          ctx.fillStyle='#ffae42';
          ctx.beginPath();ctx.arc(lx,ly,9,0,Math.PI*2);ctx.fill();
          ctx.globalAlpha=0.92;
          block(ctx,lx-2,ly-3,5,6,'#ffbe54');
          block(ctx,lx-1,ly-1,3,3,'#fff3bd');
        }
      }
      // Soft distant pixel fireworks blooming behind skyline!
      const fwCols=[['#ffd85b','#ff9c2a'],['#ff6ad5','#fff0b8'],['#57f0ff','#ffe5a5'],['#7eff9b','#ffd85b']];
      for(let f=0;f<2;f++){
        const cyc=((now/1000)+f*2.2)%4.4;
        if(cyc<1.35){
          const p=cyc/1.35;
          const fx=f===0?116:286;
          const fy=f===0?38:32;
          const [c1,c2]=fwCols[(Math.floor(now/4400)+f)%fwCols.length];
          for(let s=0;s<10;s++){
            const ang=(s/10)*Math.PI*2;
            const r=p*22;
            ctx.globalAlpha=(1-p)*0.9;
            block(ctx,fx+Math.cos(ang)*r,fy+Math.sin(ang)*r,2,2,s%2===0?c1:c2);
          }
        }
      }
    }
    ctx.restore();
  }
  // Global Monsoon Rain toggle — 3-layer parallax monsoon with wind, mist, puddles, crown splashes & indoor window rain
  if(typeof window!=='undefined' && window.__virasatRain){
    ctx.save();
    if(!outdoor){
      // Cozy warm indoor ambiance with rain softly streaking down the Rasoi kitchen window!
      ctx.fillStyle='rgba(24,38,60,0.07)';
      ctx.fillRect(0,0,WIDTH,HEIGHT);
      if(visual==='kitchen' && now){
        ctx.save();
        ctx.beginPath();
        ctx.rect(162,34,76,46);
        ctx.clip();
        ctx.fillStyle='rgba(148,196,232,0.16)';
        ctx.fillRect(162,34,76,46);
        ctx.strokeStyle='rgba(220,242,255,0.62)';
        ctx.lineWidth=1;
        for(let i=0;i<14;i++){
          const rx=164+(((i*19)-(now*0.045))%80+80)%80;
          const ry=34+(((i*13)+(now*0.18))%52);
          ctx.beginPath();
          ctx.moveTo(rx,ry);
          ctx.lineTo(rx-2,ry+7);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    // Cool monsoon twilight atmosphere wash
    ctx.fillStyle='rgba(20,36,64,0.24)';
    ctx.fillRect(0,0,WIDTH,HEIGHT);

    // Subtle soft drifting low mist band near horizon / water
    const mistY=visual==='ghat'?86:124;
    const mist=ctx.createLinearGradient(0,mistY-24,0,mistY+36);
    mist.addColorStop(0,'rgba(182,212,238,0)');
    mist.addColorStop(0.5,'rgba(182,212,238,0.11)');
    mist.addColorStop(1,'rgba(182,212,238,0)');
    ctx.fillStyle=mist;
    ctx.fillRect(0,mistY-24,WIDTH,60);

    // Occasional gentle distant sheet lightning (~14s cycle, soft blue-white sky gleam)
    if(now){
      const lCyc=(now/1000)%14.5;
      const flash=(lCyc>0.1&&lCyc<0.24)?0.13:((lCyc>0.34&&lCyc<0.44)?0.08:0);
      if(flash){
        ctx.fillStyle=`rgba(218,238,255,${flash})`;
        ctx.fillRect(0,0,WIDTH,HEIGHT*0.58);
      }
    }

    // Shimmering rain puddles on outdoor stone floors (reflecting warm twilight sky)
    const puddles=visual==='courtyard'?[[162,196,18,5],[292,172,15,4],[96,204,13,3]]
      :visual==='lahore'?[[142,196,20,5],[258,182,16,4]]
      :visual==='station'?[[168,162,18,4],[228,170,13,3]]
      :visual==='terrace'?[[164,182,22,5],[228,158,14,4]]
      :visual==='orchard'?[[208,194,16,4]]
      :[];
    for(const [px,py,rx,ry] of puddles){
      ctx.fillStyle='rgba(156,198,228,0.22)';
      ctx.beginPath();ctx.ellipse(px,py,rx,ry,0,0,Math.PI*2);ctx.fill();
      if(now){
        ctx.strokeStyle='rgba(220,242,255,0.26)';
        ctx.lineWidth=1;
        ctx.beginPath();ctx.ellipse(px,py,rx*0.55,ry*0.55,0,0,Math.PI*2);ctx.stroke();
      }
    }

    if(now){
      // Gentle swaying monsoon breeze — streak slant strictly matches drop velocity (down-left)!
      const wind=-0.22-0.07*Math.sin(now/2600);
      const layers=[
        { count:34, speed:0.20, len:7,  width:1,   alpha:0.22, color:'#a9d2f2', seed:17 },
        { count:32, speed:0.32, len:12, width:1,   alpha:0.42, color:'#cceaff', seed:31 },
        { count:18, speed:0.46, len:19, width:1.4, alpha:0.56, color:'#eaf6ff', seed:53 },
      ];
      for(const L of layers){
        ctx.strokeStyle=L.color;
        ctx.lineWidth=L.width;
        ctx.globalAlpha=L.alpha;
        ctx.beginPath();
        for(let i=0;i<L.count;i++){
          const spanX=WIDTH+80;
          const spanY=HEIGHT+40;
          const x0=(i*L.seed*7.3)%spanX;
          const y0=(i*L.seed*11.7)%spanY;
          const rx=((x0+now*L.speed*wind)%spanX+spanX)%spanX-40;
          const ry=((y0+now*L.speed)%spanY)-20;
          ctx.moveTo(rx,ry);
          ctx.lineTo(rx+L.len*wind,ry+L.len);
        }
        ctx.stroke();
      }
      ctx.globalAlpha=1;

      // Double-ring splash ripples + tiny rising crown droplets where drops strike water or stone!
      const splashSpots=visual==='ghat'?14:(puddles.length?9:7);
      for(let i=0;i<splashSpots;i++){
        const period=380+(i%4)*75;
        const p=((now/period)+i*0.31)%1;
        let sx,sy;
        if(visual==='ghat'){
          sx=28+((i*73)%344);
          sy=96+(i%5)*11;
        } else if(puddles.length && i<puddles.length*2){
          const pd=puddles[i%puddles.length];
          sx=pd[0]+Math.sin(i*3.1)*(pd[2]*0.55);
          sy=pd[1]+Math.cos(i*2.3)*(pd[3]*0.35);
        } else {
          sx=36+((i*67)%328);
          sy=138+(i%5)*18;
        }
        // Expanding outer ripple ring
        ctx.globalAlpha=(1-p)*0.55;
        ctx.strokeStyle='#dcf3ff';
        ctx.lineWidth=1;
        ctx.beginPath();
        ctx.ellipse(sx,sy,1.5+p*7.5,0.8+p*2.6,0,0,Math.PI*2);
        ctx.stroke();
        // Crisp inner ripple echo
        if(p>0.22){
          const ip=(p-0.22)/0.78;
          ctx.globalAlpha=(1-ip)*0.34;
          ctx.beginPath();
          ctx.ellipse(sx,sy,0.8+ip*4.2,0.5+ip*1.6,0,0,Math.PI*2);
          ctx.stroke();
        }
        // Tiny upward crown splash droplets on initial impact!
        if(p<0.32){
          const cp=p/0.32;
          const dy=Math.sin(cp*Math.PI)*4.5;
          ctx.globalAlpha=(1-cp)*0.78;
          ctx.fillStyle='#eef9ff';
          ctx.fillRect(Math.round(sx-1-cp*3),Math.round(sy-dy),1,1);
          ctx.fillRect(Math.round(sx+1+cp*3),Math.round(sy-dy),1,1);
        }
      }
      ctx.globalAlpha=1;
    }
    ctx.restore();
  }
}

export function createWorld(canvas,readState,onReach,onNearby=()=>{},onMove=()=>{},onPortal=()=>{},isActive=()=>true) {
  const ctx=canvas.getContext('2d');
  const bgs={};
  for(const [name,draw] of [
    ['courtyard',drawGround],['station',drawStation],['lahore',drawLahore],
    ['terrace',drawTerrace],['kitchen',drawKitchen],['ghat',drawGhat],
    ['veranda',drawVeranda],['orchard',drawOrchard],
  ]){
    const c=document.createElement('canvas');c.width=WIDTH;c.height=HEIGHT;draw(c.getContext('2d'));bgs[name]=c;
  }
  const keys=new Set();
  const touchDir={x:0,y:0};
  let moveTarget=null;
  const boat={riding:false,x:290,y:128,dir:-1,oarT:0,autoCruise:false,moving:false,target:null};
  const resetBoat=()=>{boat.riding=false;boat.x=290;boat.y=128;boat.dir=-1;boat.oarT=0;boat.autoCruise=false;boat.moving=false;boat.target=null;};
  let activeVisual='courtyard';
  let activeScene='courtyard';
  let portalHandler=null;
  const footsteps=[];
  const DIYA_KEY='virasat_ghat_diyas';
  const DIYA_TTL_MS=30*60*1000;
  const DIYA_MAX=40;
  const customDiyas=(()=>{
    try{
      const raw=JSON.parse(sessionStorage.getItem(DIYA_KEY)||'[]');
      const nowMs=Date.now();
      return Array.isArray(raw)
        ? raw.filter(d=>d && Number.isFinite(d.x) && Number.isFinite(d.y) && Number.isFinite(d.bornAt) && Number.isFinite(d.phase) && (nowMs-d.bornAt)<DIYA_TTL_MS).slice(-DIYA_MAX)
        : [];
    }catch{return [];}
  })();
  const saveDiyas=()=>{
    try{sessionStorage.setItem(DIYA_KEY,JSON.stringify(customDiyas.slice(-DIYA_MAX)));}catch{}
  };
  const bellRings=[];
  const kettleSparks=[];
  let kettleWobble=0;
  let swingAngle=0;
  let swingVel=0;
  let lastStepAt=0;
  let bellAudioCtx=null;
  function ringAartiBell(bx,by,soundOff=false){
    while(bellRings.length>=14) bellRings.shift();
    bellRings.push({x:bx,y:by,r:4,life:1});
    bellRings.push({x:bx,y:by,r:1,life:0.85});
    if(soundOff) return;
    const AC=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext);
    if(!AC) return;
    try{
      if(!bellAudioCtx) bellAudioCtx=new AC();
      if(bellAudioCtx.state==='suspended') bellAudioCtx.resume().catch(()=>{});
      const t0=bellAudioCtx.currentTime;
      for(const [freq,gainV,dur] of [[528,0.10,1.45],[1056,0.04,0.95],[1584,0.02,0.55]]){
        const osc=bellAudioCtx.createOscillator();
        const g=bellAudioCtx.createGain();
        osc.type='sine';
        osc.frequency.setValueAtTime(freq,t0);
        g.gain.setValueAtTime(gainV,t0);
        g.gain.exponentialRampToValueAtTime(0.0008,t0+dur);
        osc.connect(g).connect(bellAudioCtx.destination);
        osc.start(t0);osc.stop(t0+dur+0.02);
      }
    }catch{}
  }
  function burstKitchenSteam(){
    kettleWobble=1;
    for(let i=0;i<14;i++){
      if(kettleSparks.length>=48) kettleSparks.shift();
      const a=-Math.PI*0.2-Math.random()*Math.PI*0.6;
      const sp=0.6+Math.random()*1.4;
      kettleSparks.push({x:63+(Math.random()-0.5)*10,y:92,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-0.4,life:1,isSteam:i%3!==0});
    }
  }
  const player={
    x:204,y:188,facing:'down',
    setDirection(dx=0,dy=0){
      touchDir.x=Math.max(-1,Math.min(1,Number(dx)||0));
      touchDir.y=Math.max(-1,Math.min(1,Number(dy)||0));
      if(touchDir.x||touchDir.y){moveTarget=null;boat.target=null;boat.autoCruise=false;}
    },
    stepTo(tx,ty){
      const sx=Number(tx), sy=Number(ty);
      if(!Number.isFinite(sx)||!Number.isFinite(sy)) return;
      if(boat.riding && activeVisual==='ghat'){
        if(sy>=154){player.toggleBoatRide();return;}
        boat.target={x:Math.max(102,Math.min(296,sx)),y:Math.max(104,Math.min(134,sy))};
        boat.autoCruise=false;
        return;
      }
      moveTarget={x:sx,y:sy};
    },
    isRidingBoat(){
      return Boolean(boat.riding && activeVisual==='ghat');
    },
    toggleBoatRide(){
      if(activeVisual!=='ghat') return false;
      if(boat.riding){
        boat.riding=false;
        boat.autoCruise=false;
        boat.moving=false;
        boat.target=null;
        boat.x=290;
        boat.y=128;
        boat.dir=-1;
        player.x=266;
        player.y=168;
        player.facing='down';
        onMove({scene:activeScene,x:Math.round(player.x),y:Math.round(player.y),facing:player.facing});
      } else {
        boat.riding=true;
        boat.autoCruise=true;
        boat.moving=true;
        boat.target=null;
        moveTarget=null;
        boat.dir=boat.x>200?-1:1;
        player.x=Math.round(boat.x);
        player.y=166;
        onMove({scene:activeScene,x:Math.round(player.x),y:Math.round(player.y),facing:'down'});
      }
      return boat.riding;
    },
    interactAt(tx,ty){
      const sx=Number(tx), sy=Number(ty);
      if(!Number.isFinite(sx)||!Number.isFinite(sy)) return false;
      if(activeVisual==='ghat'){
        if(!boat.riding && Math.abs(sx-boat.x)<42 && sy>=boat.y-24 && sy<=boat.y+22){
          player.toggleBoatRide();
          return true;
        }
        if(boat.riding){
          if(sy>=154){player.toggleBoatRide();return true;}
          boat.target={x:Math.max(102,Math.min(296,sx)),y:Math.max(104,Math.min(134,sy))};
          boat.autoCruise=false;
          return true;
        }
        // Click Brass Aarti Bell to chime & emit golden soundwave rings!
        if(Math.hypot(sx-236,sy-186)<24){
          ringAartiBell(236,184,Boolean(readState()?.soundOff));
          return false;
        }
        // Click open river water to float your own glowing clay diya (persists 30 min across visits)!
        if(sy>=94 && sy<=150 && sx>=46 && sx<=354){
          while(customDiyas.length>=DIYA_MAX) customDiyas.shift();
          customDiyas.push({x:Math.round(sx),y:Math.round(sy),bornAt:Date.now(),phase:Math.random()*Math.PI*2});
          saveDiyas();
          return true;
        }
      }
      if(activeVisual==='courtyard' && Math.hypot(sx-133,sy-164)<24){
        swingVel=0.14;
        return false;
      }
      if(activeVisual==='kitchen' && ((sx>=44 && sx<=88 && sy>=86 && sy<=124) || Math.hypot(sx-108,sy-148)<22)){
        burstKitchenSteam();
        return false;
      }
      if(activeScene==='lahore' && portalHandler){
        if(sx>=36 && sx<=106 && sy>=52 && sy<=136){
          portalHandler('courtyard');
          return true;
        }
        if(sx>=294 && sx<=364 && sy>=52 && sy<=136){
          portalHandler('right-gate');
          return true;
        }
      }
      return false;
    },
    setPortalHandler(fn){ portalHandler=typeof fn==='function'?fn:null; },
  };
  let last=0,lastScene='courtyard',lastSend=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Clouds sit over discovery zones per scene, keeping central paths clear.
  const sceneClouds={
    courtyard:[[98,163,24],[127,172,26],[106,192,22],[258,175,24],[283,189,26],[268,202,22],[349,189,14]],
    station:[[76,162,22],[334,118,22],[360,124,18]],
    lahore:[[82,168,26],[318,170,26]],
    terrace:[[118,156,22],[298,174,24],[182,196,20]],
    kitchen:[],
    ghat:[[108,182,22],[296,178,24]],
    veranda:[],
    orchard:[[116,162,24],[284,174,24],[200,204,20]],
  };
  const cloudClearTime=new Map();
  function render(time) {
    const state=readState();
    const scene=state.scene||'courtyard';
    if(scene!==lastScene){
      lastScene=scene;
      moveTarget=null;
      resetBoat();
      footsteps.length=0;
      bellRings.length=0;
      kettleSparks.length=0;
      cloudClearTime.clear();
      player.x=scene==='station'?60:scene==='lahore'?200:204;
      player.y=scene==='station'?154:scene==='lahore'?196:188;
      player.facing=scene==='station'?'right':'up';
    }
    const delta=Math.min(32,time-last||16);last=time;
    let dx=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'))+touchDir.x;
    let dy=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'))+touchDir.y;
    if(state.mode==='refine'){ dx=dy=0; moveTarget=null; boat.target=null; }
    const savedInScene=state.saved.filter(i=>(i.scene||'courtyard')===scene);
    const activeDest=(state.destinations||[]).find(d=>d.id===scene);
    const visual=activeDest?.layout||(['courtyard','station','lahore','terrace','kitchen','ghat','veranda','orchard'].includes(scene)?scene:'courtyard');
    activeVisual=visual;
    activeScene=scene;
    if(boat.riding && visual==='ghat'){
      if(dx||dy){
        boat.autoCruise=false;
        boat.target=null;
        const norm=Math.hypot(dx,dy),speed=.072*delta;
        boat.x=Math.max(102,Math.min(296,boat.x+dx*speed/norm));
        boat.y=Math.max(104,Math.min(134,boat.y+dy*speed*0.45/norm));
        if(dx) boat.dir=dx<0?-1:1;
        boat.moving=true;
        boat.oarT+=delta*0.008;
      } else if(boat.target){
        const mdx=boat.target.x-boat.x, mdy=boat.target.y-boat.y;
        const dist=Math.hypot(mdx,mdy);
        if(dist<4){boat.target=null;boat.moving=false;}
        else{
          const speed=.072*delta;
          boat.x=Math.max(102,Math.min(296,boat.x+(mdx/dist)*speed));
          boat.y=Math.max(104,Math.min(134,boat.y+(mdy/dist)*speed*0.65));
          if(Math.abs(mdx)>1) boat.dir=mdx<0?-1:1;
          boat.moving=true;
          boat.oarT+=delta*0.008;
        }
      } else if(boat.autoCruise && !(reduced||Boolean(state.reducedMotion))){
        boat.x+=boat.dir*0.036*delta;
        if(boat.x<=106){boat.x=106;boat.dir=1;}
        else if(boat.x>=292){boat.x=292;boat.dir=-1;}
        boat.moving=true;
        boat.oarT+=delta*0.006;
      } else {
        boat.moving=false;
      }
      player.x=boat.x;
      player.y=162;
    } else {
      if(dx||dy) moveTarget=null;
      else if(moveTarget){
        const mdx=moveTarget.x-player.x, mdy=moveTarget.y-player.y;
        if(Math.hypot(mdx,mdy)<5) moveTarget=null;
        else { dx=mdx; dy=mdy; }
      }
      if(dx||dy){
        player.facing=dx?(dx<0?'left':'right'):(dy<0?'up':'down');
        const norm=Math.hypot(dx,dy),speed=.082*delta;
        const staticBlockers=visual==='courtyard'?[[324,152,19],[64,162,12],[72,132,10]]:visual==='orchard'?[[296,176,20]]:[];
        const blocked=(x,y)=>[...staticBlockers,...savedInScene.filter(i=>i.revealed&&!i.offMap).map(i=>[i.x,i.y,Math.max(4,Math.round(catalog[i.kind].radius*.72))])].some(([cx,cy,r])=>Math.hypot(x-cx,y-cy)<r);
        const minX=visual==='courtyard'?47:20;
        const maxX=visual==='courtyard'?355:380;
        const minY=visual==='ghat'?158:visual==='kitchen'?134:visual==='veranda'?124:visual==='terrace'?124:visual==='lahore'?132:116;
        const maxY=visual==='station'?182:visual==='courtyard'?218:226;
        const nx=Math.max(minX,Math.min(maxX,player.x+dx*speed/norm));
        const ny=Math.max(minY,Math.min(maxY,player.y+dy*speed/norm));
        if(!blocked(nx,player.y))player.x=nx;
        if(!blocked(player.x,ny))player.y=ny;
        if((time-lastStepAt>115 || time<lastStepAt) && !(reduced||Boolean(state.reducedMotion))){
          lastStepAt=time;
          let hasGold=false;
          try{hasGold=localStorage.getItem('virasat_golden_dadi')==='true';}catch{}
          const kind=hasGold?'gold':(typeof window!=='undefined'&&window.__virasatRain?'rain':'dust');
          while(footsteps.length>=28) footsteps.shift();
          footsteps.push({x:player.x+(Math.random()-0.5)*5,y:player.y+1,life:1,kind});
        }
        if(time-lastSend>90){
          lastSend=time;
          onMove({scene,x:Math.round(player.x),y:Math.round(player.y),facing:player.facing});
        }
      }
    }
    ctx.drawImage(bgs[visual]||bgs.courtyard,0,0);
    const isReduced = reduced || Boolean(state.reducedMotion);
    const now=isReduced?0:time;
    if(visual==='courtyard') {
      // Dynamic veranda shutter color restored from accessible memory versions (e.g. blue vs green shutters)
      if(state.shutterColor && colors[state.shutterColor]){
        const sc=colors[state.shutterColor];
        ctx.save();
        ctx.globalAlpha=0.58;
        for(const wx of [104,268]){
          block(ctx,wx+2,67,26,18,sc);
          for(let i=4;i<27;i+=6)block(ctx,wx+i,68,1,17,'#2c3546');
          block(ctx,wx+1,76,28,2,'#1e2636');
        }
        ctx.restore();
      }
      drawTwinkleLights(ctx,now);
      drawMarigoldToran(ctx,now);
      drawClothesline(ctx,now);
      drawBonfire(ctx,242,208,now);
      drawSparrow(ctx,now);
      // Rocking blue cloth swing rope & arc highlight when clicked!
      if(Math.abs(swingAngle)>0.004 || Math.abs(swingVel)>0.002){
        swingVel-=swingAngle*0.04;
        swingVel*=0.94;
        swingAngle+=swingVel;
        const sx=133+Math.sin(swingAngle)*10;
        ctx.save();
        ctx.strokeStyle='#ffe29c';
        ctx.globalAlpha=0.7;
        ctx.beginPath();ctx.moveTo(126,138);ctx.lineTo(sx-4,167);ctx.moveTo(140,138);ctx.lineTo(sx+4,167);ctx.stroke();
        block(ctx,sx-6,166,12,3,'#5c93a8');
        ctx.restore();
      }
      // Subtle proximity earshot ring around player when other relatives are in the courtyard
      if((state.peers||[]).some(p=>p.scene===scene)){
        ctx.save();
        ctx.strokeStyle='#5de0c466';
        ctx.setLineDash([3,3]);
        ctx.beginPath();
        ctx.ellipse(Math.round(player.x),Math.round(player.y-2),64,28,0,0,Math.PI*2);
        ctx.stroke();
        ctx.restore();
      }
    } else if(visual==='station'){
      drawStationLife(ctx,now);
    } else if(visual==='lahore'){
      drawShopLife(ctx,now);
    } else if(visual==='terrace'){
      drawTwinkleLights(ctx,now);
    } else if(visual==='kitchen'){
      // Animated chulha hearth ember glow + rising chai steam + glinting copper pots
      const pulse=now?0.7+0.3*Math.sin(now/240):0.85;
      ctx.save();
      ctx.globalAlpha=0.46*pulse;
      ctx.fillStyle='#ff9a3b';
      ctx.beginPath();ctx.arc(63,112,18,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=0.18*pulse;
      ctx.beginPath();ctx.ellipse(63,144,34,12,0,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=1;
      block(ctx,58,111,10,3,'#ffd36e');
      if(now){
        for(let i=0;i<4;i++){
          const life=((now/85+i*9)%30)/30;
          const sx=59+i*2.5+Math.sin(now/420+i)*3;
          const sy=93-life*24;
          ctx.globalAlpha=(1-life)*0.58;
          block(ctx,sx,sy,3,2,'#fff7ea');
        }
        // Subtle glint cycling across hanging copper pots
        const glintPot=[298,324,350][Math.floor(now/700)%3];
        ctx.globalAlpha=0.72;
        block(ctx,glintPot-3,83,2,2,'#fff6d6');
      }
      // Clicked chulha / kettle wobble & burst of fragrant steam + spice sparkles!
      if(kettleWobble>0.02){
        const wx=Math.sin(now/40)*2*kettleWobble;
        oval(ctx,63+wx,100,12,5,'#e0b868');
        kettleWobble=Math.max(0,kettleWobble-0.04);
      }
      for(let i=kettleSparks.length-1;i>=0;i--){
        const p=kettleSparks[i];
        p.x+=p.vx;p.y+=p.vy;p.life-=0.028;
        if(p.life<=0){kettleSparks.splice(i,1);continue;}
        ctx.globalAlpha=p.life;
        block(ctx,p.x,p.y,p.isSteam?3:2,p.isSteam?3:2,p.isSteam?'#fff8ee':'#ffd256');
      }
      ctx.restore();
    } else if(visual==='ghat'){
      // Glowing full moon & broken shimmering water reflection (evening/night scene)
      ctx.save();
      {
        const mx=204,my=28;
        const mg=ctx.createRadialGradient(mx,my,4,mx,my,36);
        mg.addColorStop(0,'rgba(255,244,200,0.44)');
        mg.addColorStop(1,'rgba(255,232,168,0)');
        ctx.fillStyle=mg;
        ctx.fillRect(mx-36,0,72,68);
        oval(ctx,mx,my,11,11,'#fff4cc');
        oval(ctx,mx-3,my-2,3,3,'#f0dc9e');
        oval(ctx,mx+4,my+3,2,2,'#f0dc9e');
        for(let row=0;row<9;row++){
          const ry=96+row*6;
          const sway=now?Math.sin(now/600+row*1.1)*4:0;
          const rw=Math.max(8,28-row*2+(now?Math.sin(now/450+row)*4:0));
          ctx.globalAlpha=0.28-(row*0.018);
          block(ctx,mx-rw/2+sway,ry,rw,2,'#ffe9a8');
        }
        ctx.globalAlpha=1;
      }
      // Tiny distant lantern boat drifting near far bank horizon
      const dbx=now?((now*0.008)%380+10):142;
      block(ctx,dbx-5,88,10,3,'#251f33');
      ctx.globalAlpha=0.6;
      block(ctx,dbx-1,85,2,2,'#ffd87a');
      ctx.globalAlpha=1;
      // Animated river water ripples, shimmering lamp reflections & gently floating golden diyas + marigold petals
      for(let i=0;i<8;i++){
        const rx=((i*53)+(now?now*0.014:0))%360+20;
        const ry=98+(i%5)*11;
        ctx.globalAlpha=0.34;
        block(ctx,rx,ry,18,1,'#cde8f5');
      }
      // Flickering deepstambh pillar flames
      for(const lx of [58,342]){
        const fh=now?Math.round(Math.sin(now/160+lx)*1.5):0;
        ctx.globalAlpha=0.45;ctx.fillStyle='#ffbe54';
        ctx.beginPath();ctx.arc(lx,108,8,0,Math.PI*2);ctx.fill();
        ctx.globalAlpha=1;block(ctx,lx-2,106-fh,4,4+fh,'#ffe496');
      }
      for(let i=0;i<5;i++){
        const dx=82+i*58+(now?Math.sin(now/1150+i)*6:0);
        const dy=118+(i%3)*12+(now?Math.cos(now/900+i)*1.8:0);
        ctx.globalAlpha=0.40;ctx.fillStyle='#ffbd4a';
        ctx.beginPath();ctx.arc(dx,dy,7,0,Math.PI*2);ctx.fill();
        ctx.globalAlpha=1;block(ctx,dx-2,dy,4,2,'#b85c3e');block(ctx,dx-1,dy-2,2,2,'#ffe9a3');
      }
      // Drifting marigold flower petals downstream
      for(let i=0;i<7;i++){
        const px=((i*61)+(now?now*0.018:0))%368+16;
        const py=104+(i%5)*9+(now?Math.sin(now/800+i)*1.5:0);
        block(ctx,px,py,2,1,i%2===0?'#ff9824':'#ffd24c');
      }
      // Visitor-floated custom clay diyas released by clicking the Ghat river (30 min lifetime, gentle drift)!
      const nowMs=Date.now();
      let pruned=false;
      for(let i=customDiyas.length-1;i>=0;i--){
        const d=customDiyas[i];
        const ageMs=Math.max(0,nowMs-d.bornAt);
        if(ageMs>=DIYA_TTL_MS){customDiyas.splice(i,1);pruned=true;continue;}
        const fade=ageMs>DIYA_TTL_MS-15000?Math.max(0,(DIYA_TTL_MS-ageMs)/15000):1;
        const rawDx=d.x+(now?ageMs*0.0045:0);
        const dx=((rawDx+12)%(WIDTH+24))-12;
        const dy=d.y+(now?Math.sin(now/700+d.phase)*1.6:0);
        ctx.globalAlpha=0.45*fade;ctx.fillStyle='#ffbd4a';
        ctx.beginPath();ctx.arc(dx,dy,9,0,Math.PI*2);ctx.fill();
        ctx.globalAlpha=fade;block(ctx,dx-3,dy,6,2,'#b85c3e');block(ctx,dx-1,dy-3,2,3,'#fff0b2');
      }
      if(pruned) saveDiyas();
      // Expanding golden soundwave rings from clicking the Brass Aarti Bell!
      for(let i=bellRings.length-1;i>=0;i--){
        const b=bellRings[i];
        b.r+=0.9;b.life-=0.025;
        if(b.life<=0){bellRings.splice(i,1);continue;}
        ctx.globalAlpha=b.life;
        ctx.strokeStyle='#ffe28a';
        ctx.lineWidth=1.5;
        ctx.beginPath();
        ctx.ellipse(b.x,b.y,b.r,b.r*0.55,0,0,Math.PI*2);
        ctx.stroke();
      }
      ctx.restore();
    } else if(visual==='veranda'){
      // Gentle spinning ceiling fan shadow
      const ang=now?now/420:0.4;
      ctx.save();
      ctx.translate(200,162);
      ctx.scale(1,0.38);
      ctx.rotate(ang);
      ctx.globalAlpha=0.10;
      ctx.fillStyle='#1f1912';
      for(let i=0;i<3;i++){
        ctx.rotate((Math.PI*2)/3);
        ctx.fillRect(-3,0,6,34);
      }
      ctx.restore();
    }
    const clouds=sceneClouds[visual]||[];
    for(const [index,[x,y,r]] of clouds.entries()) {
      const key=`${scene}-${index}`;
      const clearer=savedInScene.find(item=>item.revealed&&!item.offMap&&Math.hypot(item.x-x,item.y-y)<42);
      if(clearer && !cloudClearTime.has(key)) cloudClearTime.set(key,time);
      else if(!clearer && cloudClearTime.has(key)) cloudClearTime.delete(key); // Restore cloud on withdrawal!
      const clearedAt=cloudClearTime.get(key);
      let alphaScale=1,partOffset=0;
      if(clearedAt!==undefined){
        if(isReduced) continue;
        const progress=Math.min(1,(time-clearedAt)/1100);
        if(progress>=1) continue;
        alphaScale=1-progress;
        const dir=x<(clearer?.x??200)?-1:1;
        partOffset=dir*progress*26;
      }
      const drift=Math.sin(now/1450+index)*4+partOffset;
      for(const [layer,[off,wide,shade]] of [[0,[4,1.05,'#9ea4cf']],[1,[0,1,'#c7cbe8']],[2,[-4,.73,'#ece9f8']]]) {
        const a=x+drift,b=y+off,w=r*wide;
        ctx.globalAlpha=(.48-layer*.05)*alphaScale;
        shape(ctx,[[a-w,b],[a-w+4,b-5],[a-w*.55,b-5],[a-w*.55,b-10],[a+w*.25,b-10],[a+w*.25,b-7],[a+w*.77,b-7],[a+w*.77,b-4],[a+w,b-4],[a+w,b+4],[a+w*.45,b+4],[a+w*.45,b+8],[a-w*.45,b+8],[a-w*.45,b+4],[a-w,b+4]],shade);
      }
      ctx.globalAlpha=1;
    }
    const actors=[];
    let nearestRevealed=null;
    let nearestDist=Infinity;
    for(const item of savedInScene.filter(item=>!item.offMap)) {
      if(item.revealed) {
        const dist=Math.hypot(item.x-player.x,item.y-player.y);
        if(dist<nearestDist){nearestDist=dist;nearestRevealed=item;}
      }
    }
    for(const item of savedInScene.filter(item=>!item.offMap)) {
      if(item.revealed) {
        const dist=Math.hypot(item.x-player.x,item.y-player.y);
        const revealAge=item.revealedAt?Math.max(0,time-item.revealedAt):Infinity;
        actors.push({y:item.y,draw:()=>{
          if(!isReduced && revealAge<1500){
            const settle=1-revealAge/1500;
            ctx.save();
            ctx.globalAlpha=settle*.34;
            ctx.fillStyle='#ffe29c';
            ctx.beginPath();
            ctx.ellipse(Math.round(item.x),Math.round(item.y-2),catalog[item.kind].radius+12*settle+6,8+4*settle,0,0,Math.PI*2);
            ctx.fill();
            ctx.restore();
          }
          if(item.replyCount>0){
            ring(ctx,item.x,item.y,catalog[item.kind].radius+5+(isReduced?0:Math.sin(now/300)*1.5),'#5de0c4');
          }
          object(ctx,item,now,isReduced?Infinity:revealAge);
          const showTag=item.kind==='unknown' && ((nearestRevealed?.id===item.id && dist<44) || state.inspectedId===item.id || item.replyCount>0);
          if(showTag){
            drawTag(ctx,item.label+(item.replyCount>0?' ✦':''),item.x,item.y-catalog.unknown.height-2,'#f6e7c1','#9a8f6e');
          }
        }});
      } else {
        const distance=Math.hypot(player.x-item.x,player.y-item.y);
        ring(ctx,item.x,item.y,9+Math.sin(now/240)*2,'#fff0a8');
        shape(ctx,[[item.x,item.y-12],[item.x+3,item.y-8],[item.x,item.y-4],[item.x-3,item.y-8]],'#fff0a8');
        if(distance<22 && state.mode==='explore')onReach(item.id,time);
      }
    }
    if(state.suggestion && scene==='courtyard'){
      const {x,y,radius}=state.suggestion;
      ctx.save();
      ctx.setLineDash([3,3]);
      ctx.strokeStyle='#f2d084';
      ctx.beginPath();
      ctx.ellipse(Math.round(x),Math.round(y),radius+3,Math.max(4,(radius+3)*.45),0,0,Math.PI*2);
      ctx.stroke();
      ctx.restore();
      drawTag(ctx,'Clear spot',x,y-radius-6,'#f6d8a5','#d6ad62');
    }
    if(scene==='courtyard') {
      for(const item of state.draft.filter(item=>!item.offMap)) actors.push({y:item.y,draw:()=>{
        const isSelected=item.id===state.selected;
        ctx.globalAlpha=.56;object(ctx,item,now);ctx.globalAlpha=1;
        ring(ctx,item.x,item.y,isSelected?13:9,isSelected?'#fff3b0':'#ddd0a8');
        const badge=item.uncertain?`${item.label}?`:item.approximate?`${item.label} ~`:item.label;
        drawTag(ctx,badge,item.x,item.y-Math.min(48,catalog[item.kind].height)-4,isSelected?'#ffe5a5':'#eee4cf',isSelected?'#e2bb78':'#8b8064');
      }});
    }
    // Remote multiplayer relatives in the same scene!
    const PEER_CHAR = { ananya: 'girl', papa: 'uncle', dadi: 'dadi', chachu: 'uncle', dada: 'dada', guest: 'aunty' };
    const discoOn = isDiscoParty();
    for(const peer of (state.peers||[]).filter(p=>p.scene===scene)){
      const pChar = PEER_CHAR[peer.id] || 'boy';
      actors.push({y:peer.y,draw:()=>drawWorldCharacter(ctx,Math.round(peer.x),Math.round(peer.y),now,false,peer.facing||'down',pChar,peer.name,discoOn,block,shadow,drawTag)});
    }
    const chosenChar = typeof getSelectedCharacter==='function' ? getSelectedCharacter() : 'boy';
    if(visual==='lahore' && scene==='lahore'){
      const hasKitchen=(state.destinations||[]).some(d=>d.id==='kitchen');
      const leftNear=player.x<112 && player.y<156;
      const rightNear=player.x>288 && player.y<156;
      ctx.save();
      for(const [gx,isNear,tag] of [[71,leftNear,'→ Courtyard'],[329,rightNear,hasKitchen?'→ Rasoi':'→ Station']]){
        const pulse=isReduced?0.45:(0.32+0.18*Math.sin(now/320));
        ctx.fillStyle=isNear?'rgba(255,222,130,0.52)':`rgba(255,204,106,${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(gx,132,isNear?22:16,5,0,0,Math.PI*2);
        ctx.fill();
        if(isNear) drawTag(ctx,tag,gx,76,'#ffe5a5','#c99c4c');
      }
      ctx.restore();
    }
    if(visual==='ghat'){
      const nearBoat=!boat.riding && player.y<182 && Math.abs(player.x-boat.x)<76;
      drawGhatBoat(ctx,boat,now,chosenChar,discoOn,nearBoat,isReduced);
    }
    if(!(boat.riding && visual==='ghat')){
      actors.push({y:player.y,draw:()=>drawWorldCharacter(ctx,Math.round(player.x),Math.round(player.y),now,Boolean(dx||dy),player.facing,chosenChar,'',discoOn,block,shadow,drawTag)});
    }
    // Cute footstep dust puffs / Monsoon rain splashes / Golden Dadi sparkles
    if(footsteps.length){
      ctx.save();
      for(let i=footsteps.length-1;i>=0;i--){
        const fp=footsteps[i];
        fp.life-=0.04;
        if(fp.life<=0){footsteps.splice(i,1);continue;}
        ctx.globalAlpha=fp.life*0.8;
        if(fp.kind==='rain'){
          ctx.strokeStyle='#cfefff';
          const rr=(1-fp.life)*7+2;
          ctx.beginPath();ctx.ellipse(fp.x,fp.y,rr,rr*0.4,0,0,Math.PI*2);ctx.stroke();
        } else if(fp.kind==='gold'){
          block(ctx,fp.x-1,fp.y-(1-fp.life)*5,2,2,fp.life>0.5?'#fff6b8':'#ffd85b');
        } else {
          block(ctx,fp.x-1,fp.y-(1-fp.life)*3,3,2,'#dfd1b4');
        }
      }
      ctx.restore();
    }
    actors.sort((a,b)=>a.y-b.y).forEach(actor=>actor.draw());
    const isIndoorScene=visual==='kitchen'||visual==='veranda';
    const isNightRoom=visual==='ghat'||visual==='terrace';
    const rainActive=typeof window!=='undefined' && Boolean(window.__virasatRain);
    const diwaliActive=typeof window!=='undefined' && Boolean(window.__virasatDiwali);
    const allowFireflies=state.era!=='afternoon' || isNightRoom || diwaliActive;
    drawFireflies(ctx,allowFireflies?now:0,scene);

    // Multi-era visual tint overlay so visitors can revisit the same place in different eras
    if(state.era==='1940s'){
      ctx.save();
      ctx.fillStyle='rgba(122, 86, 48, 0.28)';
      ctx.fillRect(0,0,WIDTH,HEIGHT);
      const vig=ctx.createRadialGradient(WIDTH/2,HEIGHT/2,70,WIDTH/2,HEIGHT/2,240);
      vig.addColorStop(0,'rgba(0,0,0,0)');
      vig.addColorStop(1,'rgba(28,18,10,0.48)');
      ctx.fillStyle=vig;
      ctx.fillRect(0,0,WIDTH,HEIGHT);
      ctx.restore();
    } else if(state.era==='afternoon' && !isIndoorScene && !isNightRoom && !rainActive && !diwaliActive){
      ctx.save();
      ctx.fillStyle='rgba(255, 224, 162, 0.14)';
      ctx.fillRect(0,0,WIDTH,HEIGHT);
      ctx.restore();
    }
    drawAtmosphere(ctx,now,state.era||'twilight',visual);

    // Portal prompt detection
    let portal=null;
    if(visual==='ghat' && boat.riding) portal={action:'dock-boat',label:'Step off boat onto Ghat'};
    else if(visual==='ghat' && !boat.riding && player.y<182 && Math.abs(player.x-boat.x)<76) portal={action:'ride-boat',label:'Ride boat across river'};
    else if(scene==='courtyard' && player.x>290 && player.x<348 && player.y>200) portal={to:'station',label:'Go to Neighbourhood Station'};
    else if(scene==='station' && player.x<68) portal={to:'courtyard',label:'Return Home · Courtyard'};
    else if(scene==='station' && player.x>260 && (state.destinations||[]).some(d=>d.id==='lahore')) portal={to:'lahore',label:'Visit Fabric Shop'};
    else if(scene==='lahore' && player.x<112 && player.y<156) portal={to:'courtyard',label:'Enter Courtyard'};
    else if(scene==='lahore' && player.x>288 && player.y<156){
      if((state.destinations||[]).some(d=>d.id==='kitchen')) portal={to:'kitchen',label:'Enter Rasoi · Kitchen'};
      else portal={to:'station',label:'Return to Station'};
    }
    else if(scene==='lahore' && player.y>208) portal={to:'station',label:'Return to Station'};
    onPortal(portal);

    onNearby(!(boat.riding && visual==='ghat') && nearestRevealed && nearestDist<43 && state.mode==='explore' ? nearestRevealed : null);
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
  window.addEventListener('keydown',event=>{
    if(!isActive())return;
    if(document.querySelector?.('#nav-menu-drawer:not([hidden]):not(.nav-docked), dialog[open]')) return;
    if(event.target?.closest?.('textarea,input,button,dialog,select,[data-drawer],.journal,.family-drawer')) return;
    const key=typeof event.key==='string'?event.key.toLowerCase():'';
    if(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright'].includes(key)){
      event.preventDefault();
      keys.add(key);
    }
  });
  window.addEventListener('keyup',event=>{if(typeof event.key==='string')keys.delete(event.key.toLowerCase());});
  window.addEventListener('blur',()=>{keys.clear();touchDir.x=0;touchDir.y=0;moveTarget=null;});
  for(const name of ['focusin','pointerdown'])window.addEventListener(name,()=>{keys.clear();});
  return player;
}
