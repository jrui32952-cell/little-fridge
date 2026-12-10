import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8'),source=await readFile(new URL('../public/auth.js',import.meta.url),'utf8');
const token='ab'.repeat(32);
async function setup(authenticated=true){
 const dom=new JSDOM(html,{url:'https://example.test/#invite='+token,runScripts:'outside-only'});const w=dom.window;let signedIn=0;const calls=[];
 w.auth0={createAuth0Client:async()=>({isAuthenticated:async()=>authenticated,loginWithRedirect:async()=>{signedIn++;},getTokenSilently:async()=>'test-only',logout:async()=>{}})};
 w.fetch=async(url,opts={})=>{calls.push({url,opts});if(url==='/api/auth-config')return Response.json({domain:'test.auth0.com',clientId:'spa',audience:'api'});if(url==='/api/invitation')return Response.json({name:'Test care space',role:'caregiver'});throw Error('Unexpected request');};
 w.eval(source);await w.fridgeAuthReady;return {dom,w,calls,get signedIn(){return signedIn;}};
}
test('invitation survives sign-in, strips token from URL and does not grant access before acceptance',async()=>{
 const f=await setup(false);try{assert.equal(f.w.location.hash,'');assert.equal(f.w.sessionStorage.getItem('fridge-invitation'),token);assert.equal(f.w.document.querySelector('#join-view').hidden,false);assert.equal(f.w.document.querySelector('#inventory-view').hidden,true);f.w.document.querySelector('#join-sign-in').click();await Promise.resolve();assert.equal(f.signedIn,1);assert.equal(f.calls.length,1);}finally{f.dom.window.close();}
});
test('signed-in invite preview requires explicit acceptance and displays care space role',async()=>{
 const f=await setup();try{assert.equal(f.calls.length,2);assert.equal(JSON.parse(f.calls[1].opts.body).action,'preview');assert.equal(f.w.document.querySelector('#join-accept').hidden,false);assert.match(f.w.document.querySelector('#join-summary').textContent,/Test care space.*caregiver/);assert.equal(f.w.document.querySelector('#inventory-view').hidden,true);}finally{f.dom.window.close();}
});
