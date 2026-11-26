// Real localhost HTTP checks against an explicit in-memory database substitute.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const child=spawn(process.execPath,['scripts/preview.mjs'],{env:{...process.env,PREVIEW_PORT:'4181'},stdio:['ignore','pipe','pipe']});
let checks=0;
try {
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Preview startup timeout')),5000);child.stdout.on('data',data=>{if(String(data).includes('Local UI preview')){clearTimeout(timer);resolve();}});child.once('error',reject);child.once('exit',code=>{if(code)reject(new Error('Preview exited '+code));});});
  const base='http://127.0.0.1:4181';
  const call=async(route,method='GET',body)=>fetch(base+route,{method,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  let r=await call('/');assert.equal(r.status,200);assert.match(await r.text(),/Temporary preview/);checks++;
  r=await call('/api/fridge-items');assert.deepEqual(await r.json(),[]);checks++;
  const food={name:'HTTP sample food',quantity:2,food_type:'Puree',unit:'pouch',location:'Cupboard'};
  r=await call('/api/fridge-item','POST',food);assert.equal(r.status,201);const item=await r.json();checks++;
  r=await call('/api/fridge-items?food_type=Puree&location=Cupboard');assert.equal((await r.json()).length,1);checks++;
  r=await call('/api/fridge-item?id='+item._id,'PUT',{...food,quantity:4,unit:'jar',location:'Fridge'});assert.equal(r.status,200);assert.equal((await r.json()).unit,'jar');checks++;
  r=await call('/api/fridge-items?location=Freezer');assert.equal((await r.json()).length,0);checks++;
  r=await call('/api/fridge-item','POST',{...food,quantity:0});assert.equal(r.status,400);checks++;
  r=await call('/api/fridge-items?food_type=Unknown');assert.equal(r.status,400);checks++;
  await call('/__preview/control','POST',{fail:true});r=await call('/api/fridge-items');assert.equal(r.status,503);checks++;
  await call('/__preview/control','POST',{fail:false});r=await call('/api/fridge-item?id='+item._id,'DELETE');assert.equal(r.status,200);checks++;
  r=await call('/api/fridge-items');assert.deepEqual(await r.json(),[]);checks++;
  console.log(JSON.stringify({checks,passed:true,transport:'real localhost HTTP',database:'in-memory test substitute; not MongoDB'}));
} finally {child.kill();}
