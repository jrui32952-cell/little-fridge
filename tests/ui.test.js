import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { createHandlers } from '../server/handlers.js';
import * as options from '../public/options.js';
import {createCameraScanner} from '../public/scanner.js';
const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const app = (await readFile(new URL('../public/app.js', import.meta.url), 'utf8')).replace(/^import[^\n]+\n/gm, '');
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setTimeout(resolve,0)); };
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
  w.AbortSignal=AbortSignal;w.FridgeBarcode={};let scannerOverrides={};const scannerFactory=config=>createCameraScanner({...config,engine:{BarcodeDetector:class {detect(...args){return scannerOverrides.read?.(...args)||[];}}},requestFrame:fn=>w.setTimeout(fn,0),cancelFrame:id=>w.clearTimeout(id),media:{getUserMedia:(...args)=>scannerOverrides.media(...args)}});
  w.HTMLMediaElement.prototype.play=async function(){};Object.defineProperty(w.HTMLVideoElement.prototype,'readyState',{get:()=>4});Object.defineProperty(w.HTMLVideoElement.prototype,'videoWidth',{get:()=>1280});Object.defineProperty(w.HTMLVideoElement.prototype,'videoHeight',{get:()=>720});w.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){},getImageData(){return {data:new Uint8ClampedArray(4),width:1,height:1};}});
  await new w.Function('createCameraScanner','FOOD_TYPES','LOCATIONS','UNITS','TYPE_LABELS','quantityLabel',`return (async()=>{${app}\n})();`)(scannerFactory,options.FOOD_TYPES,options.LOCATIONS,options.UNITS,options.TYPE_LABELS,options.quantityLabel);
  const q=s=>w.document.querySelector(s);
  const fill=(selector,value)=>{q(selector).value=value;q(selector).dispatchEvent(new w.Event('input',{bubbles:true}));};
  const click=async selector=>{q(selector).click();await flush();};
  const submit=async()=>{q('#food-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await flush(); if(!q('#optional-view').hidden){q('#optional-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await flush();}};
  const enter=(values={})=>{for(const [selector,value] of Object.entries({'#food-name':'Apple purée','#food-type':'Puree','#food-quantity':'3','#food-unit':'pouch','#food-location':'Cupboard',...values}))fill(selector,value);};
  return {dom,w,q,records,state,fill,click,submit,enter,scannerOverrides};
}

test('approved UI: review and optional details save, edit, Used up retains ID, filters, delete',async()=>{
 const f=await setup();try{
 await f.click('#add-food');await f.click('#manual-method');f.enter();await f.submit();
 assert.equal(f.records.size,1);const id=[...f.records.keys()][0];assert.equal(f.q('#detail-name').textContent,'Apple purée');
 await f.click('#quantity-open');f.fill('#quantity-value','0');await f.click('#quantity-save');
 assert.equal(f.records.get(id).quantity,0);assert.equal(f.records.size,1);
 f.q('#status-filter').value='used';f.q('#status-filter').dispatchEvent(new f.w.Event('change'));
 assert.equal(f.q('#food-list').children.length,1);
 await f.click('#edit-details');f.fill('#food-quantity','4');await f.submit();assert.equal(f.records.get(id).quantity,4);
 await f.click('#remove-food');await f.click('#cancel-delete');assert.equal(f.records.size,1);
 await f.click('#remove-food');await f.click('#confirm-delete');assert.equal(f.records.size,0);
 }finally{f.dom.window.close();}
});
test('save errors retain food and optional details; retry preserves draft',async()=>{
 const f=await setup();try{await f.click('#add-food');await f.click('#manual-method');f.enter();f.state.failWrite=true;await f.submit();
 assert.equal(f.q('#optional-view').hidden,false);assert.equal(f.q('#food-name').value,'Apple purée');assert.match(f.q('#save-status').textContent,/failure/);
 f.state.failWrite=false;await f.submit();assert.equal(f.records.size,1);
 }finally{f.dom.window.close();}
});
test('food card renders names as text and caregiver never gets delete control',async()=>{
 const f=await setup([{_id:'eeeeeeeeeeeeeeeeeeeeeeee',name:'<img src=x onerror=alert(1)>',quantity:1,unit:'container',location:'Fridge',food_type:'Other'}],{role:'caregiver',headers:async()=>({})});
 try{assert.equal(f.q('#food-list img'),null);assert.match(f.q('.food-card h2').textContent,/<img/);await f.click('.food-card');assert.equal(f.q('#remove-food').hidden,true);}
 finally{f.dom.window.close();}
});
test('combined location/type/recipient filters and cancelled draft leave stored records alone',async()=>{
 const f=await setup([{_id:'eeeeeeeeeeeeeeeeeeeeeeee',name:'Soup',quantity:1,unit:'container',location:'Freezer',food_type:'Other',recipient:'Mia'}]);
 try{f.fill('#location-filter','Fridge');await f.click('#apply-filters');assert.equal(f.q('#no-results').hidden,false);await f.click('[data-clear-filters]');assert.equal(f.q('#food-list').children.length,1);await f.click('#add-food');await f.click('#manual-method');f.enter();await f.click('#cancel-edit');assert.equal(f.records.size,1);}
 finally{f.dom.window.close();}
});

test('blank quantity is rejected instead of silently marking food Used up',async()=>{
 const f=await setup([{_id:'eeeeeeeeeeeeeeeeeeeeeeee',name:'Soup',quantity:2,unit:'container',location:'Fridge',food_type:'Other'}]);
 try{await f.click('.food-card');await f.click('#quantity-open');f.fill('#quantity-value','');await f.click('#quantity-save');assert.equal([...f.records.values()][0].quantity,2);assert.match(f.q('#quantity-status').textContent,/whole quantity/);}
 finally{f.dom.window.close();}
});
test('camera scanning fills product digits without lookup, stops stream and leaves inventory untouched',async()=>{
 const f=await setup();let stops=0;try{f.scannerOverrides.media=async constraints=>{assert.equal(constraints.audio,false);assert.equal(constraints.video.facingMode.ideal,'environment');assert.equal(constraints.video.width,undefined);return {getTracks:()=>[{stop(){stops++;}}]};};f.scannerOverrides.read=async()=>[{rawValue:'0015000047306',format:'ean_13'}];await f.click('#add-food');await f.click('#barcode-method');await f.click('#camera-start');assert.equal(f.q('#barcode-number').value,'0015000047306');assert.match(f.q('#camera-status').textContent,/Barcode found/);assert.equal(stops,1);assert.equal(f.q('#scanner-video').hidden,true);assert.equal(f.records.size,0);}finally{f.dom.window.close();}
});
test('camera denial preserves manual barcode and photo fallback',async()=>{
 const f=await setup();try{f.scannerOverrides.media=async()=>{const e=Error();e.name='NotAllowedError';throw e;};await f.click('#add-food');await f.click('#barcode-method');await f.click('#camera-start');assert.match(f.q('#camera-status').textContent,/denied/);assert.equal(f.q('#barcode-number').disabled,false);assert.equal(f.q('#barcode-photo-open').disabled,false);assert.equal(f.q('#camera-start').hidden,false);}finally{f.dom.window.close();}
});

test('barcode lookup distinguishes a missing product from a service failure and never saves food',async()=>{
 const f=await setup();try{
  await f.click('#add-food');await f.click('#barcode-method');f.fill('#barcode-number','0067000004643');
  f.w.fetch=async()=>Response.json({status:0},{status:404});await f.click('#barcode-form button');assert.match(f.q('#barcode-status').textContent,/Product not found in Open Food Facts/);assert.equal(f.q('#barcode-view').hidden,false);
  f.w.fetch=async()=>Response.json({error:'unavailable'},{status:503});await f.click('#barcode-form button');assert.match(f.q('#barcode-status').textContent,/unavailable/);
  f.w.fetch=async()=>Response.json({status:1,product:{product_name:'Test food'}});await f.click('#barcode-form button');assert.equal(f.q('#food-name').value,'Test food');assert.equal(f.q('#form-view').hidden,false);assert.equal(f.records.size,0);
 }finally{f.dom.window.close();}
});
