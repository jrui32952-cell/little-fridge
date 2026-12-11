import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import bwipjs from 'bwip-js';
import {prepareZXingModule,readBarcodes} from 'zxing-wasm/reader';
import {BARCODE_OPTIONS,productCode,createCameraScanner} from '../public/scanner.js';
const require=createRequire(import.meta.url);
prepareZXingModule({overrides:{wasmBinary:new Uint8Array(await readFile(require.resolve('zxing-wasm/reader/zxing_reader.wasm')))}});
for(const rotate of ['N','R','L','I'])test('real WASM decoder reads a UPC-A barcode at rotation '+rotate,async()=>{
 const bytes=await bwipjs.toBuffer({bcid:'upca',text:'012345678905',scale:3,backgroundcolor:'FFFFFF',height:16,includetext:true,paddingwidth:12,paddingheight:12,rotate});
 const results=await readBarcodes(new Uint8Array(bytes),BARCODE_OPTIONS);
 assert.ok(['012345678905','0012345678905'].includes(productCode(results)));
});
test('real decoder handles EAN-13, EAN-8 and rejects non-product QR data',async()=>{
 for(const [bcid,text] of [['ean13','5901234123457'],['ean8','96385074']]){const image=await bwipjs.toBuffer({bcid,text,scale:3,backgroundcolor:'FFFFFF',height:16,paddingwidth:12,paddingheight:12,rotate:'R'});assert.equal(productCode(await readBarcodes(new Uint8Array(image),BARCODE_OPTIONS)),text);}
 const qr=await bwipjs.toBuffer({bcid:'qrcode',text:'https://example.test',scale:3,backgroundcolor:'FFFFFF',padding:10});assert.equal(productCode(await readBarcodes(new Uint8Array(qr),BARCODE_OPTIONS)),'');
 assert.equal(productCode([{text:'012345678905',isValid:false}]),'');
});
function fixture({read=async()=>[],getMedia}={}){
 let time=0,stopped=0;const tasks=new Map();let sequence=0;const statuses=[],errors=[],results=[];
 const track={stop(){stopped++;}},stream={getTracks:()=>[track]};
 const video={videoWidth:1920,videoHeight:1080,srcObject:null,play:async()=>{}};
 const scanner=createCameraScanner({engine:{prepareZXingModule:async()=>{},readBarcodes:read},media:{getUserMedia:getMedia||async function(){return stream;}},document:{createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({})})})},now:()=>time,schedule:(fn,ms)=>{const id=++sequence;tasks.set(id,{fn,ms});return id;},unschedule:id=>tasks.delete(id)});
 const callbacks={onStatus:t=>statuses.push(t),onResult:t=>results.push(t),onError:t=>errors.push(t)};
 return {scanner,video,callbacks,statuses,errors,results,tasks,get stopped(){return stopped;},set time(t){time=t;}};
}
test('no-result scanning offers help at 12s then releases camera at 45s',async()=>{
 const f=fixture();await f.scanner.start(f.video,f.callbacks);assert.match(f.statuses.at(-1),/Scanning/);
 await [...f.tasks.values()].find(t=>t.ms===12000).fn();assert.match(f.statuses.at(-1),/Still searching/);
 f.time=46000;await [...f.tasks.values()].find(t=>t.ms===200).fn();assert.match(f.errors.at(-1),/45 seconds/);assert.equal(f.stopped,1);assert.equal(f.video.srcObject,null);assert.equal(f.tasks.size,0);
});
test('leaving during camera permission request stops a late stream without starting decode',async()=>{
 let resolve,stopped=0,reads=0;const f=fixture({read:async()=>{reads++;return [];},getMedia:()=>new Promise(r=>{resolve=r;})});
 const start=f.scanner.start(f.video,f.callbacks);await new Promise(r=>setImmediate(r));f.scanner.stop();resolve({getTracks:()=>[{stop(){stopped++;}}]});await start;assert.equal(stopped,1);assert.equal(reads,0);assert.equal(f.video.srcObject,null);
});
test('cancelled in-flight decode cannot fill a barcode after leaving the screen',async()=>{
 let resolve;const f=fixture({read:()=>new Promise(r=>{resolve=r;})});const start=f.scanner.start(f.video,f.callbacks);await new Promise(r=>setImmediate(r));f.scanner.stop();resolve([{text:'012345678905',isValid:true}]);await start;assert.deepEqual(f.results,[]);assert.equal(f.tasks.size,0);assert.equal(f.stopped,1);
});
