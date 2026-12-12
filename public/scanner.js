// Camera pipeline adapted from the classroom demo:
// https://github.com/ixd-system-design/barcode/blob/main/src/main.js
// Same ponyfill, default detector, direct detect(video), and animation-frame loop.
export function productCode(results) {
  return results.find(r => ['ean_13','ean_8','upc_a','upc_e'].includes(r.format) && /^\d{8,14}$/.test(r.rawValue || ''))?.rawValue || '';
}
export function createCameraScanner({engine,media,document,now=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),unschedule=id=>clearTimeout(id),requestFrame=fn=>requestAnimationFrame(fn),cancelFrame=id=>cancelAnimationFrame(id)}={}) {
  let generation=0,stream=null,video=null,frameId=null,hintTimer=null,timeout=null,detector;
  function stop(){
    generation++;cancelFrame(frameId);unschedule(hintTimer);unschedule(timeout);
    frameId=hintTimer=timeout=null;
    for(const track of stream?.getTracks()||[])track.stop();
    stream=null;if(video){video.srcObject=null;video=null;}
  }
  function prepare(){
    if(!engine?.BarcodeDetector)throw Error('Scanner unavailable. Reload the page or enter the barcode manually.');
    detector ||= new engine.BarcodeDetector();
    return detector;
  }
  async function readPhoto(image){return productCode(await prepare().detect(image));}
  async function start(preview,{onStatus,onResult,onError}){
    stop();const current=generation;video=preview;
    if(!media?.getUserMedia)throw Error('Camera is unavailable in this browser. Use a barcode photo or enter the digits.');
    onStatus('Allow camera access to start scanning.');
    const opened=await media.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(current!==generation){for(const track of opened.getTracks())track.stop();return;}
    stream=opened;preview.srcObject=opened;await preview.play();if(current!==generation)return;
    prepare();let failures=0;
    onStatus('Scanning… Keep the full barcode sharp and leave white space at both ends.');
    hintTimer=schedule(()=>{if(current===generation)onStatus('Still searching. Keep the barcode sharp, reduce glare, or use a barcode photo / enter the digits.');},12000);
    timeout=schedule(()=>{if(current===generation){stop();onError('No readable barcode after 45 seconds. Try again, use a barcode photo, or enter the digits.');}},45000);
    async function scan(){
      if(current!==generation)return;
      if(preview.readyState>=4){
        try{
          // Let the teacher's library handle the original video; no custom crop or resize.
          const code=productCode(await detector.detect(preview));
          if(current!==generation)return;
          failures=0;
          if(code){
            let freeze;
            try{freeze=document.createElement('canvas');freeze.width=preview.videoWidth;freeze.height=preview.videoHeight;freeze.getContext('2d').drawImage(preview,0,0);}catch{freeze=null;}
            stop();onResult(code,freeze);return;
          }
        }catch(error){
          if(current!==generation)return;
          if(++failures>=3){stop();onError('The scanner could not read camera frames. Try a barcode photo or enter the digits.');return;}
        }
      }
      if(current===generation)frameId=requestFrame(scan);
    }
    frameId=requestFrame(scan);
  }
  return {start,stop,readPhoto};
}
