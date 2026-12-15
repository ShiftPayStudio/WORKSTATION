import {getApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

const API=()=>String(window.WORKSTATION_ATTACHMENTS_API||document.querySelector('meta[name="workstation-attachments-api"]')?.content||'').replace(/\/$/,'');
const MAX=25*1024*1024;
const TYPES=new Set(['image/jpeg','image/png','image/webp','image/heic','application/pdf','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']);
export function attachmentPicker(id,label='ATTACH PHOTOS / FILES'){
 return '<div class="field full"><label>'+label+'</label><input id="'+id+'" type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,application/pdf,.txt,.docx,.xlsx"><small class="hint">Multiple files · Original quality (no compression) · Maximum 25 MB per file.</small><div id="'+id+'Preview" class="preview"></div></div>';
}
export function previewAttachments(inputId){
 const input=document.getElementById(inputId),preview=document.getElementById(inputId+'Preview');
 if(!input||!preview)return;
 const files=[...(input.files||[])];
 preview.innerHTML=files.map(f=>'<div class="movement-detail"><b>'+String(f.name).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))+'</b><small class="hint">'+Math.ceil(f.size/1024)+' KB</small></div>').join('');
}
export async function uploadAttachments(module,recordId,inputId){
 const input=document.getElementById(inputId),files=[...(input?.files||[])];
 if(!files.length)return [];
 const api=API();
 if(!api)throw new Error('Attachment storage belum disambungkan. Fail tidak dimuat naik dan rekod tidak akan ditandakan lengkap.');
 const user=getAuth(getApp()).currentUser;
 if(!user)throw new Error('Sila log masuk semula sebelum muat naik fail.');
 for(const file of files){
  if(!TYPES.has(file.type))throw new Error('Jenis fail tidak disokong: '+file.name);
  if(!file.size||file.size>MAX)throw new Error('Setiap fail mesti tidak melebihi 25 MB: '+file.name);
 }
 const token=await user.getIdToken();
 const uploaded=[];
 for(const file of files){
  const response=await fetch(api+'/upload?module='+encodeURIComponent(module)+'&recordId='+encodeURIComponent(recordId),{
   method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/octet-stream','x-file-name':encodeURIComponent(file.name),'x-file-type':file.type},body:file
  });
  const result=await response.json().catch(()=>({error:'Invalid upload response.'}));
  if(!response.ok)throw new Error(result.error||'Upload failed for '+file.name);
  uploaded.push({...result,url:api+result.url,originalName:file.name});
 }
 return uploaded;
}
function esc(value){
 return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
export function renderAttachmentLinks(items){
 if(!Array.isArray(items)||!items.length)return '';
 return '<div class="movement-detail"><span>ATTACHMENTS · '+items.length+'</span>'+items.map(a=>'<div class="row" style="gap:7px;margin-top:6px"><button class="btn" type="button" data-ws-attachment="'+esc(a.url||'')+'" data-ws-name="'+esc(a.fileName||a.originalName||'attachment')+'">'+esc(a.fileName||a.originalName||'Open attachment')+'</button><small class="hint">'+Math.ceil((a.size||0)/1024)+' KB</small></div>').join('')+'</div>';
}
if(!window.__workstationAttachmentDownloadBound){
 window.__workstationAttachmentDownloadBound=true;
 document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-ws-attachment]');
  if(!button)return;
  const original=button.textContent;
  button.disabled=true;button.textContent='Preparing download…';
  try{
   const user=getAuth(getApp()).currentUser;
   if(!user)throw new Error('Sign in again to download this file.');
   const token=await user.getIdToken();
   const response=await fetch(button.dataset.wsAttachment,{headers:{authorization:'Bearer '+token}});
   if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||'Download failed.');}
   const blob=await response.blob(),objectUrl=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=objectUrl;a.download=button.dataset.wsName||'attachment';document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
  }catch(error){alert(error.message||'Download failed.')}
  finally{button.disabled=false;button.textContent=original;}
 });
}
