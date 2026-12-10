import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMembershipHandlers, digest, memberId } from '../server/membership.js';
const A='aaaaaaaaaaaaaaaaaaaaaaaa',I='bbbbbbbbbbbbbbbbbbbbbbbb',token='ab'.repeat(32),date=new Date('2026-12-10T12:00:00Z');
function fixture(sub='owner'){
 const home={_id:A,ownerSub:'owner',name:'Test care space',members:[{sub:'owner',role:'admin'},{sub:'helper',role:'caregiver',name:'Sam'}],invitations:[{_id:I,tokenHash:digest(token),label:'Evening caregiver',status:'pending',expiresAt:new Date(date.getTime()+100000)}]};
 const writes=[];
 const active=filter=>{if(filter.invitations){const m=filter.invitations.$elemMatch;return home.invitations.some(i=>i.tokenHash===m.tokenHash&&i.status===m.status&&i.expiresAt>m.expiresAt.$gt);}return filter._id===A&&home.members.some(m=>m.sub===filter['members.sub']);};
 const homes={findOne:filter=>({lean:async()=>active(filter)?structuredClone(home):null}),updateOne:async(filter,update,opts)=>{writes.push({filter,update,opts});if(update.$pull)home.members=home.members.filter(m=>m.sub!==update.$pull.members.sub);return {modifiedCount:1};},findOneAndUpdate:async(filter,update,opts)=>{writes.push({filter,update,opts});if(!active(filter)||home.members.some(m=>m.sub===filter['members.sub'].$ne))return null;home.members.push(update.$push.members);home.invitations[0].status='accepted';return home;}};
 let connected=0;
 const handlers=createMembershipHandlers({identify:async()=>sub?{sub}:null,connect:async()=>{connected++;},homes,now:()=>date});
 const request=(body,method='POST',id=A)=>new Request('https://example.test/api/members',{method,headers:{'X-Household-ID':id,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})});
 return {home,writes,handlers,request,get connected(){return connected;}};
}
test('anonymous and non-member cannot enumerate members or create invitations',async()=>{
 for(const sub of [null,'outsider']){const f=fixture(sub);assert.equal((await f.handlers.members(f.request({},'GET'))).status,sub?403:401);assert.equal((await f.handlers.members(f.request({action:'invite',label:'Sam'}))).status,sub?403:401);assert.equal(f.writes.length,0);if(!sub)assert.equal(f.connected,0);}
});
test('caregiver can list roles but cannot invite, remove or cancel; subs and token hashes stay private',async()=>{
 const f=fixture('helper');const res=await f.handlers.members(f.request({},'GET'));const data=await res.json();assert.equal(data.members.length,2);assert.equal(data.invitations.length,0);assert.equal(JSON.stringify(data).includes('tokenHash'),false);assert.equal(data.members.some(m=>m.sub),false);
 for(const action of ['invite','remove','cancel'])assert.equal((await f.handlers.members(f.request({action,label:'Test'}))).status,403);
 assert.equal(f.writes.length,0);
});
test('administrator creates a random expiring invitation storing only its hash',async()=>{
 const f=fixture();const response=await f.handlers.members(f.request({action:'invite',label:'Morning caregiver'}));assert.equal(response.status,201);const data=await response.json();assert.match(data.token,/^[a-f\d]{64}$/);assert.equal(new Date(data.expiresAt)-date,48*3600000);const saved=f.writes[0].update.$push.invitations;assert.equal(saved.tokenHash,digest(data.token));assert.equal(saved.token,undefined);assert.equal(saved.status,'pending');
});
test('acceptance is one use, fixed caregiver role and cannot escalate or consume an expired invitation',async()=>{
 const f=fixture('new-helper');const preview=await f.handlers.join(f.request({action:'preview',token}));assert.deepEqual(await preview.json(),{name:'Test care space',role:'caregiver'});assert.equal(f.writes.length,0);
 const response=await f.handlers.join(f.request({action:'accept',token,name:'Taylor',role:'admin'}));assert.equal(response.status,200);assert.equal(f.home.members.at(-1).role,'caregiver');assert.equal(f.home.invitations[0].status,'accepted');assert.equal((await f.handlers.join(f.request({action:'accept',token,name:'Again'}))).status,410);
 const expired=fixture('new-helper');expired.home.invitations[0].expiresAt=new Date(0);assert.equal((await expired.handlers.join(expired.request({action:'accept',token,name:'Test'}))).status,410);
});
test('owner cannot be removed; removing a caregiver leaves inventory untouched and uses admin guarded write',async()=>{
 const f=fixture();assert.equal((await f.handlers.members(f.request({action:'remove',memberId:memberId('owner')}))).status,400);
 assert.equal((await f.handlers.members(f.request({action:'remove',memberId:memberId('helper')}))).status,200);assert.equal(f.home.members.length,1);assert.deepEqual(f.writes[0].filter.members,{$elemMatch:{sub:'owner',role:'admin'}});
});
test('existing member cannot redeem invitation again or overwrite their administrator role',async()=>{
 const f=fixture();assert.equal((await f.handlers.join(f.request({action:'accept',token,name:'Owner'}))).status,409);assert.equal(f.writes.length,0);assert.equal(f.home.members[0].role,'admin');
});
