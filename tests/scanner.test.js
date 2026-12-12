import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import bwipjs from 'bwip-js';
import {BarcodeDetector,prepareZXingModule} from 'barcode-detector/ponyfill';
import {PNG} from 'pngjs';
import {productCode,createCameraScanner} from '../public/scanner.js';
const require=createRequire(import.meta.url);
const detectorRequire=createRequire(require.resolve('barcode-detector/ponyfill'));
globalThis.ImageData=class ImageData {constructor(data,width,height){Object.assign(this,{data,width,height});}};
globalThis.DOMRectReadOnly=class DOMRectReadOnly {constructor(x,y,width,height){Object.assign(this,{x,y,width,height});}};
prepareZXingModule({overrides:{wasmBinary:new Uint8Array(await readFile(detectorRequire.resolve('zxing-wasm/reader/zxing_reader.wasm')))}});
async function detectFixture(bcid,text,rotate='N'){
 const png=PNG.sync.read(await bwipjs.toBuffer({bcid,text,scale:3,backgroundcolor:'FFFFFF',height:16,includetext:true,paddingwidth:12,paddingheight:12,rotate}));
 return new BarcodeDetector().detect(new ImageData(new Uint8ClampedArray(png.data),png.width,png.height));
}
for(const rotate of ['N','R','L','I'])test('classroom ponyfill reads a UPC-A barcode at rotation '+rotate,async()=>{
 assert.ok(['012345678905','0012345678905'].includes(productCode(await detectFixture('upca','012345678905',rotate))));
});
test('classroom detector reads the user product UPC-E, EAN-13 and EAN-8; QR is not a food barcode',async()=>{
 assert.equal(productCode(await detectFixture('upce','06746403')),'0067000004643');
 for(const [bcid,text] of [['ean13','5901234123457'],['ean8','96385074']])assert.equal(productCode(await detectFixture(bcid,text,'R')),text);
 assert.equal(productCode(await detectFixture('qrcode','https://example.test')),'');
});
function fixture({read=async()=>[],getMedia}={}){
 let time=0,stopped=0;const tasks=new Map();let sequence=0;const statuses=[],errors=[],results=[];
 const track={stop(){stopped++;}},stream={getTracks:()=>[track]};
 const video={readyState:4,videoWidth:1920,videoHeight:1080,srcObject:null,play:async()=>{}};
 const enqueue=(fn,ms)=>{const id=++sequence;tasks.set(id,{fn,ms});return id;};
 const scanner=createCameraScanner({engine:{BarcodeDetector:class {detect(source){assert.equal(source,video);return read(source);}}},media:{getUserMedia:getMedia||async function(){return stream;}},document:{createElement:()=>({getContext:()=>({drawImage(){}})})},now:()=>time,schedule:enqueue,unschedule:id=>tasks.delete(id),requestFrame:fn=>enqueue(fn,16),cancelFrame:id=>tasks.delete(id)});
 const callbacks={onStatus:t=>statuses.push(t),onResult:t=>results.push(t),onError:t=>errors.push(t)};
 return {scanner,video,callbacks,statuses,errors,results,tasks,get stopped(){return stopped;},set time(t){time=t;}};
}
test('no-result scanning offers help at 12s then releases camera at 45s',async()=>{
 const f=fixture();await f.scanner.start(f.video,f.callbacks);assert.match(f.statuses.at(-1),/Scanning/);
 await [...f.tasks.values()].find(t=>t.ms===12000).fn();assert.match(f.statuses.at(-1),/Still searching/);
 await [...f.tasks.values()].find(t=>t.ms===45000).fn();assert.match(f.errors.at(-1),/45 seconds/);assert.equal(f.stopped,1);assert.equal(f.video.srcObject,null);assert.equal(f.tasks.size,0);
});
test('leaving during camera permission request stops a late stream without starting decode',async()=>{
 let resolve,stopped=0,reads=0;const f=fixture({read:async()=>{reads++;return [];},getMedia:()=>new Promise(r=>{resolve=r;})});
 const start=f.scanner.start(f.video,f.callbacks);await new Promise(r=>setImmediate(r));f.scanner.stop();resolve({getTracks:()=>[{stop(){stopped++;}}]});await start;assert.equal(stopped,1);assert.equal(reads,0);assert.equal(f.video.srcObject,null);
});
test('cancelled in-flight decode cannot fill a barcode after leaving the screen',async()=>{
 let resolve;const f=fixture({read:()=>new Promise(r=>{resolve=r;})});await f.scanner.start(f.video,f.callbacks);const pending=[...f.tasks.values()].find(t=>t.ms===16).fn();await new Promise(r=>setImmediate(r));f.scanner.stop();resolve([{rawValue:'012345678905',format:'upc_a'}]);await pending;assert.deepEqual(f.results,[]);assert.equal(f.tasks.size,0);assert.equal(f.stopped,1);
});
