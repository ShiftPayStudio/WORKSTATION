import {getApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL='https://yocvddrvfvwhxkksmrha.supabase.co';
const SUPABASE_PUBLIC_KEY='sb_publishable_tnmPqgIwU-qul5d9lwQuVQ_A0RlPDBd';
const BUCKET='workstation-attachments';
const API=()=>String(window.WORKSTATION_ATTACHMENTS_API||document.querySelector('meta[name="workstation-attachments-api"]')?.content||SUPABASE_URL+'/functions/v1/workstation-attachments').replace(/\/$/,'');
const supabase=createClient(SUPABASE_URL,SUPABASE_PUBLIC_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const MAX=25*1024*1024;
const attachmentImageCache=new Map();
const TYPES=new Set(['image/jpeg','image/png','image/webp','image/heic','application/pdf','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']);
const EXT_TYPES={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',heic:'image/heic',pdf:'application/pdf',txt:'text/plain',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
function mimeType(file){if(TYPES.has(file.type))return file.type;const ext=String(file.name||'').split('.').pop().toLowerCase();return EXT_TYPES[ext]||''}
function escapeHtml(value){return String(value??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
export function attachmentPicker(id,label='ATTACH PHOTOS / FILES'){
 return '<div class="field full"><label>'+label+'</label><input id="'+id+'" type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,.jpg,.jpeg,.png,.webp,.heic,.pdf,.txt,.docx,.xlsx"><small class="hint">Multiple files · Original quality (no compression) · Maximum 25 MB per file.</small><div id="'+id+'Preview" class="preview"></div></div>';
}
export function previewAttachments(inputId){
 const input=document.getElementById(inputId),preview=document.getElementById(inputId+'Preview');
 if(!input||!preview)return;
 const files=[...(input.files||[])];
 preview.innerHTML=files.map(f=>'<div class="movement-detail"><b>'+escapeHtml(f.name)+'</b><small class="hint">'+Math.ceil(f.size/1024)+' KB</small></div>').join('');
}
export const bindAttachmentPreview=previewAttachments;
export async function uploadAttachments(module,recordId,inputId){
 const input=document.getElementById(inputId),files=[...(input?.files||[])];
 if(!files.length)return [];
 const api=API();
 const user=getAuth(getApp()).currentUser;
 if(!user)throw new Error('Sila log masuk semula sebelum muat naik fail.');
 const checked=files.map(file=>({file,type:mimeType(file)}));
 for(const {file,type} of checked){
  if(!type)throw new Error('Jenis fail tidak disokong: '+file.name);
  if(!file.size||file.size>MAX)throw new Error('Setiap fail mesti tidak melebihi 25 MB: '+file.name);
 }
 const token=await user.getIdToken();
 const uploaded=[];
 for(const {file,type} of checked){
  const response=await fetch(api+'/upload?module='+encodeURIComponent(module)+'&recordId='+encodeURIComponent(recordId),{
   method:'POST',
   headers:{authorization:'Bearer '+token,'x-file-name':encodeURIComponent(file.name),'x-file-type':type,'x-file-size':String(file.size)}
  });
  const result=await response.json().catch(()=>({error:'Invalid upload preparation response.'}));
  if(!response.ok)throw new Error(result.error||'Could not prepare upload for '+file.name);
  const {error}=await supabase.storage.from(BUCKET).uploadToSignedUrl(result.path,result.uploadToken,file,{contentType:type,upsert:false});
  if(error)throw new Error('Upload failed for '+file.name+': '+error.message);
  uploaded.push({id:result.id,module,recordId,fileName:result.fileName||file.name,mimeType:type,size:file.size,path:result.path,url:result.url,provider:'supabase'});
 }
 return uploaded;
}
export async function createSharedAttachmentUrl(item){
 const id=String(item?.id||''),module=String(item?.module||''),recordId=String(item?.recordId||'');
 if(!id||!module||!recordId)throw new Error('Shared photo metadata is incomplete.');
 const user=getAuth(getApp()).currentUser;
 if(!user)throw new Error('Sila log masuk semula sebelum berkongsi gambar.');
 const token=await user.getIdToken();
 const endpoint=API()+'/share-file/'+encodeURIComponent(module)+'/'+encodeURIComponent(recordId)+'/'+encodeURIComponent(id);
 const response=await fetch(endpoint,{method:'POST',headers:{authorization:'Bearer '+token},cache:'no-store'});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||!data.signedUrl)throw new Error(data.error||'Tidak dapat menyediakan pautan gambar perkongsian.');
 return data.signedUrl;
}
export async function getAttachmentBlobUrl(item){
 const storedUrl=String(item?.url||'');
 const id=String(item?.id||'');
 const module=String(item?.module||'');
 const recordId=String(item?.recordId||'');
 const candidates=[];
 if(storedUrl)candidates.push(storedUrl);
 // Rebuild the secure endpoint for older records whose saved URL may point at a stale host/path.
 if(id&&module&&recordId){
  const canonical=API()+'/file/'+encodeURIComponent(module)+'/'+encodeURIComponent(recordId)+'/'+encodeURIComponent(id);
  if(!candidates.includes(canonical))candidates.push(canonical);
 }
 if(!candidates.length)throw new Error('Photo link and file identity are missing.');
 const cacheKey=candidates.join('|');
 if(attachmentImageCache.has(cacheKey))return attachmentImageCache.get(cacheKey);
 const pending=(async()=>{
  const user=getAuth(getApp()).currentUser;
  if(!user)throw new Error('Sign in again to view this photo.');
  const token=await user.getIdToken();
  let lastError;
  for(const endpoint of candidates){
   try{
    const response=await fetch(endpoint,{headers:{authorization:'Bearer '+token},cache:'no-store'});
    if(!response.ok){
     const data=await response.json().catch(()=>({}));
     lastError=new Error(data.error||('Photo access failed (HTTP '+response.status+').'));
     continue;
    }
    const data=await response.json();
    if(!data.signedUrl){lastError=new Error('Secure photo link was not returned.');continue;}
    const fileResponse=await fetch(data.signedUrl,{cache:'no-store'});
    if(!fileResponse.ok){lastError=new Error('Photo download failed (HTTP '+fileResponse.status+').');continue;}
    const blob=await fileResponse.blob();
    if(!blob.size)throw new Error('The stored photo is empty.');
    return URL.createObjectURL(blob);
   }catch(error){lastError=error}
  }
  throw lastError||new Error('Could not connect to the secure photo service.');
 })();
 attachmentImageCache.set(cacheKey,pending);
 try{return await pending}catch(error){attachmentImageCache.delete(cacheKey);throw error}
}
export function renderAttachmentLinks(items){
 if(!Array.isArray(items)||!items.length)return '';
 return '<div class="movement-detail"><span>ATTACHMENTS · '+items.length+'</span>'+items.map(a=>'<div class="row" style="gap:7px;margin-top:6px"><button class="btn" type="button" data-ws-attachment="'+escapeHtml(a.url||'')+'" data-ws-name="'+escapeHtml(a.fileName||a.originalName||'attachment')+'">'+escapeHtml(a.fileName||a.originalName||'Open attachment')+'</button><small class="hint">'+Math.ceil((a.size||0)/1024)+' KB</small></div>').join('')+'</div>';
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
   let blob;
   if((response.headers.get('content-type')||'').includes('application/json')){
    const data=await response.json();
    if(!data.signedUrl)throw new Error('Secure download link was not returned.');
    const fileResponse=await fetch(data.signedUrl);
    if(!fileResponse.ok)throw new Error('Storage download failed.');
    blob=await fileResponse.blob();
   }else blob=await response.blob();
   const objectUrl=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=objectUrl;a.download=button.dataset.wsName||'attachment';document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
  }catch(error){alert(error.message||'Download failed.')}
  finally{button.disabled=false;button.textContent=original;}
 });
}
