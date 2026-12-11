// Frames and uploaded barcode photos are decoded locally; none are sent to an API.
export const BARCODE_OPTIONS = Object.freeze({ formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E'], tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true, maxNumberOfSymbols: 1 });
export function productCode(results) {
  const result = results.find(r => r.isValid && /^\d{8,14}$/.test(r.text || ''));
  return result?.text || '';
}
export function createCameraScanner({engine,media,document,now=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),unschedule=id=>clearTimeout(id)}={}) {
  let generation=0,stream=null,video=null,timer=null,hintTimer=null;
  let ready;
  async function prepare(){
    if(!engine?.readBarcodes)throw Error('Scanner unavailable. Reload the page or enter the barcode manually.');
    ready ||= Promise.resolve(engine.prepareZXingModule({overrides:{locateFile:path=>path.endsWith('.wasm')?'/vendor/zxing_reader.wasm':path},fireImmediately:true})).catch(e=>{ready=null;throw e;});
    await ready;
  }
  function stop(){
    generation++;unschedule(timer);unschedule(hintTimer);timer=null;hintTimer=null;
    for(const track of stream?.getTracks()||[])track.stop();
    stream=null;if(video){video.srcObject=null;video=null;}
  }
  async function readPhoto(file){await prepare();return productCode(await engine.readBarcodes(file,BARCODE_OPTIONS));}
  async function start(preview,{onStatus,onResult,onError}){
    stop();const current=generation;video=preview;
    if(!media?.getUserMedia)throw Error('Camera is unavailable in this browser. Use a barcode photo or enter the digits.');
    onStatus('Preparing scanner…');await prepare();if(current!==generation)return;
    onStatus('Allow camera access to start scanning.');
    const opened=await media.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
    if(current!==generation){for(const track of opened.getTracks())track.stop();return;}
    stream=opened;preview.srcObject=opened;await preview.play();if(current!==generation)return;
    const track=opened.getVideoTracks?.()[0],caps=track?.getCapabilities?.();
    if(caps?.focusMode?.includes('continuous'))await track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});
    if(current!==generation)return;
    const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true});
    if(!context){stop();throw Error('Camera frames cannot be read here. Use a barcode photo.');}
    const started=now();let pass=0,frameFailures=0;
    onStatus('Scanning… Keep the full barcode sharp and leave white space at both ends.');
    hintTimer=schedule(()=>{if(current===generation)onStatus('Still searching. Move farther back until the bars are sharp, reduce glare, or use a barcode photo / enter the digits.');},12000);
    async function scan(){
      if(current!==generation)return;
      if(now()-started>45000){stop();onError('No readable barcode after 45 seconds. Try again, use a barcode photo, or enter the digits.');return;}
      if(preview.videoWidth&&preview.videoHeight){
        try{
          const crop=(pass++%2===0)?1:0.72,sw=preview.videoWidth*crop,sh=preview.videoHeight*crop;
          const scale=Math.min(1,1600/Math.max(sw,sh));canvas.width=Math.round(sw*scale);canvas.height=Math.round(sh*scale);
          context.drawImage(preview,(preview.videoWidth-sw)/2,(preview.videoHeight-sh)/2,sw,sh,0,0,canvas.width,canvas.height);
          const code=productCode(await engine.readBarcodes(context.getImageData(0,0,canvas.width,canvas.height),BARCODE_OPTIONS));
          if(current!==generation)return;
          frameFailures=0;
          if(code){stop();onResult(code);return;}
        }catch{if(current!==generation)return;if(++frameFailures>=3){stop();onError('The scanner could not read camera frames. Try a barcode photo or enter the digits.');return;}}
      }
      if(current===generation)timer=schedule(scan,200);
    }
    await scan();
  }
  return {start,stop,readPhoto};
}
