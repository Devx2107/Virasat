import test from 'node:test';
import assert from 'node:assert/strict';
import {arrange,blockReason,canPlace,findNearbyClearSpot,normalizeObjects,exampleObjects} from '../public/model.js';

test('A charpai can stay under a neem tree even if mentioned first',()=>{
  const [bed,tree]=arrange(normalizeObjects([...exampleObjects].reverse()));
  assert.equal(bed.color,'red');
  assert.equal(tree.kind,'neem');
  assert.ok(bed.y>tree.y);
  assert.ok(bed.x-tree.x<=22);
  assert.equal(bed.approximate,false);
});

test('Change in anchor moves the object while a colour change preserves manual position',()=>{
  const bicycle=color=>normalizeObjects([{id:'bike',kind:'bicycle',color,relation:'near',target:'gate'}]);
  const [byGate]=arrange(bicycle('red'));
  const [byWell]=arrange([{...byGate,target:'well'}]);
  assert.notDeepEqual([byGate.x,byGate.y],[byWell.x,byWell.y]);
  const [fixed]=arrange(bicycle('blue'),[{...byGate,x:230,y:174,fixed:true}]);
  assert.deepEqual([fixed.x,fixed.y,fixed.color],[230,174,'blue']);
});

test('Manual drag position survives when a follow-up AI response changes the object id and label',()=>{
  const [initial]=arrange(normalizeObjects([{id:'bike',kind:'bicycle',label:'Red bicycle',color:'red',relation:'near',target:'gate'}]));
  const dragged={...initial,x:240,y:170,fixed:true};
  const [updated]=arrange(normalizeObjects([{id:'cycle-2',kind:'bicycle',label:'Blue bicycle',color:'blue',relation:'near',target:'gate'}]),[dragged]);
  assert.deepEqual([updated.x,updated.y,updated.color,updated.fixed],[240,170,'blue',true]);
});

test('Doorway and gate paths stay clear and suggest a valid nearby spot',()=>{
  assert.equal(blockReason(203,128,12),'doorway');
  assert.equal(canPlace(203,128,12),false);
  const spot=findNearbyClearSpot(203,128,12);
  assert.ok(spot);
  assert.equal(canPlace(spot[0],spot[1],12),true);
  assert.equal(blockReason(320,205,12),'gate');
  assert.equal(blockReason(72,132,10),'object'); // hand pump
});

test('Uncertain details stay marked approximate and broad locations stay open',()=>{
  const [item]=arrange(normalizeObjects([{id:'m',kind:'matka',uncertain:true}]));
  assert.equal(item.uncertain,true);
  assert.equal(item.approximate,true);
});

test('Unknown artwork remains a named marker, and saved objects reserve their space',()=>{
  const [marker]=arrange(normalizeObjects([{kind:'tractor',label:'Vintage tractor'}]));
  assert.equal(marker.label,'Vintage tractor');
  assert.equal(marker.kind,'unknown');
  const [tree]=arrange(normalizeObjects([exampleObjects[0]]),[],[marker]);
  assert.notDeepEqual([tree.x,tree.y],[marker.x,marker.y]);
  assert.equal(canPlace(328,209,8),false);
});

test('Cyclic relations cannot create recursive placement or duplicate objects',()=>{
  const items=normalizeObjects([{id:'a',kind:'matka',target:'b'},{id:'b',kind:'lantern',target:'a'}]);
  assert.deepEqual(arrange(items).map(x=>x.id),['a','b']);
});
