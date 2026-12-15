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
export function renderAttachmentLinks(items){
 if(!Array.isArray(items)||!items.length)return '';
 return '<div class="movement-detail"><span>ATTACHMENTS · '+items.length+'</span>'+items.map(a=>'<div class="row" style="gap:7px;margin-top:6px"><a class="btn" href="'+String(a.url||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;')+'" target="_blank" rel="noopener">'+String(a.fileName||a.originalName||'Open attachment').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))+'</a><small class="hint">'+Math.ceil((a.size||0)/1024)+' KB</small></div>').join('')+'</div>';
}
export function bindAttachmentPreview(inputId){
 const input=document.getElementById(inputId);
 if(input)input.addEventListener('change',()=>previewAttachments(inputId));
}
