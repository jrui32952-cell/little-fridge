import { TYPE_LABELS, quantityLabel } from './options.js';
import { createCameraScanner } from './scanner.js';
const access = await window.fridgeAuthReady;
const $ = s => document.querySelector(s);
let items=[], selected=null, editId=null, photo='', used=false, busy=false;
const form=$('#food-form'), optional=$('#optional-form');
function message(id,text='',error=false){$(id).textContent=text;$(id).dataset.error=String(error);}
function notice(text){message('#notice',text);setTimeout(()=>message('#notice'),4500);}
const scanner=createCameraScanner({engine:window.FridgeBarcode,media:navigator.mediaDevices,document});
function stopCamera(){scanner.stop();$('#scanner-freeze').hidden=true;$('#scanner-video').hidden=true;$('#camera-start').hidden=false;$('#camera-stop').hidden=true;}
function view(id){if(!access)return;if(id!=='barcode-view')stopCamera();for(const s of document.querySelectorAll('main>section'))s.hidden=s.id!==id;$('#account-bar').hidden=id!=='inventory-view';window.scrollTo(0,0);}
for(const b of document.querySelectorAll('[data-back]'))b.onclick=()=>view('inventory-view');
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>view(b.dataset.view);
async function api(url,options={}){
 if(!access)throw Error('Sign in to access your care space.');
 const response=await fetch(url,{...options,headers:{...options.headers,...await access.headers()},cache:'no-store',signal:AbortSignal.timeout(url==='/api/read-label'?35000:15000)});
 const data=await response.json().catch(()=>({error:response.status===401?'Sign in again to continue.':'The service returned an unexpected response. Please retry.'}));
 if(!response.ok){if(response.status===401||response.status===403){notice(response.status===401?'Sign in again to continue.':'Your access to this care space is unavailable.');}throw Error(data.error||'Request could not be completed.');}
 return data;
}
async function task(button,fn,status){if(busy)return;busy=true;button.disabled=true;try{await fn();}catch(e){message(status,e.name==='TimeoutError'?'Connection timed out. Please retry.':e.message,true);}finally{busy=false;button.disabled=false;}}
const fmt=d=>d?new Date(d+'T12:00:00').toLocaleDateString('en-CA',{day:'numeric',month:'short'}):'';
function imageOrPlaceholder(data,large=false){if(data){const img=document.createElement('img');img.src=data;img.alt='Food photo';img.className=large?'':'card-photo';return img;}const span=document.createElement('span');span.textContent=large?'Food photo':'Photo';span.className=large?'':'card-photo';return span;}
function render(){
 const query=$('#food-search').value.trim().toLowerCase(),location=$('#location-filter').value,type=$('#type-filter').value,recipient=$('#recipient-filter').value.trim().toLowerCase();
 const matches=items.filter(i=>(used?i.quantity===0:i.quantity>0)&&(!query||i.name.toLowerCase().includes(query))&&(!location||i.location===location)&&(!type||i.food_type===type)&&(!recipient||(i.recipient||'').toLowerCase().includes(recipient)));
 const list=$('#food-list');list.replaceChildren();
 for(const item of matches){const card=document.createElement('button');card.className='food-card';card.setAttribute('aria-label','Open '+item.name);card.append(imageOrPlaceholder(item.photo));const copy=document.createElement('div');copy.className='card-copy';const title=document.createElement('h2');title.textContent=item.name;const qty=document.createElement('p');qty.textContent=item.quantity===0?'0 · Used up':quantityLabel(item.quantity,item.unit);const meta=document.createElement('small');meta.textContent=item.location+(item.recipient?' · For '+item.recipient:'');copy.append(title,qty,meta);const date=document.createElement('span');date.className='card-date';date.textContent=item.preparedOn?'Prepared '+fmt(item.preparedOn):'Preparation date not entered';card.append(copy,date);card.onclick=()=>detail(item);list.append(card);}
 $('#empty-state').hidden=items.length!==0;$('#no-results').hidden=items.length===0||matches.length>0;list.hidden=matches.length===0;
}
async function load(){message('#list-status','Loading food…');try{items=await api('/api/fridge-items');render();message('#list-status');}catch(e){$('#food-list').replaceChildren();$('#empty-state').hidden=true;$('#no-results').hidden=true;message('#list-status',e.message+' Use Refresh to try again.',true);}}
function detail(item){selected=item;$('#detail-name').textContent=item.name;$('#detail-recipient').textContent=[item.recipient?'For '+item.recipient:'',item.preparedOn?'Prepared '+fmt(item.preparedOn):''].filter(Boolean).join(' · ');$('#detail-photo').replaceChildren(imageOrPlaceholder(item.photo,true));$('#detail-meta').textContent=quantityLabel(item.quantity,item.unit)+' · '+item.location;$('#detail-note').textContent='Type: '+(TYPE_LABELS[item.food_type]||item.food_type)+(item.note?'\nNote: '+item.note:'');$('#detail-updated').textContent=item.updatedAt?'Updated '+new Date(item.updatedAt).toLocaleString():'';$('#remove-food').hidden=access.role!=='admin';view('detail-view');}
function start(){editId=null;photo='';form.reset();optional.reset();message('#form-status');message('#save-status');setPhoto();view('add-view');}
function setPhoto(){const img=$('#photo-preview');img.hidden=!photo;$('#photo-placeholder').hidden=!!photo;if(photo)img.src=photo;else img.removeAttribute('src');}
function edit(item){editId=item._id;photo=item.photo||'';for(const f of form.elements)if(f.name)f.value=item[f.name]??'';for(const f of optional.elements)if(f.name)f.value=item[f.name]??'';setPhoto();view('form-view');}
$('#add-food').onclick=start;
$('#manual-method').onclick=()=>view('form-view');
$('#photo-method').onclick=async()=>{view('photo-view');message('#photo-status','Checking AI availability…');$('#read-label').disabled=true;try{const status=await api('/api/read-label');$('#read-label').disabled=!status.available;message('#photo-status');if(!status.available)message('#photo-status','AI is not configured for this site yet. You can upload and save a photo or enter details manually.');}catch(e){message('#photo-status',e.message,true);}};
$('#barcode-method').onclick=()=>view('barcode-view');
$('#lookup-manual').onclick=()=>view('form-view');
$('#replace-photo').onclick=()=>$('#photo-input').click();
$('#remove-photo').onclick=()=>{photo='';setPhoto();message('#photo-status','Photo removed from this draft.');};
$('#photo-continue').onclick=()=>view('form-view');
$('#photo-input').onchange=async event=>{const file=event.target.files[0];if(!file)return;message('#photo-status');try{if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10000000)throw Error('Choose a JPG, PNG or WebP photo under 10 MB.');const bitmap=await createImageBitmap(file);const scale=Math.min(1,800/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);photo=canvas.toDataURL('image/jpeg',.65);bitmap.close();if(photo.length>400000){photo='';throw Error('Choose a smaller photo.');}setPhoto();message('#photo-status','Photo ready. Review details before saving.');}catch(e){message('#photo-status',e.message,true);}event.target.value='';};
$('#status-filter').onchange=()=>{used=$('#status-filter').value==='used';render();};
$('#filter-open').onclick=()=>view('filter-view');
$('#apply-filters').onclick=()=>{render();view('inventory-view');};
for(const button of document.querySelectorAll('[data-clear-filters]'))button.onclick=()=>{for(const id of ['food-search','location-filter','type-filter','recipient-filter'])$('#'+id).value='';render();view('inventory-view');};
$('#refresh-list').onclick=load;
$('#cancel-edit').onclick=()=>view('add-view');
form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;const q=Number(form.elements.quantity.value);if(!Number.isInteger(q)||q<0||q>999){message('#form-status','Enter a whole quantity from 0 to 999.',true);return;}view('optional-view');};
optional.onsubmit=e=>{e.preventDefault();task($('#save-food'),async()=>{const fields={...Object.fromEntries(new FormData(form)),...Object.fromEntries(new FormData(optional)),photo};fields.quantity=Number(fields.quantity);const saved=await api('/api/fridge-item'+(editId?'?id='+editId:''),{method:editId?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(fields)});await load();detail(saved);notice('Food saved');},'#save-status');};
$('#edit-details').onclick=()=>edit(selected);
$('#quantity-open').onclick=()=>{$('#quantity-food').textContent=selected.name+' · '+selected.unit;$('#quantity-value').value=selected.quantity;message('#quantity-status');$('#quantity-dialog').showModal();};
$('#quantity-cancel').onclick=()=>$('#quantity-dialog').close();
async function quantity(q,button){await task(button,async()=>{if(!Number.isInteger(q)||q<0||q>999)throw Error('Enter a whole quantity from 0 to 999.');const saved=await api('/api/fridge-item?id='+selected._id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({...selected,quantity:q})});$('#quantity-dialog').close();await load();detail(saved);notice(q===0?'Marked Used up. Record kept.':'Quantity saved');},'#quantity-status');}
$('#quantity-save').onclick=()=>quantity($('#quantity-value').value.trim()===''?NaN:Number($('#quantity-value').value),$('#quantity-save'));
$('#quantity-used').onclick=()=>quantity(0,$('#quantity-used'));
$('#remove-food').onclick=()=>{$('#delete-dialog').showModal();message('#delete-status');};
$('#cancel-delete').onclick=()=>$('#delete-dialog').close();
$('#confirm-delete').onclick=()=>task($('#confirm-delete'),async()=>{await api('/api/fridge-item?id='+selected._id,{method:'DELETE'});$('#delete-dialog').close();await load();view('inventory-view');notice('Record deleted');},'#delete-status');
let memberToRemove=null;
async function loadMembers(){
 message('#members-status','Loading members…');$('#member-list').replaceChildren();$('#pending-invites').replaceChildren();$('#invite-open').hidden=access?.role!=='admin';
 try{const data=await api('/api/members');for(const member of data.members){const row=document.createElement('div');row.className='member-row';const text=document.createElement('p');text.textContent=member.name+(member.you&&member.name!=='You'?' (you)':'')+' · '+(member.role==='admin'?'Administrator':'Caregiver');row.append(text);if(member.removable){const button=document.createElement('button');button.textContent='Remove '+member.name;button.onclick=()=>{memberToRemove=member.id;$('#member-target').textContent=member.name;message('#member-remove-status');$('#member-dialog').showModal();};row.append(button);}$('#member-list').append(row);}
 for(const invite of data.invitations||[]){const row=document.createElement('div');row.className='member-row';const text=document.createElement('p');text.textContent=invite.label+' · Invitation pending';const cancel=document.createElement('button');cancel.textContent='Cancel invitation';cancel.onclick=()=>task(cancel,async()=>{await api('/api/members',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'cancel',invitationId:invite.id})});await loadMembers();},'#members-status');row.append(text,cancel);$('#pending-invites').append(row);}message('#members-status');}catch(e){message('#members-status',e.message,true);}
}
$('#members-open').onclick=()=>{view('members-view');return loadMembers();};
$('#invite-open').onclick=()=>{$('#invite-form').reset();$('#invite-result').hidden=true;$('#invite-form').hidden=false;message('#invite-status');view('invite-view');};
$('#invite-form').onsubmit=e=>{e.preventDefault();task(e.submitter,async()=>{const data=await api('/api/members',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'invite',label:$('#invite-label').value})});$('#invite-link').value=location.origin+'/#invite='+data.token;$('#invite-result').hidden=false;$('#invite-form').hidden=true;message('#invite-status','Invitation created. Expires '+new Date(data.expiresAt).toLocaleString());await loadMembers();},'#invite-status');};
$('#copy-invite').onclick=async()=>{try{await navigator.clipboard.writeText($('#invite-link').value);message('#invite-status','Link copied. Share it privately with your caregiver.');}catch{message('#invite-status','Select the invitation link and copy it.');}};
$('#member-remove-cancel').onclick=()=>$('#member-dialog').close();
$('#member-remove-confirm').onclick=()=>task($('#member-remove-confirm'),async()=>{await api('/api/members',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'remove',memberId:memberToRemove})});$('#member-dialog').close();await loadMembers();},'#member-remove-status');
let suggestions=null;
$('#read-label').onclick=()=>task($('#read-label'),async()=>{if(!photo)throw Error('Choose a label photo first.');message('#photo-status','Reading visible label text…');const data=await api('/api/read-label',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({photo,consent:true})});suggestions=data.suggestions;$('#label-text').textContent=suggestions.labelText||'No readable label text. Enter details manually.';view('label-view');message('#photo-status');},'#photo-status');
$('#label-apply').onclick=()=>{if(!suggestions)return;for(const key of ['name','food_type','unit'])if(suggestions[key])form.elements[key].value=suggestions[key];if(suggestions.expiresOn)optional.elements.expiresOn.value=suggestions.expiresOn;view('form-view');message('#form-status','Check the AI suggestions. Quantity, location and recipient must be entered by you.');};
function barcodeFound(code,frame){stopCamera();if(frame){const canvas=$('#scanner-freeze');canvas.width=frame.width;canvas.height=frame.height;canvas.getContext('2d').drawImage(frame,0,0);canvas.hidden=false;}$('#barcode-number').value=code;message('#camera-status','Barcode found. Choose Find product to look it up.');}
$('#camera-start').onclick=async()=>{
 stopCamera();$('#camera-start').hidden=true;$('#camera-stop').hidden=false;const video=$('#scanner-video');video.hidden=false;
 try{await scanner.start(video,{onStatus:text=>message('#camera-status',text),onResult:barcodeFound,onError:text=>{stopCamera();message('#camera-status',text,true);}});}
 catch(e){stopCamera();message('#camera-status',e.name==='NotAllowedError'?'Camera access was denied. Use a barcode photo or enter the digits.':e.message||'Camera unavailable. Use a barcode photo or enter the digits.',true);}
};
$('#camera-stop').onclick=()=>{stopCamera();message('#camera-status','Camera stopped. You can use a photo or enter the barcode below.');};
$('#barcode-photo-open').onclick=()=>{stopCamera();$('#barcode-photo').click();};
$('#barcode-photo').onchange=async event=>{
 const file=event.target.files[0];if(!file)return;stopCamera();const button=$('#barcode-photo-open');button.disabled=true;message('#camera-status','Reading barcode photo on this device…');
 try{if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10000000)throw Error('Choose a JPG, PNG or WebP photo under 10 MB.');const bitmap=await createImageBitmap(file);let frame;try{const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);frame=ctx.getImageData(0,0,canvas.width,canvas.height);}finally{bitmap.close();}const code=await scanner.readPhoto(frame);if(!code)throw Error('No readable product barcode in this photo. Show the whole barcode sharply, reduce glare, or enter the digits.');barcodeFound(code);}
 catch(e){message('#camera-status',e.message||'Barcode photo could not be read. Enter the digits below.',true);}finally{button.disabled=false;event.target.value='';}
};
window.addEventListener('pagehide',stopCamera);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera();});
$('#barcode-form').onsubmit=e=>{e.preventDefault();task(e.submitter,async()=>{message('#barcode-status','Looking up product…');const code=$('#barcode-number').value.trim();if(!/^\d{8,14}$/.test(code))throw Error('Enter an 8–14 digit barcode.');const response=await fetch('https://world.openfoodfacts.org/api/v2/product/'+code+'.json?fields=product_name,product_name_en',{signal:AbortSignal.timeout(12000)});if(response.status===404)throw Error('Product not found in Open Food Facts. Enter details manually.');if(!response.ok)throw Error('Product lookup is unavailable. Enter food manually.');const data=await response.json();if(data.status!==1)throw Error('Product not found. Try another barcode or enter food manually.');form.elements.name.value=data.product?.product_name_en||data.product?.product_name||'';view('form-view');message('#form-status','Product name from Open Food Facts. Check all details and enter the household quantity.');message('#barcode-status');},'#barcode-status');};
if(access){const name=$('#household-select').selectedOptions[0]?.textContent||'Our family';for(const p of document.querySelectorAll('.space-summary'))p.textContent=name+' · '+(access.role==='admin'?'Administrator':'Caregiver');$('#inventory-view .space-summary').textContent='';await load();}
