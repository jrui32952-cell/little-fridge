import { TYPE_LABELS, quantityLabel } from './options.js';
const access = await window.fridgeAuthReady;
const $ = s => document.querySelector(s);
let items=[], selected=null, editId=null, photo='', used=false, busy=false;
const form=$('#food-form'), optional=$('#optional-form');
function message(id,text='',error=false){$(id).textContent=text;$(id).dataset.error=String(error);}
function notice(text){message('#notice',text);setTimeout(()=>message('#notice'),4500);}
function view(id){if(!access)return;for(const s of document.querySelectorAll('main>section'))s.hidden=s.id!==id;$('#account-bar').hidden=id!=='inventory-view';window.scrollTo(0,0);}
for(const b of document.querySelectorAll('[data-back]'))b.onclick=()=>view('inventory-view');
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>view(b.dataset.view);
async function api(url,options={}){
 if(!access)throw Error('Sign in to access your care space.');
 const response=await fetch(url,{...options,headers:{...options.headers,...await access.headers()},cache:'no-store',signal:AbortSignal.timeout(15000)});
 const data=await response.json();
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
$('#photo-method').onclick=()=>view('photo-view');
$('#barcode-method').onclick=()=>view('barcode-view');
$('#lookup-manual').onclick=()=>view('form-view');
$('#replace-photo').onclick=()=>$('#photo-input').click();
$('#remove-photo').onclick=()=>{photo='';setPhoto();message('#photo-status','Photo removed from this draft.');};
$('#photo-continue').onclick=()=>view('form-view');
$('#photo-input').onchange=async event=>{const file=event.target.files[0];if(!file)return;message('#photo-status');try{if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10000000)throw Error('Choose a JPG, PNG or WebP photo under 10 MB.');const bitmap=await createImageBitmap(file);const scale=Math.min(1,800/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);photo=canvas.toDataURL('image/jpeg',.65);bitmap.close();if(photo.length>400000){photo='';throw Error('Choose a smaller photo.');}setPhoto();message('#photo-status','Photo ready. Review details before saving.');}catch(e){message('#photo-status',e.message,true);}event.target.value='';};
$('#status-filter').onchange=()=>{used=$('#status-filter').value==='used';render();};
$('#filter-open').onclick=()=>view('filter-view');
$('#apply-filters').onclick=()=>{render();view('inventory-view');};
$('#clear-filters').onclick=()=>{for(const id of ['food-search','location-filter','type-filter','recipient-filter'])$('#'+id).value='';render();view('inventory-view');};
$('#refresh-list').onclick=load;
$('#cancel-edit').onclick=()=>view('add-view');
form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;const q=Number(form.elements.quantity.value);if(!Number.isInteger(q)||q<0||q>999){message('#form-status','Enter a whole quantity from 0 to 999.',true);return;}view('optional-view');};
optional.onsubmit=e=>{e.preventDefault();task($('#save-food'),async()=>{const fields={...Object.fromEntries(new FormData(form)),...Object.fromEntries(new FormData(optional)),photo};fields.quantity=Number(fields.quantity);const saved=await api('/api/fridge-item'+(editId?'?id='+editId:''),{method:editId?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(fields)});await load();detail(saved);notice('Food saved');},'#save-status');};
$('#edit-details').onclick=()=>edit(selected);
$('#quantity-open').onclick=()=>{$('#quantity-food').textContent=selected.name+' · '+selected.unit;$('#quantity-value').value=selected.quantity;message('#quantity-status');$('#quantity-dialog').showModal();};
$('#quantity-cancel').onclick=()=>$('#quantity-dialog').close();
async function quantity(q,button){await task(button,async()=>{if(!Number.isInteger(q)||q<0||q>999)throw Error('Enter a whole quantity from 0 to 999.');const saved=await api('/api/fridge-item?id='+selected._id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({...selected,quantity:q})});$('#quantity-dialog').close();await load();detail(saved);notice(q===0?'Marked Used up. Record kept.':'Quantity saved');},'#quantity-status');}
$('#quantity-save').onclick=()=>quantity(Number($('#quantity-value').value),$('#quantity-save'));
$('#quantity-used').onclick=()=>quantity(0,$('#quantity-used'));
$('#remove-food').onclick=()=>{$('#delete-dialog').showModal();message('#delete-status');};
$('#cancel-delete').onclick=()=>$('#delete-dialog').close();
$('#confirm-delete').onclick=()=>task($('#confirm-delete'),async()=>{await api('/api/fridge-item?id='+selected._id,{method:'DELETE'});$('#delete-dialog').close();await load();view('inventory-view');notice('Record deleted');},'#delete-status');
$('#members-open').onclick=async()=>{view('members-view');message('#members-status','Loading members…');try{const data=await api('/api/members');const list=$('#member-list');list.replaceChildren();for(const member of data.members){const row=document.createElement('div');row.className='member-row';row.textContent=(member.you?'You':member.name)+' · '+(member.role==='admin'?'Administrator':'Caregiver');list.append(row);}message('#members-status');}catch(e){message('#members-status',e.message,true);}};
$('#barcode-form').onsubmit=e=>{e.preventDefault();task(e.submitter,async()=>{message('#barcode-status','Looking up product…');const code=$('#barcode-number').value.trim();if(!/^\d{8,14}$/.test(code))throw Error('Enter an 8–14 digit barcode.');const response=await fetch('https://world.openfoodfacts.org/api/v2/product/'+code+'.json?fields=product_name,product_name_en',{signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('Product lookup is unavailable. Enter food manually.');const data=await response.json();if(data.status!==1)throw Error('Product not found. Try another barcode or enter food manually.');form.elements.name.value=data.product?.product_name_en||data.product?.product_name||'';view('form-view');message('#form-status','Product name from Open Food Facts. Check all details and enter the household quantity.');message('#barcode-status');},'#barcode-status');};
if(access){const name=$('#household-select').selectedOptions[0]?.textContent||'Our family';for(const p of document.querySelectorAll('.space-summary'))p.textContent=name+' · '+(access.role==='admin'?'Administrator':'Caregiver');$('#inventory-view .space-summary').textContent='';await load();}
