import {getApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getFirestore,collection,doc,getDoc,getDocs,query,where,addDoc,updateDoc,deleteDoc,setDoc,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {attachmentPicker,bindAttachmentPreview,uploadAttachments,renderAttachmentLinks} from './attachments-client.js';

const app=getApp(),auth=getAuth(app),db=getFirestore(app),$=id=>document.getElementById(id);
const OWNER='teACHgF4LPWK3L3pV11dkDDtbkf1';
let ctx={user:null,companyId:null,role:null},loaded=false,activeExt='';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const owner=()=>ctx.role==='owner';
const path=(name)=>ctx.companyId?collection(db,'companies',ctx.companyId,name):collection(db,name);
const documentPath=(name,id)=>ctx.companyId?doc(db,'companies',ctx.companyId,name,id):doc(db,name,id);
const dateNow=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const fmt=v=>v?.toDate?v.toDate().toLocaleString('en-MY',{dateStyle:'medium',timeStyle:'short'}):v?String(v):'—';
async function read(name){
 const snap=await getDocs(path(name));
 const companyRows=snap.docs.map(d=>({id:d.id,...d.data(),_source:ctx.companyId?'company':'root'}));
 const rootInventory=['tool_measurement','consumables','oil_register','equipment_records'];
 if(ctx.companyId&&ctx.user?.uid===OWNER&&rootInventory.includes(name)){
  const root=await getDocs(collection(db,name));
  return [...root.docs.map(d=>({id:d.id,...d.data(),_source:'root'})),...companyRows];
 }
 return companyRows;
}
async function writeLog(type,description){try{await addDoc(path('activity_logs'),{type,description,actorUid:ctx.user.uid,actorEmail:ctx.user.email||'',createdAt:serverTimestamp()})}catch(e){console.warn(e)}}
function content(html){const el=$('operationsHubContent');if(el){const warning=cache.errors?.length?'<div class="notice">Some records could not be loaded due to access or network errors: '+esc(cache.errors.map(x=>x.name+': '+x.message).join(' · '))+'</div>':'';el.innerHTML=warning+html}}
function stat(label,value){return '<div class="stat"><span class="muted">'+esc(label)+'</span><b>'+esc(value)+'</b></div>'}
function assets(){return [
 ...(cache.tool_measurement||[]).map(r=>({...r,_col:'tool_measurement',_label:(r.type==='measurement'?'Measurement · ':'Tool · ')+(r.name||r.id)})),
 ...(cache.consumables||[]).map(r=>({...r,_col:'consumables',_label:'Consumable · '+(r.name||r.id)})),
 ...(cache.oil_register||[]).map(r=>({...r,_col:'oil_register',_label:'Oil · '+(r.name||r.id)})),
 ...(cache.equipment_records||[]).map(r=>({...r,_col:'equipment_records',_label:'Equipment · '+((r.tools||[]).join(', ')||r.itemName||r.borrower||r.id)}))
]}
let cache={},editingInspectionId=null;
async function load(){
 const names=['tool_measurement','consumables','oil_register','equipment_records','inspection_records','maintenance_records','stocktake_sessions','task_assignments','equipment_documents','lost_damaged'];
 const vals=await Promise.all(names.map(async n=>{try{return [n,await read(n),null]}catch(e){return [n,[],{name:n,message:e.message}]}}));
 cache=Object.fromEntries(vals.map(([n,v])=>[n,v]));cache.errors=vals.filter(x=>x[2]).map(x=>x[2]);
}
function assetField(id){return '<div class="field"><label>LINK TO EXISTING INVENTORY ITEM</label><select id="'+id+'" required style="width:100%"><option value="">Choose existing asset…</option>'+assets().map(a=>'<option value="'+esc(a._col+'~'+a.id+'~'+(a._source||'company'))+'">'+esc(a._label)+'</option>').join('')+'</select><small class="hint">Linked to the existing record. No duplicate item is created.</small></div>'}
function assetLabel(ref){const [c,id,source]=String(ref||'').split('~');const a=assets().find(x=>x._col===c&&x.id===id&&(!source||x._source===source));return a?a._label:'Linked asset'}
function tab(id,label){const b=document.createElement('button');b.className='btn';b.type='button';b.dataset.opsTab=id;b.textContent=label;const alerts=document.querySelector('[data-ops-tab="alerts"]');if(alerts?.parentNode)alerts.parentNode.insertBefore(b,alerts);else $('operationsTabs')?.append(b)}
async function renderInspection(){
 const list=(cache.inspection_records||[]).slice().sort((a,b)=>String(b.inspectionDate||'').localeCompare(String(a.inspectionDate||'')));
 content('<div class="panel"><h3>INSPECTION & CERTIFICATION TRACKER</h3><p class="hint">Record physical inspection outcomes and the next inspection due date. Calibration remains in Tools & Measurement; files and certificates remain in Documents.</p><form id="extInspection"><div class="grid">'+assetField('extInspectAsset')+'<div class="field"><label>INSPECTION DATE</label><input id="extInspectDate" type="date" required value="'+dateNow()+'"></div><div class="field"><label>NEXT INSPECTION DUE</label><input id="extInspectDue" type="date" required></div><div class="field"><label>RESULT</label><select id="extInspectResult"><option value="passed">Passed</option><option value="conditional">Passed with actions</option><option value="failed">Failed</option></select></div><div class="field"><label>INSPECTOR</label><input id="extInspectBy" required></div><div class="field full"><label>FINDINGS / ACTION REQUIRED</label><input id="extInspectNotes"></div>'+attachmentPicker('extInspectFiles')+'</div><div class="row" style="gap:6px;margin-top:12px"><button id="extInspectionSave" class="btn primary" type="submit">Save Inspection</button><button id="extInspectionCancel" class="btn" type="button" hidden>Cancel Edit</button></div></form></div><div class="panel"><h3>INSPECTION HISTORY</h3>'+(list.length?list.map(r=>'<div class="movement-detail"><span>'+esc(String(r.result).toUpperCase())+' · '+esc(r.inspectionDate)+' · NEXT DUE '+esc(r.nextDue)+'</span><b>'+esc(r.assetLabel)+'</b><small class="hint">Inspector: '+esc(r.inspector)+' · '+esc(r.notes||'No notes')+'</small>'+renderAttachmentLinks(r.attachments)+'<div class="row" style="gap:5px;margin-top:6px"><button class="btn" style="padding:4px 8px;font-size:11px;min-height:28px" data-ext-edit-inspection="'+esc(r.id)+'">Edit</button>'+(owner()?'<button class="btn danger" style="padding:4px 8px;font-size:11px;min-height:28px" data-ext-delete-inspection="'+esc(r.id)+'">Delete</button>':'')+'</div>'+'</div>').join(''):'<p class="hint">No inspections recorded.</p>')+'</div>');
 bindAttachmentPreview('extInspectFiles');
 $('extInspectionCancel').onclick=()=>{editingInspectionId=null;renderInspection()};
 $('extInspection').onsubmit=async e=>{e.preventDefault();const ref=$('extInspectAsset').value,d=$('extInspectDate').value,due=$('extInspectDue').value;if(!ref||due<d)return alert('Next inspection date must be on or after inspection date.');try{const payload={assetRef:ref,assetLabel:assetLabel(ref),inspectionDate:d,nextDue:due,result:$('extInspectResult').value,inspector:$('extInspectBy').value.trim(),notes:$('extInspectNotes').value.trim(),updatedAt:serverTimestamp()};if(editingInspectionId){const attachments=await uploadAttachments('inspection',editingInspectionId,'extInspectFiles');await updateDoc(documentPath('inspection_records',editingInspectionId),{...payload,attachments:[...((cache.inspection_records||[]).find(x=>x.id===editingInspectionId)?.attachments||[]),...attachments]});await writeLog('inspection_updated','Inspection updated: '+assetLabel(ref));editingInspectionId=null}else{const recordRef=doc(path('inspection_records'));const attachments=await uploadAttachments('inspection',recordRef.id,'extInspectFiles');await setDoc(recordRef,{...payload,attachments,createdBy:ctx.user.uid,createdAt:serverTimestamp()});await writeLog('inspection_recorded','Inspection recorded: '+assetLabel(ref))}await load();renderInspection()}catch(err){alert('Save failed: '+err.message)}};
}
async function renderMaintenance(){
 const list=(cache.maintenance_records||[]).slice().sort((a,b)=>String(b.serviceDate||'').localeCompare(String(a.serviceDate||'')));
 content('<div class="panel"><h3>MAINTENANCE & REPAIR HISTORY</h3><p class="hint">Stores service work, breakdowns and costs. Does not alter equipment condition or movement records.</p><form id="extMaintenance"><div class="grid">'+assetField('extMaintAsset')+'<div class="field"><label>WORK TYPE</label><select id="extMaintType"><option>Preventive Maintenance</option><option>Repair</option><option>Breakdown</option><option>Routine Service</option></select></div><div class="field"><label>SERVICE DATE</label><input id="extMaintDate" type="date" required value="'+dateNow()+'"></div><div class="field"><label>NEXT SERVICE DUE</label><input id="extMaintDue" type="date"></div><div class="field"><label>COST (OPTIONAL)</label><input id="extMaintCost" type="number" min="0" step="0.01"></div><div class="field"><label>TECHNICIAN / VENDOR</label><input id="extMaintBy"></div><div class="field full"><label>WORK DETAILS</label><input id="extMaintDetails" required></div>'+attachmentPicker('extMaintFiles')+'</div><button class="btn primary" style="margin-top:12px">Save Maintenance</button></form></div><div class="panel"><h3>SERVICE HISTORY</h3>'+(list.length?list.map(r=>'<div class="movement-detail"><span>'+esc(r.type)+' · '+esc(r.serviceDate)+(r.nextDue?' · NEXT '+esc(r.nextDue):'')+'</span><b>'+esc(r.assetLabel)+'</b><small class="hint">'+esc(r.details)+' · '+esc(r.performedBy||'—')+(r.cost!==null&&r.cost!==undefined?' · Cost '+Number(r.cost).toFixed(2):'')+'</small>'+renderAttachmentLinks(r.attachments)+(owner()?'<button class="btn danger" data-ext-delete-maintenance="'+esc(r.id)+'">Delete</button>':'')+'</div>').join(''):'<p class="hint">No maintenance records.</p>')+'</div>');
 bindAttachmentPreview('extMaintFiles');
 $('extMaintenance').onsubmit=async e=>{e.preventDefault();const ref=$('extMaintAsset').value,d=$('extMaintDate').value,due=$('extMaintDue').value,cost=$('extMaintCost').value;if(!ref||(due&&due<d)||cost!==''&&(!Number.isFinite(Number(cost))||Number(cost)<0))return alert('Check asset, dates and cost.');try{const recordRef=doc(path('maintenance_records'));const attachments=await uploadAttachments('maintenance',recordRef.id,'extMaintFiles');await setDoc(recordRef,{assetRef:ref,assetLabel:assetLabel(ref),type:$('extMaintType').value,serviceDate:d,nextDue:due||'',cost:cost===''?null:Number(cost),performedBy:$('extMaintBy').value.trim(),details:$('extMaintDetails').value.trim(),attachments,createdBy:ctx.user.uid,createdAt:serverTimestamp()});await writeLog('maintenance_logged','Maintenance logged: '+assetLabel(ref));await load();renderMaintenance()}catch(err){alert('Save failed: '+err.message)}};
}
async function renderStocktake(){
 const sessions=(cache.stocktake_sessions||[]).slice().sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0)),s=sessions[0],items=s?.items||[];
 content('<div class="panel"><h3>STOCK TAKE & PHYSICAL VERIFICATION</h3><p class="hint">Creates a snapshot of inventory and compares it with the physical count. It never edits or deletes the original stock records.</p><form id="extStocktake"><div class="field"><label>STOCK TAKE NAME</label><input id="extStockTitle" required placeholder="e.g. December site verification"></div>'+attachmentPicker('extStockFiles')+'<button class="btn primary" style="margin-top:10px">Create Stock Take</button></form></div>'+(s?'<div class="panel"><h3>'+esc(s.title)+'</h3><p class="hint">'+esc(fmt(s.createdAt))+' · '+items.length+' inventory lines</p>'+renderAttachmentLinks(s.attachments)+(owner()?'<button class="btn danger" data-ext-delete-stocktake="'+esc(s.id)+'">Delete Stock Take</button>':'')+ '<div class="stats" style="flex-wrap:wrap">'+stat('FOUND',items.filter(x=>x.status==='found').length)+stat('MISSING',items.filter(x=>x.status==='missing').length)+stat('DAMAGED',items.filter(x=>x.status==='damaged').length)+stat('UNCHECKED',items.filter(x=>x.status==='unchecked').length)+'</div>'+(items.map((x,i)=>'<div class="movement-detail"><span>'+esc(String(x.status).toUpperCase())+'</span><b>'+esc(x.label)+'</b><div class="row" style="margin-top:7px"><button class="btn" data-ext-stock="'+i+'" data-state="found">Found</button><button class="btn" data-ext-stock="'+i+'" data-state="missing">Missing</button><button class="btn" data-ext-stock="'+i+'" data-state="damaged">Damaged</button><button class="btn" data-ext-stock="'+i+'" data-state="unchecked">Reset</button></div></div>').join('')||'<p class="hint">No items were available at the time of this stock take.</p>')+'</div>':'<div class="panel"><p class="hint">No stock take created yet.</p></div>')+'<div class="panel"><h3>PREVIOUS STOCK TAKES</h3>'+(sessions.length>1?sessions.slice(1).map(x=>'<div class="movement-detail"><b>'+esc(x.title)+'</b><small class="hint">'+esc(fmt(x.createdAt))+' · '+(x.items||[]).length+' lines</small>'+(owner()?'<button class="btn danger" data-ext-delete-stocktake="'+esc(x.id)+'">Delete</button>':'')+'</div>').join(''):'<p class="hint">No previous sessions.</p>')+'</div>');
 bindAttachmentPreview('extStockFiles');
 $('extStocktake').onsubmit=async e=>{e.preventDefault();const list=assets().map(a=>({assetRef:a._col+'~'+a.id+'~'+(a._source||'company'),label:a._label,status:'unchecked'}));if(!list.length)return alert('No inventory records found.');try{const recordRef=doc(path('stocktake_sessions'));const attachments=await uploadAttachments('stocktake',recordRef.id,'extStockFiles');await setDoc(recordRef,{title:$('extStockTitle').value.trim(),items:list,attachments,createdBy:ctx.user.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});await writeLog('stocktake_created','Stock take created');await load();renderStocktake()}catch(err){alert('Create failed: '+err.message)}};
}
async function renderTasks(){
 const list=(cache.task_assignments||[]).slice().sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0)),members=owner()?await read('members').catch(()=>[]):[];
 const visible=list.filter(t=>owner()||t.assigneeUid===ctx.user.uid||t.createdBy===ctx.user.uid);
 content((owner()?'<div class="panel"><h3>ASSIGN WORK TO TEAM</h3><form id="extTask"><div class="grid"><div class="field"><label>TASK TITLE</label><input id="extTaskTitle" required></div><div class="field"><label>ASSIGNEE</label><select id="extTaskAssignee" required><option value="">Choose team member…</option>'+members.filter(m=>m.active!==false&&m.uid!==ctx.user.uid).map(m=>'<option value="'+esc(m.uid)+'" data-email="'+esc(m.email||'')+'">'+esc(m.name||m.fullName||m.email||m.uid)+'</option>').join('')+'</select></div><div class="field"><label>DUE DATE</label><input id="extTaskDue" type="date"></div><div class="field full"><label>INSTRUCTIONS</label><input id="extTaskDetails"></div>'+attachmentPicker('extTaskFiles')+'</div><button class="btn primary" style="margin-top:12px">Assign Task</button></form></div>':'')+'<div class="panel"><h3>'+(owner()?'TEAM TASKS':'MY ASSIGNED TASKS')+'</h3>'+(visible.length?visible.map(t=>'<div class="movement-detail"><span>'+esc(String(t.status||'pending').toUpperCase())+(t.dueDate?' · DUE '+esc(t.dueDate):'')+'</span><b>'+esc(t.title)+'</b><small class="hint">'+esc(t.description||'')+' · '+esc(t.assigneeEmail||'')+'</small>'+renderAttachmentLinks(t.attachments)+(t.status!=='completed'&&(owner()||t.assigneeUid===ctx.user.uid)?'<button class="btn primary" data-ext-task="'+esc(t.id)+'" style="margin-top:7px">Mark Completed</button>':'')+(owner()?'<button class="btn danger" data-ext-delete-task="'+esc(t.id)+'">Delete Task</button>':'')+'</div>').join(''):'<p class="hint">No assigned tasks.</p>')+'</div>');
 if(owner()){bindAttachmentPreview('extTaskFiles');$('extTask').onsubmit=async e=>{e.preventDefault();const sel=$('extTaskAssignee'),opt=sel.selectedOptions[0];if(!sel.value)return;try{const recordRef=doc(path('task_assignments'));const attachments=await uploadAttachments('tasks',recordRef.id,'extTaskFiles');await setDoc(recordRef,{title:$('extTaskTitle').value.trim(),description:$('extTaskDetails').value.trim(),assigneeUid:sel.value,assigneeEmail:opt.dataset.email||'',dueDate:$('extTaskDue').value||'',status:'pending',attachments,createdBy:ctx.user.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});await writeLog('task_assigned','Task assigned: '+$('extTaskTitle').value.trim());await load();renderTasks()}catch(err){alert('Assign failed: '+err.message)}};}
}
async function renderNotifications(){
 const alerts=[],today=new Date();const add=(type,name,date)=>alerts.push({type,name,date});
 (cache.equipment_records||[]).forEach(r=>{if(r.expectedReturnDate&&!r.returnedAt&&new Date(r.expectedReturnDate)<today)add('OVERDUE RETURN',r.borrower||'Equipment movement',r.expectedReturnDate)});
 (cache.tool_measurement||[]).filter(r=>r.type==='measurement'&&r.dueDate).forEach(r=>{const d=Math.ceil((new Date(r.dueDate+'T00:00:00')-new Date(today.toDateString()))/86400000);if(d<=30)add(d<0?'CALIBRATION OVERDUE':'CALIBRATION DUE',r.name,r.dueDate)});
 (cache.equipment_documents||[]).filter(r=>r.expiryDate).forEach(r=>{const d=Math.ceil((new Date(r.expiryDate+'T00:00:00')-new Date(today.toDateString()))/86400000);if(d<=30)add(d<0?'DOCUMENT EXPIRED':'DOCUMENT REVIEW DUE',r.title,r.expiryDate)});
 (cache.inspection_records||[]).forEach(r=>{const d=Math.ceil((new Date(r.nextDue+'T00:00:00')-new Date(today.toDateString()))/86400000);if(r.nextDue&&d<=30)add(d<0?'INSPECTION OVERDUE':'INSPECTION DUE',r.assetLabel,r.nextDue)});
 (cache.maintenance_records||[]).forEach(r=>{const d=Math.ceil((new Date(r.nextDue+'T00:00:00')-new Date(today.toDateString()))/86400000);if(r.nextDue&&d<=30)add(d<0?'MAINTENANCE OVERDUE':'MAINTENANCE DUE',r.assetLabel,r.nextDue)});
 (cache.task_assignments||[]).filter(t=>(owner()||t.assigneeUid===ctx.user.uid||t.createdBy===ctx.user.uid)&&t.status!=='completed'&&t.dueDate).forEach(t=>{const d=Math.ceil((new Date(t.dueDate+'T00:00:00')-new Date(today.toDateString()))/86400000);if(d<=7)add(d<0?'TASK OVERDUE':'TASK DUE SOON',t.title,t.dueDate)});
 (cache.consumables||[]).forEach(r=>{if(Number(r.minimumQuantity)>0&&Number(r.quantity)<=Number(r.minimumQuantity))add('LOW CONSUMABLE STOCK',r.name,'Qty '+r.quantity+' / Min '+r.minimumQuantity)});
 (cache.oil_register||[]).forEach(r=>{if(Number(r.minStall)>0&&Number(r.stall)<=Number(r.minStall))add('LOW OIL STOCK · STALL',r.name,'Qty '+r.stall+' / Min '+r.minStall);if(Number(r.minChemical)>0&&Number(r.chemicalStorage)<=Number(r.minChemical))add('LOW OIL STOCK · CHEMICAL',r.name,'Qty '+r.chemicalStorage+' / Min '+r.minChemical)});
 (cache.lost_damaged||[]).filter(r=>r.status!=='resolved').forEach(r=>add(String(r.type||'').toUpperCase()+' EQUIPMENT',r.itemName,r.status||'Open'));
 content('<div class="panel"><h3>NOTIFICATION CENTRE</h3><p class="hint">One consolidated list for existing stock, return, document and calibration alerts plus the new inspection, maintenance and task reminders. Alerts refresh when this screen opens; background push notifications are not enabled.</p>'+(alerts.length?alerts.map(a=>'<div class="movement-detail"><span>'+esc(a.type)+' · '+esc(a.date)+'</span><b>'+esc(a.name)+'</b></div>').join(''):'<p class="hint">No active alerts.</p>')+'</div>');
}
async function openTab(id){activeExt=id;try{await load();if(id==='inspection')return renderInspection();if(id==='maintenance')return renderMaintenance();if(id==='stocktake')return renderStocktake();if(id==='tasks')return renderTasks();if(id==='notifications')return renderNotifications()}catch(err){content('<div class="notice">Module failed to load: '+esc(err.message)+'</div>')}}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-ops-tab]');if(!b)return;
 const id=b.dataset.opsTab;if(!['inspection','maintenance','stocktake','tasks','notifications'].includes(id))return;
 e.preventDefault();e.stopImmediatePropagation();document.querySelectorAll('[data-ops-tab]').forEach(x=>x.classList.toggle('primary',x===b));await openTab(id);
},true);
$('operationsHubContent')?.addEventListener('click',async e=>{
 const editInspection=e.target.closest('[data-ext-edit-inspection]');if(editInspection){const rec=(cache.inspection_records||[]).find(x=>x.id===editInspection.dataset.extEditInspection);if(!rec)return;editingInspectionId=rec.id;await renderInspection();const asset=$('extInspectAsset');if([...asset.options].some(o=>o.value===rec.assetRef))asset.value=rec.assetRef;$('extInspectDate').value=rec.inspectionDate||dateNow();$('extInspectDue').value=rec.nextDue||'';$('extInspectResult').value=rec.result||'passed';$('extInspectBy').value=rec.inspector||'';$('extInspectNotes').value=rec.notes||'';$('extInspectionSave').textContent='Update Inspection';$('extInspectionCancel').hidden=false;$('extInspection').scrollIntoView({behavior:'smooth',block:'start'});return;}
 const del=e.target.closest('[data-ext-delete-inspection],[data-ext-delete-maintenance],[data-ext-delete-stocktake],[data-ext-delete-task]');if(del){if(!owner())return alert('Only the Owner can delete records.');if(!confirm('Delete this record permanently?'))return;const key=del.dataset.extDeleteInspection?'inspection_records':del.dataset.extDeleteMaintenance?'maintenance_records':del.dataset.extDeleteStocktake?'stocktake_sessions':'task_assignments';const id=del.dataset.extDeleteInspection||del.dataset.extDeleteMaintenance||del.dataset.extDeleteStocktake||del.dataset.extDeleteTask;try{await deleteDoc(documentPath(key,id));await writeLog('extension_record_deleted','Deleted '+key+' record');await openTab(activeExt)}catch(err){alert('Delete failed: '+err.message)}return;}
 const s=e.target.closest('[data-ext-stock]');if(s){const sessions=(cache.stocktake_sessions||[]).slice().sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0)),session=sessions[0],i=Number(s.dataset.extStock);if(!session||!session.items?.[i])return;const items=session.items.map((x,n)=>n===i?{...x,status:s.dataset.state}:x);try{await updateDoc(documentPath('stocktake_sessions',session.id),{items,updatedAt:serverTimestamp()});await writeLog('stocktake_item_checked','Stock take item marked '+s.dataset.state);await openTab('stocktake')}catch(err){alert('Update failed: '+err.message)}}
 const t=e.target.closest('[data-ext-task]');if(t){const task=(cache.task_assignments||[]).find(x=>x.id===t.dataset.extTask);if(!task||(!owner()&&task.assigneeUid!==ctx.user.uid))return;try{await updateDoc(documentPath('task_assignments',task.id),{status:'completed',completedBy:ctx.user.uid,completedAt:serverTimestamp(),updatedAt:serverTimestamp()});await writeLog('task_completed','Task completed: '+task.title);await openTab('tasks')}catch(err){alert('Update failed: '+err.message)}}
});
onAuthStateChanged(auth,async user=>{
 ctx={user,companyId:null,role:null};if(!user)return;
 try{
  if(user.uid===OWNER){
   ctx.role='owner';
   // Prefer the already-linked workspace account. A query by ownerUid can return
   // more than one legacy company and must not silently fall back to root records.
   const account=await getDoc(doc(db,'accounts',user.uid));
   if(account.exists()&&account.data().active===true&&account.data().companyId){
    const linkedId=String(account.data().companyId);
    const company=await getDoc(doc(db,'companies',linkedId));
    if(company.exists()&&company.data().ownerUid===user.uid)ctx.companyId=linkedId;
   }
   if(!ctx.companyId){
    const matches=await getDocs(query(collection(db,'companies'),where('ownerUid','==',user.uid)));
    if(matches.size===1)ctx.companyId=matches.docs[0].id;
   }
   if(ctx.companyId){
    // Wait for the main app's owner membership link before loading workspace data.
    for(let attempt=0;attempt<10;attempt++){
     const member=await getDoc(doc(db,'companies',ctx.companyId,'members',user.uid));
     if(member.exists()&&member.data().active){ctx.role=member.data().role||'owner';break}
     await new Promise(resolve=>setTimeout(resolve,300));
    }
   }
  }else{
   const a=await getDoc(doc(db,'accounts',user.uid));
   if(a.exists()&&a.data().active){
    ctx.companyId=a.data().companyId||null;
    if(ctx.companyId){
     const m=await getDoc(doc(db,'companies',ctx.companyId,'members',user.uid));
     if(m.exists()&&m.data().active)ctx.role=m.data().role;
    }
   }
  }
 }catch(e){console.warn('Extension context:',e.message)}
 if(!loaded){loaded=true;const tabs=[['inspection','Inspection & Certification'],['maintenance','Maintenance & Repair'],['stocktake','Stock Take'],['tasks','Task Assignment']];tabs.forEach(([id,label])=>tab(id,label));const old=document.querySelector('[data-ops-tab="alerts"]');if(old){old.dataset.opsTab='notifications';old.textContent='Notifications'}}
});
