import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { createHandlers } from '../server/handlers.js';
import * as options from '../public/options.js';
const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const app = (await readFile(new URL('../public/app.js', import.meta.url), 'utf8')).replace(/^import[^\n]+\n/, '');
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
async function setup(seed = [], access = {role:'admin',headers:async()=>({})}) {
  const records = new Map(seed.map(item => [item._id,item])); let seq=0;
  const state = { failRead:false, failWrite:false };
  const model = {
    find: () => ({ sort: () => ({ lean: async () => [...records.values()] }) }),
    create: async fields => { const item={...fields,_id:(++seq).toString(16).padStart(24,'0'),createdAt:'2026-11-25T10:00:00Z'}; records.set(item._id,item); return item; },
    findByIdAndUpdate: async(id,update)=>{if(!records.has(id))return null;const item={...records.get(id),...update.$set};records.set(id,item);return item;},
    findByIdAndDelete: async id=>{const item=records.get(id);records.delete(id);return item;}
  };
  const handlers=createHandlers({connect:async()=>{},model});
  const dom = new JSDOM(html,{url:'http://localhost',runScripts:'outside-only',pretendToBeVisual:true});
  const {window:w}=dom;w.fridgeAuthReady=Promise.resolve(access);w.scrollTo=()=>{};w.confirm=()=>true;
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
  w.fetch=async(url,opts={})=>{
    const method=opts.method||'GET';
    if((method==='GET'&&state.failRead)||(method!=='GET'&&state.failWrite))return Response.json({error:'Simulated service failure.'},{status:503});
    const request=new Request(new URL(url,'http://localhost'),{method,headers:opts.headers,...(opts.body?{body:opts.body}:{})});
    return method==='GET'?handlers.list(request):handlers.item(request);
  };
  await new w.Function('FOOD_TYPES','LOCATIONS','UNITS','TYPE_LABELS','quantityLabel',`return (async()=>{${app}\n})();`)(options.FOOD_TYPES,options.LOCATIONS,options.UNITS,options.TYPE_LABELS,options.quantityLabel);
  const q=s=>w.document.querySelector(s);
  const fill=(selector,value)=>{q(selector).value=value;q(selector).dispatchEvent(new w.Event('input',{bubbles:true}));};
  const click=async selector=>{q(selector).click();await flush();};
  const submit=async()=>{q('#food-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await flush();};
  const enter=(values={})=>{for(const [selector,value] of Object.entries({'#food-name':'Apple purée','#food-type':'Puree','#food-quantity':'3','#food-unit':'pouch','#food-location':'Cupboard',...values}))fill(selector,value);};
  return {dom,w,q,records,state,fill,click,submit,enter};
}
test('DOM lifecycle: add, combined filters, edit every field, cancel and confirmed delete', async()=>{
  const f=await setup();const {q,records,click,submit,enter,fill,dom}=f;
  try {
    assert.equal(q('#empty-state').hidden,false);
    await click('#add-food');await submit();assert.equal(records.size,0);assert.equal(q('#food-name').getAttribute('aria-invalid'),'true');
    enter();await submit();assert.equal(records.size,1);assert.equal(q('#form-view').hidden,true);assert.match(q('.food-quantity').textContent,/3 pouches/);
    const id=[...records.keys()][0];
    await click('[data-type="Snack"]');assert.equal(q('#no-results').hidden,false);assert.equal(q('#empty-state').hidden,true);
    await click('#clear-filters');assert.equal(q('#food-list').children.length,1);
    fill('#location-filter','Freezer');q('#location-filter').dispatchEvent(new f.w.Event('change'));assert.equal(q('#no-results').hidden,false);
    await click('#clear-filters');await click('.edit-item');fill('#food-quantity','5');fill('#food-unit','jar');fill('#food-location','Freezer');await submit();
    assert.equal(records.get(id).quantity,5);assert.equal(records.get(id).unit,'jar');assert.equal(records.get(id).location,'Freezer');assert.equal(records.get(id).createdAt,'2026-11-25T10:00:00Z');
    assert.match(q('.food-quantity').textContent,/5 jars/);
    await click('.edit-item');fill('#food-quantity','9');await click('#cancel-edit');assert.equal(records.get(id).quantity,5);
    await click('.remove-item');assert.equal(q('#delete-dialog').open,true);await click('#cancel-delete');assert.equal(records.size,1);
    await click('.remove-item');await click('#confirm-delete');assert.equal(records.size,0);assert.equal(q('#empty-state').hidden,false);
  } finally {dom.window.close();}
});
test('DOM failures retain form input and distinguish failed reads from empty inventory',async()=>{
  const f=await setup();const {q,state,click,enter,submit,dom}=f;
  try {
    await click('#add-food');enter();state.failWrite=true;await submit();
    assert.equal(q('#food-name').value,'Apple purée');assert.equal(q('#food-unit').value,'pouch');assert.equal(q('#form-view').hidden,false);assert.equal(q('#form-status').dataset.error,'true');
    state.failWrite=false;await submit();assert.equal(f.records.size,1);
    state.failRead=true;await click('#refresh-list');assert.equal(q('#food-list').children.length,0);assert.equal(q('#empty-state').hidden,true);assert.equal(q('#food-count').textContent,'Unavailable');
    state.failRead=false;await click('#refresh-list');assert.equal(q('#food-list').children.length,1);
  } finally {dom.window.close();}
});
test('DOM legacy handling and text rendering do not invent details or execute markup',async()=>{
  const f=await setup([{_id:'eeeeeeeeeeeeeeeeeeeeeeee',name:'<img src=x onerror=alert(1)>',quantity:1}]);
  try {
    assert.equal(f.q('#food-list img'),null);assert.match(f.q('.food-name').textContent,/<img/);assert.match(f.q('.food-meta').textContent,/Type not recorded/);assert.match(f.q('.food-quantity').textContent,/unit not recorded/);
    await f.click('.edit-item');assert.equal(f.q('#food-unit').value,'');await f.submit();assert.equal(f.q('#food-unit').getAttribute('aria-invalid'),'true');
    f.fill('#food-type','Other');f.fill('#food-unit','container');f.fill('#food-location','Fridge');await f.submit();assert.equal(f.records.get('eeeeeeeeeeeeeeeeeeeeeeee').unit,'container');
  }finally{f.dom.window.close();}
});

test('unsaved edit: stay, discard, and return through home without changing stored data', async()=>{
  const id='dddddddddddddddddddddddd';
  const f=await setup([{_id:id,name:'Soup',quantity:2,food_type:'Other',unit:'container',location:'Fridge'}]);
  try{
    await f.click('.edit-item');f.fill('#food-quantity','3');
    let prompts=0;f.w.confirm=()=>{prompts++;return false;};
    await f.click('#back-to-inventory');
    assert.equal(f.q('#form-view').hidden,false);assert.equal(f.q('#food-quantity').value,'3');
    await f.click('#home');assert.equal(f.q('#form-view').hidden,false);
    f.w.confirm=()=>{prompts++;return true;};await f.click('#cancel-edit');
    assert.equal(f.q('#inventory-view').hidden,false);assert.equal(f.records.get(id).quantity,2);assert.equal(prompts,3);
    await f.click('.edit-item');f.w.confirm=()=>{throw new Error('Unchanged form must not prompt');};
    await f.click('#back-to-inventory');assert.equal(f.q('#inventory-view').hidden,false);
  }finally{f.dom.window.close();}
});
test('same food in two locations creates independent records; cancelling add creates none', async()=>{
 const f=await setup();try{
   await f.click('#add-food');f.enter({'#food-name':'Soup','#food-type':'Other','#food-unit':'container','#food-location':'Fridge'});await f.submit();
   await f.click('#add-food');f.enter({'#food-name':'Soup','#food-type':'Other','#food-unit':'container','#food-location':'Freezer'});await f.submit();
   assert.equal(f.records.size,2);const rows=[...f.records.values()];assert.notEqual(rows[0]._id,rows[1]._id);
   assert.deepEqual(rows.map(x=>x.location),['Fridge','Freezer']);
   await f.click('.edit-item');f.fill('#food-quantity','7');await f.submit();
   assert.equal([...f.records.values()][0].quantity,7);assert.equal([...f.records.values()][1].quantity,3);
   await f.click('#add-food');f.enter();await f.click('#cancel-edit');assert.equal(f.records.size,2);assert.equal(f.q('#inventory-view').hidden,false);
 }finally{f.dom.window.close();}
});
