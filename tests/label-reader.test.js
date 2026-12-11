import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLabelReader } from '../server/label-reader.js';
const A='aaaaaaaaaaaaaaaaaaaaaaaa',photo='data:image/jpeg;base64,aGVsbG8=';
function fixture({sub='test',home=true,key=true,quota=true,result={},fail=false}={}){
 let calls=0,writes=0;
 const homes={findOne:()=>({lean:async()=>home?{_id:A}:null}),updateOne:async()=>{writes++;return {modifiedCount:quota?1:0};}};
 const reader=createLabelReader({identify:async()=>sub?{sub}:null,connect:async()=>{},homes,env:key?{OPENAI_API_KEY:'test-only'}:{},client:()=>({responses:{create:async options=>{calls++;assert.equal(options.store,false);assert.equal(options.tools,undefined);assert.equal(options.input[0].content[1].image_url,photo);if(fail)throw Error('secret raw upstream details');return {output_text:JSON.stringify(result)};}}})});
 const req=body=>new Request('https://example.test/api/read-label',{method:'POST',headers:{'Content-Type':'application/json','X-Household-ID':A},body:JSON.stringify(body)});
 return {reader,req,get calls(){return calls;},get writes(){return writes;}};
}
test('AI requires authentication, membership, configuration and explicit photo consent before provider call',async()=>{
 for(const [opts,status] of [[{sub:null},401],[{home:false},403],[{key:false},503]]){const f=fixture(opts);assert.equal((await f.reader(f.req({photo,consent:true}))).status,status);assert.equal(f.calls,0);assert.equal(f.writes,0);}
 const f=fixture();for(const body of [{photo},{photo:'javascript:alert(1)',consent:true}])assert.equal((await f.reader(f.req(body))).status,400);assert.equal(f.calls,0);
});
test('AI proposals are bounded, whitelisted and never include inferred quantity, location or medical advice fields',async()=>{
 const f=fixture({result:{name:'Apple puree',labelText:'Apple puree 90g',food_type:'Puree',unit:'pouch',expiresOn:'unknown',quantity:99,location:'Fridge',safe:true}});const response=await f.reader(f.req({photo,consent:true}));assert.equal(response.status,200);const data=await response.json();assert.deepEqual(Object.keys(data.suggestions).sort(),['expiresOn','food_type','labelText','name','unit'].sort());assert.equal(data.suggestions.expiresOn,'');assert.equal(f.calls,1);
});
test('daily quota blocks provider call and provider failures do not leak details or save food',async()=>{
 const q=fixture({quota:false});assert.equal((await q.reader(q.req({photo,consent:true}))).status,429);assert.equal(q.calls,0);
 const f=fixture({fail:true});const response=await f.reader(f.req({photo,consent:true}));assert.equal(response.status,503);assert.equal(JSON.stringify(await response.json()).includes('secret'),false);
});
