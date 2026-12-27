import { sanitizeSprite } from './pixel-art.js';

export const catalog = {
  mango: { label:'Mango tree', radius:9, height:76 },
  neem: { label:'Neem tree', radius:8, height:69 },
  bicycle: { label:'Bicycle', radius:12, height:22 },
  charpai: { label:'Charpai', radius:13, height:18 },
  swing: { label:'Swing', radius:6, height:34 },
  matka: { label:'Matka', radius:7, height:15 },
  lantern: { label:'Lantern', radius:4, height:13 },
  unknown: { label:'Memory marker', radius:4, height:16 },
};

export const colors = {red:'#c66855',blue:'#699292',green:'#839757',brown:'#9a7151',gold:'#d9ad65',purple:'#a2778d'};
const relations = ['near','under','left','right','behind','hanging'];
const relationAlias = { beside:'near', by:'near', next_to:'near', 'next to':'near', paas:'near', beneath:'under', below:'under', hanging_from:'hanging' };
const anchor = {gate:[313,190],well:[324,152],veranda:[203,111]};
const slots = [[116,162],[168,166],[252,162],[284,186],[146,204],[228,205]];
// Well, tulsi platform, hand pump, and veranda planters.
const occupied = [[324,152,16],[64,162,12],[72,132,10],[136,94,10],[191,91,15],[259,94,9]];
const playerStart = [205,192];

const anchorLabels = new Set(['gate','well','veranda','courtyard','ground','आँगन','गेट','कुआँ','बरामदा','aangan','ਕੁਆਂ','ਗੇਟ']);

export function normalizeObjects(items) {
  if (!Array.isArray(items)) return [];
  const ids = new Set();
  return items.slice(0,6).filter(item => {
    if (!item || typeof item !== 'object') return false;
    if (item.kind === 'unknown' && anchorLabels.has(String(item.label ?? '').trim().toLowerCase())) return false;
    return true;
  }).map((item,index) => {
    let id = /^[a-z0-9_-]{1,24}$/i.test(item.id ?? '') ? item.id : `item-${index}`;
    if (ids.has(id)) id = `object-${index}`;
    while (ids.has(id)) id += '-';
    ids.add(id);
    const kind = Object.hasOwn(catalog,item.kind) ? item.kind : 'unknown';
    const string = (value,max) => typeof value === 'string' ? value.trim().slice(0,max) : '';
    const rawRel = string(item.relation,24).toLowerCase();
    const relation = relations.includes(rawRel) ? rawRel : (relationAlias[rawRel] || '');
    const customSprite = sanitizeSprite(item.customSprite);
    return {
      id, kind, label:string(item.label,48) || catalog[kind].label,
      color:Object.hasOwn(colors,item.color) ? item.color : '',
      age:['old','new'].includes(item.age) ? item.age : '',
      relation,
      target:string(item.target,32),
      uncertain:Boolean(item.uncertain),
      quote:string(item.quote,160),
      ...(customSprite ? { customSprite } : {}),
    };
  });
}

export function blockReason(x,y,radius,others=[]) {
  if (x < 52 + radius || x > 353 - radius || y < 113 + radius || y > 226 - radius) return 'wall';
  if (x > 170 - radius && x < 236 + radius && y < 134 + radius) return 'doorway';
  if (x > 290 - radius && x < 346 + radius && y > 192 - radius) return 'gate';
  if (Math.hypot(x-playerStart[0],y-playerStart[1]) < radius + 8) return 'player';
  if ([...occupied,...others].some(([ox,oy,or]) => Math.hypot(ox-x,oy-y) < radius+or+2)) return 'object';
  return '';
}

export function canPlace(x,y,radius,others=[]) {
  return !blockReason(x,y,radius,others);
}

export function findNearbyClearSpot(x,y,radius,others=[]) {
  if (canPlace(x,y,radius,others)) return [Math.round(x),Math.round(y)];
  for (let dist = 10; dist <= 96; dist += 6) {
    let best = null;
    let bestScore = Infinity;
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
      const cx = Math.round(x + Math.cos(angle) * dist);
      const cy = Math.round(y + Math.sin(angle) * dist);
      if (!canPlace(cx,cy,radius,others)) continue;
      const score = Math.hypot(cx-x,cy-y);
      if (score < bestScore) { bestScore = score; best = [cx,cy]; }
    }
    if (best) return best;
  }
  return slots.find(([sx,sy]) => canPlace(sx,sy,radius,others)) ?? null;
}

export function matchPrevious(item, items, previous) {
  const byId = previous.find(other => other.id === item.id && other.kind === item.kind);
  if (byId) return byId;
  const byLabel = previous.find(other => other.kind === item.kind && other.label === item.label);
  if (byLabel) return byLabel;
  // Preserve manual edits when a follow-up AI response renames the id or label of the sole object of that kind.
  const sameKindNext = items.filter(other => other.kind === item.kind);
  const sameKindPrev = previous.filter(other => other.kind === item.kind);
  if (sameKindNext.length === 1 && sameKindPrev.length === 1) return sameKindPrev[0];
  return null;
}

export function arrange(items,previous=[],saved=[]) {
  const placed = new Map();
  const visiting = new Set();
  function visit(item) {
    if (placed.has(item.id)) return placed.get(item.id);
    if (visiting.has(item.id)) return null;
    visiting.add(item.id);
    const old = matchPrevious(item,items,previous);
    const parent = items.find(other => other !== item && (other.id === item.target || other.kind === item.target));
    const target = parent ? visit(parent) : Object.hasOwn(anchor,item.target) ? {x:anchor[item.target][0],y:anchor[item.target][1]} : null;
    const fixed = old?.fixed;
    const radius = catalog[item.kind].radius;
    const offsets = {near:[-25,11],under:[18,15],left:[-32,3],right:[32,3],behind:[3,-30],hanging:[17,9]};
    const offset = Object.hasOwn(offsets,item.relation) ? offsets[item.relation] : offsets.near;
    const preferred = target ? [target.x+offset[0],target.y+offset[1]] : slots[placed.size % slots.length];
    const candidates = [preferred,[preferred[0]-14,preferred[1]],[preferred[0]+14,preferred[1]],[preferred[0],preferred[1]-18],...slots];
    const blockers = [...saved,...placed.values()].filter(other=>!other.offMap).map(other => [other.x,other.y,catalog[other.kind].radius]);
    if(fixed)candidates.unshift([old.x,old.y]);
    const match = candidates.find(([x,y]) => canPlace(x,y,radius,blockers));
    const retained = Boolean(fixed&&match&&match[0]===old.x&&match[1]===old.y);
    const supported = Boolean(match && target && match[0] === preferred[0] && match[1] === preferred[1]);
    const result = {
      ...item, x:match?.[0] ?? 0, y:match?.[1] ?? 0, offMap:!match,
      fixed:retained,
      approximate:!retained && (item.uncertain || !item.relation || !supported),
    };
    placed.set(item.id,result);
    visiting.delete(item.id);
    return result;
  }
  return items.map(visit);
}

export const exampleText = 'आँगन में नीम का पेड़ था। उसके नीचे एक पुरानी लाल चारपाई थी।';
export const exampleObjects = [
  {id:'tree',kind:'neem',label:'Neem tree',quote:'नीम का पेड़'},
  {id:'bed',kind:'charpai',label:'Charpai',color:'red',age:'old',relation:'under',target:'tree',quote:'उसके नीचे एक पुरानी लाल चारपाई थी'},
];
