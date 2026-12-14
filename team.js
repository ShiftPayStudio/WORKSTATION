import {getApp,initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signOut,deleteUser} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getFirestore,collection,doc,getDoc,getDocs,setDoc,updateDoc,addDoc,serverTimestamp,Timestamp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const firebaseConfig={apiKey:"AIzaSyByckIp0pCJU7nOTXsUN8qcTWruSQLiH-U",authDomain:"workstation-43811.firebaseapp.com",projectId:"workstation-43811",storageBucket:"workstation-43811.firebasestorage.app",messagingSenderId:"355401270198",appId:"1:355401270198:web:d6f0f8757565f24d427717",measurementId:"G-MXQKNR8VLF"};\nconst app=getApp(),auth=getAuth(app),db=getFirestore(app);\nconst joinApp=initializeApp(firebaseConfig,'workstation-team-join'),joinAuth=getAuth(joinApp),joinDb=getFirestore(joinApp);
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
   const row=document.createElement('div');row.style.cssText='display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:9px;align-items:center;padding:11px 0;border-bottom:1px solid #303b32';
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
    const active=document.createElement('input');active.type='checkbox';active.checked=data.active!==false;active.title='Member active';active.style.cssText='width:18px;height:18px;accent-color:#d8b45b';
    active.onchange=async()=>{try{await updateDoc(memberPath(uid),{active:active.checked,updatedAt:serverTimestamp(),updatedBy:ctx.user.uid});await logActivity(active.checked?'team_member_activated':'team_member_deactivated','Changed member access: '+(data.email||uid),{targetUid:uid});email.textContent=(data.email||'')+' · '+(active.checked?'Active':'Inactive')}catch(e){alert('Could not update member: '+e.message);active.checked=!active.checked}};
    row.append(active);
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
  await setDoc(ref,{email,role,name:'',status:'pending',createdBy:ctx.user.uid,createdAt:serverTimestamp(),expiresAt});
  await logActivity('team_invite_created','Created a '+role+' invitation for '+email,{invitationId:ref.id});
  result.hidden=false;result.textContent='Invitation created for '+email+'. Code: '+ref.id+' · Valid for 7 days. Share this code privately with the employee.';
  const copy=document.createElement('button');copy.type='button';copy.className='btn';copy.textContent='Copy code';copy.style.marginLeft='8px';copy.onclick=()=>navigator.clipboard.writeText(ref.id).then(()=>alert('Invitation code copied.')).catch(()=>prompt('Copy invitation code:',ref.id));result.append(copy);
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
  if(code.length<10)throw Error('Invitation code is not valid.');
  credential=await createUserWithEmailAndPassword(auth,email,password);
  const matches=await getDocs(collection(db,'companies'));
  let companyId=null,inviteSnap=null;
  // Resolve invitation only within the company whose invite code was supplied by the Owner.
  for(const company of matches.docs){
   const candidate=await getDoc(doc(db,'companies',company.id,'invitations',code));
   if(candidate.exists()){companyId=company.id;inviteSnap=candidate;break}
  }
  if(!inviteSnap||!inviteSnap.exists())throw Error('Invitation code not found. Check the code with your Company Owner.');
  const invitation=inviteSnap.data();
  if(invitation.status!=='pending')throw Error('This invitation has already been used or cancelled.');
  if(String(invitation.email||'').toLowerCase()!==email)throw Error('Use the same email address that received the invitation.');
  const expiry=invitation.expiresAt?.toDate?invitation.expiresAt.toDate():new Date(invitation.expiresAt);
  if(!expiry||expiry.getTime()<Date.now())throw Error('This invitation has expired. Ask the Owner for a new code.');
  const companySnap=await getDoc(doc(db,'companies',companyId));
  if(!companySnap.exists())throw Error('Company workspace no longer exists.');
  await setDoc(doc(joinDb,'companies',companyId,'members',credential.user.uid),{uid:credential.user.uid,email,name,role:invitation.role==='viewer'?'viewer':'staff',active:true,invitationId:code,createdAt:serverTimestamp()});
  await setDoc(doc(joinDb,'accounts',credential.user.uid),{uid:credential.user.uid,companyId,role:invitation.role==='viewer'?'viewer':'staff',active:true,createdAt:serverTimestamp()});
  await setDoc(doc(joinDb,'member_profiles',credential.user.uid),{fullName:name,company:companySnap.data().name||'',email,updatedAt:serverTimestamp()},{merge:true});
  await updateDoc(doc(joinDb,'companies',companyId,'invitations',inviteId),{status:'accepted',acceptedUid:credential.user.uid,acceptedAt:serverTimestamp()});
  $('joinCompanyModal').classList.remove('show');
  alert('You have joined '+(companySnap.data().name||'the company')+'. Please sign in with your new account.');
  await signOut(auth);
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
