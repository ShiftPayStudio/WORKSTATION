import {getApp,initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signOut,deleteUser} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getFirestore,collection,doc,getDoc,getDocs,setDoc,updateDoc,addDoc,deleteDoc,serverTimestamp,Timestamp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const firebaseConfig={apiKey:"AIzaSyByckIp0pCJU7nOTXsUN8qcTWruSQLiH-U",authDomain:"workstation-43811.firebaseapp.com",projectId:"workstation-43811",storageBucket:"workstation-43811.firebasestorage.app",messagingSenderId:"355401270198",appId:"1:355401270198:web:d6f0f8757565f24d427717",measurementId:"G-MXQKNR8VLF"};
const app=getApp(),auth=getAuth(app),db=getFirestore(app);
const joinApp=initializeApp(firebaseConfig,'workstation-team-join'),joinAuth=getAuth(joinApp),joinDb=getFirestore(joinApp);
const $=id=>document.getElementById(id);
let ctx={user:null,companyId:null,role:null,companyName:''};
const companyPath=(name)=>collection(db,'companies',ctx.companyId,name);
const memberPath=(uid)=>doc(db,'companies',ctx.companyId,'members',uid);
const invitationPath=(code)=>doc(db,'companies',ctx.companyId,'invitations',code);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function logActivity(type,description,extra={}) {
 if(!ctx.companyId||!ctx.user)return Promise.resolve();
 return addDoc(companyPath('activity_logs'),{type,description,actorUid:ctx.user.uid,actorEmail:ctx.user.email||'',createdAt:serverTimestamp(),...extra}).catch(err=>console.warn('Activity log unavailable:',err.message));
}
window.workstationLogActivity=logActivity;
function showTeamPanel() {
 const panel=$('teamManagementPanel');
 if(panel)panel.hidden=ctx.role!=='owner'||!ctx.companyId;
}
function showJoinError(message) {
 const el=$('joinCompanyError');el.hidden=false;el.textContent=message;
}
async function loadTeam() {
 const list=$('teamMembersList');if(!list)return;
 if(ctx.role!=='owner'||!ctx.companyId){list.textContent='Only the Company Owner can manage members.';return}
 list.textContent='Loading members…';
 try {
  const snap=await getDocs(companyPath('members'));
  list.replaceChildren();
  if(!snap.size){list.textContent='No team members yet.';return}
  snap.docs.sort((a,b)=>String(a.data().name||a.data().email||'').localeCompare(String(b.data().name||b.data().email||''))).forEach(member=>{
   const data=member.data(),uid=member.id;
   const row=document.createElement('div');row.style.cssText='display:grid;grid-template-columns:minmax(0,1fr) auto auto auto;gap:7px;align-items:center;padding:11px 0;border-bottom:1px solid #303b32';
   const info=document.createElement('div');
   const name=document.createElement('b');name.textContent=data.name||data.email||uid;name.style.cssText='display:block;font-size:12px;color:#f0d68c';
   const email=document.createElement('small');email.textContent=(data.email||'')+' · '+(data.active===false?'Inactive':'Active');email.style.cssText='display:block;color:#9da79f;font-size:10px;margin-top:4px';
   info.append(name,email);row.append(info);
   if(uid===ctx.user.uid){const own=document.createElement('span');own.className='pill';own.textContent='OWNER';row.append(own)}
   else {
    const roleSelect=document.createElement('select');roleSelect.style.cssText='max-width:120px;background:#0b100d;color:#f3f3ed;border:1px solid #514326;border-radius:8px;padding:8px;font-size:11px';
    [['staff','User'],['viewer','Viewer']].forEach(([value,label])=>{const o=document.createElement('option');o.value=value;o.textContent=label;roleSelect.append(o)});
    roleSelect.value=data.role==='viewer'?'viewer':'staff';
    roleSelect.onchange=async()=>{try{await updateDoc(memberPath(uid),{role:roleSelect.value,updatedAt:serverTimestamp(),updatedBy:ctx.user.uid});await logActivity('team_role_updated','Updated '+(data.email||uid)+' role to '+roleSelect.value,{targetUid:uid});email.textContent=(data.email||'')+' · '+(data.active===false?'Inactive':'Active')}catch(e){alert('Could not update role: '+e.message);roleSelect.value=data.role==='viewer'?'viewer':'staff'}};
    row.append(roleSelect);
    const blockBtn=document.createElement('button');blockBtn.type='button';blockBtn.className='btn';blockBtn.textContent=data.active===false?'Unblock':'Block';blockBtn.title=data.active===false?'Restore this member access':'Block this member from the company workspace';blockBtn.style.cssText='padding:6px 9px;font-size:10px;min-height:30px;white-space:nowrap';
    blockBtn.onclick=async()=>{const blocking=data.active!==false;if(!confirm((blocking?'Block ':'Unblock ')+(data.email||uid)+'? '+(blocking?'They will lose access to this company workspace.':'They will regain access to this company workspace.')))return;blockBtn.disabled=true;try{await updateDoc(memberPath(uid),{active:!blocking,updatedAt:serverTimestamp(),updatedBy:ctx.user.uid});await logActivity(blocking?'team_member_blocked':'team_member_unblocked',(blocking?'Blocked ':'Unblocked ')+(data.email||uid),{targetUid:uid});await loadTeam()}catch(e){alert('Could not change member access: '+e.message);blockBtn.disabled=false}};
    row.append(blockBtn);
    const removeBtn=document.createElement('button');removeBtn.type='button';removeBtn.className='btn danger';removeBtn.textContent='Remove';removeBtn.title='Remove this member from the company';removeBtn.style.cssText='padding:6px 9px;font-size:10px;min-height:30px;white-space:nowrap';
    removeBtn.onclick=async()=>{if(!confirm('Remove '+(data.email||uid)+' from this company? Their company access will be revoked. Their Firebase sign-in account is not deleted.'))return;removeBtn.disabled=true;try{await updateDoc(memberPath(uid),{active:false,removedAt:serverTimestamp(),removedBy:ctx.user.uid}).catch(()=>{});if(data.invitationId){await updateDoc(invitationPath(data.invitationId),{status:'revoked',revokedAt:serverTimestamp(),revokedBy:ctx.user.uid}).catch(()=>{})}await deleteDoc(memberPath(uid));await logActivity('team_member_removed','Removed '+(data.email||uid)+' from company team',{targetUid:uid});await loadTeam()}catch(e){alert('Could not remove member: '+e.message);removeBtn.disabled=false}};
    row.append(removeBtn);
   }
   list.append(row);
  });
 } catch(err){list.textContent='Could not load team: '+err.message}
}
async function createInvitation(event) {
 event.preventDefault();
 if(ctx.role!=='owner'||!ctx.companyId)return alert('Only the Company Owner can invite members.');
 const email=$('teamInviteEmail').value.trim().toLowerCase(),role=$('teamInviteRole').value;
 if(!email)return;
 const btn=$('teamInviteSubmit'),result=$('teamInviteResult');btn.disabled=true;result.hidden=true;
 try {
  const ref=doc(companyPath('invitations'));
  const expiresAt=Timestamp.fromDate(new Date(Date.now()+7*86400000));
  await setDoc(ref,{email,role,name:'',companyName:ctx.companyName,status:'pending',createdBy:ctx.user.uid,createdAt:serverTimestamp(),expiresAt});
  await logActivity('team_invite_created','Created a '+role+' invitation for '+email,{invitationId:ref.id});
  const code=ctx.companyId+'.'+ref.id;
  const expiryDate=expiresAt.toDate().toLocaleDateString('en-MY',{day:'2-digit',month:'long',year:'numeric'});
  result.hidden=false;result.textContent='Invitation created. Sending email to '+email+'…';
  try {
   const emailjs=await import('https://cdn.jsdelivr.net/npm/@emailjs/browser@4.4.1/+esm');
   const publicKey=atob('RThiWDdHVjFk d3hXTDZ5UDk='.replace(/ /g,''));
   await emailjs.send('service_u7idnaz','template_qhkf4um',{
    email,company_name:ctx.companyName||'your company',
    access_role:role==='viewer'?'Viewer · Can add and edit, no delete':'User · Can add and edit',
    invitation_code:code,expiry_date:expiryDate
   },{publicKey});
   result.textContent='Invitation email sent successfully to '+email+'. The invitation is valid for 7 days.';
   const copy=document.createElement('button');copy.type='button';copy.className='btn';copy.textContent='Copy invitation code';copy.style.marginLeft='8px';copy.onclick=()=>navigator.clipboard.writeText(code).then(()=>alert('Invitation code copied.')).catch(()=>prompt('Copy invitation code:',code));result.append(copy);
  } catch(emailError) {
   console.error('EmailJS invitation delivery failed:',emailError);
   result.textContent='Invitation was saved, but the email could not be sent. Error: '+(emailError?.text||emailError?.message||'EmailJS error')+'. You can copy the code and share it manually: '+code;
   const copy=document.createElement('button');copy.type='button';copy.className='btn';copy.textContent='Copy code';copy.style.marginLeft='8px';copy.onclick=()=>navigator.clipboard.writeText(code).then(()=>alert('Invitation code copied.')).catch(()=>prompt('Copy invitation code:',code));result.append(copy);
  }
  $('teamInviteForm').reset();await loadTeam();
 } catch(err){result.hidden=false;result.textContent='Invitation failed: '+err.message}
 finally{btn.disabled=false}
}
async function joinCompany(event) {
 event.preventDefault();
 const code=$('joinInviteCode').value.trim(),name=$('joinFullName').value.trim(),email=$('joinEmail').value.trim().toLowerCase(),password=$('joinPassword').value;
 const btn=$('joinCompanySubmit');btn.disabled=true;$('joinCompanyError').hidden=true;
 let credential=null;
 try {
  const parts=code.split('.');
  if(parts.length!==2||!parts[0]||!parts[1])throw Error('Invitation code is not valid.');
  const companyId=parts[0],inviteId=parts[1];
  credential=await createUserWithEmailAndPassword(joinAuth,email,password);
  const inviteSnap=await getDoc(doc(joinDb,'companies',companyId,'invitations',inviteId));
  if(!inviteSnap.exists())throw Error('Invitation code not found. Check the code with your Company Owner.');
  const invitation=inviteSnap.data();
  if(invitation.status!=='pending')throw Error('This invitation has already been used or cancelled.');
  if(String(invitation.email||'').toLowerCase()!==email)throw Error('Use the same email address that received the invitation.');
  const expiry=invitation.expiresAt?.toDate?invitation.expiresAt.toDate():new Date(invitation.expiresAt);
  if(!expiry||expiry.getTime()<Date.now())throw Error('This invitation has expired. Ask the Owner for a new code.');
  const companyName=invitation.companyName||'the company';
  const memberRole=invitation.role==='viewer'?'viewer':'staff';
  await setDoc(doc(joinDb,'companies',companyId,'members',credential.user.uid),{uid:credential.user.uid,email,name,role:memberRole,active:true,invitationId:inviteId,createdAt:serverTimestamp()});
  await setDoc(doc(joinDb,'accounts',credential.user.uid),{uid:credential.user.uid,companyId,role:memberRole,active:true,createdAt:serverTimestamp()});
  await setDoc(doc(joinDb,'member_profiles',credential.user.uid),{fullName:name,company:companyName,email,updatedAt:serverTimestamp()},{merge:true});
  await updateDoc(doc(joinDb,'companies',companyId,'invitations',inviteId),{status:'accepted',acceptedUid:credential.user.uid,acceptedAt:serverTimestamp()});
  $('joinCompanyModal').classList.remove('show');
  alert('You have joined '+companyName+'. Please sign in with your new account.');
  await signOut(joinAuth);
  $('loginPage').classList.add('active');
 } catch(err) {
  if(credential?.user){try{await deleteUser(credential.user)}catch{}}
  showJoinError(err.message||'Could not join the company.');
 } finally {btn.disabled=false}
}
$('teamInviteForm')?.addEventListener('submit',createInvitation);
$('teamRefresh')?.addEventListener('click',loadTeam);
$('openJoinCompany')?.addEventListener('click',()=>{$('joinCompanyError').hidden=true;$('joinCompanyModal').classList.add('show')});
$('closeJoinCompany')?.addEventListener('click',()=> $('joinCompanyModal').classList.remove('show'));
$('joinCompanyModal')?.addEventListener('click',e=>{if(e.target===$('joinCompanyModal'))$('joinCompanyModal').classList.remove('show')});
$('joinCompanyForm')?.addEventListener('submit',joinCompany);

onAuthStateChanged(auth,async user=>{
 ctx={user,companyId:null,role:null,companyName:''};
 if(user){
  try {
   const account=await getDoc(doc(db,'accounts',user.uid));
   if(account.exists()&&account.data().active===true){
    ctx.companyId=account.data().companyId||null;
    if(ctx.companyId){
     const [member,company]=await Promise.all([getDoc(memberPath(user.uid)),getDoc(doc(db,'companies',ctx.companyId))]);
     if(member.exists()&&member.data().active===true){ctx.role=member.data().role;ctx.companyName=company.exists()?(company.data().name||''):''}
    }
   }
  } catch(err){console.warn('Team context unavailable:',err.message)}
 }
 showTeamPanel();
 if(ctx.role==='owner')loadTeam();
});
