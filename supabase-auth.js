import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const url = window.HUMAN_PLUS_SUPABASE_URL;
const anon = window.HUMAN_PLUS_SUPABASE_ANON_KEY;
const configured = url && anon && !url.includes("YOUR-PROJECT") && !anon.includes("YOUR_SUPABASE");
const $ = (id) => document.getElementById(id);
let supabase = null;
let currentUser = null;
let adminRole = null;
let syncTimer = null;
let syncFails = 0;

function message(text, bad=false) {
  const el=$("authMessage"); if(el){el.textContent=text;el.style.color=bad?"#ff8d8d":"";}
}
function money(value,currency="XOF"){
  try{return new Intl.NumberFormat("fr-FR",{style:"currency",currency,maximumFractionDigits:0}).format(Number(value||0));}
  catch{return `${value||0} ${currency}`;}
}
async function recordEvent(event_type, metadata={}) {
  if(!supabase || !currentUser) return;
  await supabase.from("user_events").insert({user_id:currentUser.id,event_type,metadata});
}
async function syncState(){
  if(!supabase || !currentUser || !window.HP_GET_STATE) return;
  const data=window.HP_GET_STATE();
  const {error}=await supabase.from("user_data").upsert({user_id:currentUser.id,data,updated_at:new Date().toISOString()},{onConflict:"user_id"});
  if(error){
    console.error("Synchronisation impossible :",error.message);
    if(syncFails++<5){clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncState(),8000)}
  }else syncFails=0;
}
window.HP_RECORD_EVENT=(type,metadata={})=>recordEvent(type,metadata);
window.HP_SYNC=()=>{
  if(!currentUser || !supabase) return;
  clearTimeout(syncTimer);
  syncTimer=setTimeout(()=>syncState(),900);
};
async function restoreState(){
  if(!supabase || !currentUser) return;
  const {data,error}=await supabase.from("user_data").select("data").eq("user_id",currentUser.id).maybeSingle();
  if(!error && data?.data && window.HP_SET_STATE) window.HP_SET_STATE(data.data);
  else await syncState();
}
async function refreshRole(){
  if(!supabase || !currentUser) {adminRole=null;return;}
  const {data}=await supabase.from("admin_roles").select("role").eq("user_id",currentUser.id).maybeSingle();
  adminRole=data?.role||null;
}
function setAvatar(url){const preview=$('profilePhotoPreview'),mini=document.querySelector('.profile-mini .avatar');[preview,mini].forEach(el=>{if(!el)return;if(url){el.style.backgroundImage=`url("${url}")`;el.textContent=''}else{el.style.backgroundImage='';el.textContent='H+'}})}
async function loadProfile(){if(!supabase||!currentUser)return;const {data}=await supabase.from('profiles').select('avatar_url,display_name').eq('id',currentUser.id).maybeSingle();setAvatar(data?.avatar_url||'');if(data?.display_name&&$('authName'))$('authName').value=data.display_name;}
function friendlyPhotoError(err){const m=String(err?.message||err||'');if(/bucket not found/i.test(m))return "Le dossier de photos n'existe pas encore dans Supabase. Exécute le fichier supabase-photos.sql dans l'Éditeur SQL.";if(/row-level security|violates|policy|not authorized|permission/i.test(m))return "Supabase refuse l'enregistrement de la photo. Exécute le fichier supabase-photos.sql dans l'Éditeur SQL.";return m||"Impossible d'enregistrer la photo.";}
function compressPhoto(file){return new Promise((resolve,reject)=>{const url=URL.createObjectURL(file);const img=new Image();img.onload=()=>{try{const size=512,canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;const side=Math.min(img.naturalWidth,img.naturalHeight);const sx=(img.naturalWidth-side)/2,sy=(img.naturalHeight-side)/2;const ctx=canvas.getContext('2d');ctx.drawImage(img,sx,sy,side,side,0,0,size,size);canvas.toBlob(b=>{URL.revokeObjectURL(url);b?resolve(b):reject(new Error('Compression impossible.'))},'image/jpeg',0.85)}catch(e){URL.revokeObjectURL(url);reject(e)}};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Ce format de photo n'est pas lisible. Choisis une photo JPG ou PNG."))};img.src=url;})}
async function uploadAvatar(file){if(!file)return;if(!currentUser)throw new Error('Connecte-toi avant de modifier ta photo.');if(file.size>25*1024*1024)throw new Error('Photo trop lourde (25 Mo maximum avant compression).');message('Envoi de la photo…');try{const blob=await compressPhoto(file);const path=`${currentUser.id}/avatar.jpg`;const {error:upErr}=await supabase.storage.from('profile-photos').upload(path,blob,{upsert:true,contentType:'image/jpeg',cacheControl:'3600'});if(upErr)throw upErr;const {data}=supabase.storage.from('profile-photos').getPublicUrl(path);const url=data.publicUrl+'?v='+Date.now();const {data:rows,error}=await supabase.from('profiles').update({avatar_url:url}).eq('id',currentUser.id).select('id');if(error)throw error;if(!rows||!rows.length)throw new Error("Profil introuvable. Déconnecte-toi puis reconnecte-toi, ou exécute supabase-photos.sql.");setAvatar(url);message('Photo de profil mise à jour.');}catch(err){throw new Error(friendlyPhotoError(err))}}
function updateAuthUI(session){
  currentUser=session?.user||null;
  const status=$("authStatus");
  if(status) status.textContent=currentUser?`Connecté : ${currentUser.email}`:"Hors ligne";
  if($("signOutBtn")) $("signOutBtn").hidden=!currentUser;
  if($("signInBtn")) $("signInBtn").hidden=!!currentUser;
  if($("signUpBtn")) $("signUpBtn").hidden=!!currentUser;
  if($("authName")) $("authName").disabled=!!currentUser;
  if($("openAuthBtn")) $("openAuthBtn").textContent=currentUser?"Mon compte":"Connexion";
  const canAdmin=(adminRole==="owner"||adminRole==="moderator");
  const adminView=$("admin"); if(adminView) adminView.hidden=!canAdmin;const supervise=$("superviseNav");if(supervise)supervise.hidden=!canAdmin;const superviseMobile=$("superviseMobileNav");if(superviseMobile)superviseMobile.hidden=!canAdmin;
}
async function signIn(){
  const email=$("authEmail").value.trim(),password=$("authPassword").value;
  const {data,error}=await supabase.auth.signInWithPassword({email,password});
  if(error) throw error;
  currentUser=data.user;
  await refreshRole();
  updateAuthUI(data);
  await recordEvent("login");
  await restoreState();
  await loadProfile();
  message("Connexion réussie. Tes données sont synchronisées.");
}
async function signUp(){
  const email=$("authEmail").value.trim(),password=$("authPassword").value;
  const display_name=$("authName").value.trim();
  if(password.length<8) throw new Error("Le mot de passe doit contenir au moins 8 caractères.");
  const {data,error}=await supabase.auth.signUp({email,password,options:{data:{display_name}}});
  if(error) throw error;
  if(data.user && data.session){
    currentUser=data.user; await refreshRole(); updateAuthUI(data);
    await supabase.from("profiles").update({display_name}).eq("id",data.user.id);
    await recordEvent("signup"); await restoreState(); await loadProfile(); show("dashboard");
  }
  message(data.session?"Compte créé et connecté.":"Compte créé. Vérifie ta boîte e-mail pour confirmer l'inscription.");
}
async function resetPassword(){
  const email=$("authEmail").value.trim();
  if(!email) throw new Error("Saisis ton adresse e-mail avant de demander la réinitialisation.");
  const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
  if(error) throw error;
  message("Un lien de réinitialisation a été envoyé si cette adresse correspond à un compte.");
}
/*ADMINLIST-START*/
function buildAdminList(kind,profiles,events,truncated){
  profiles=profiles||[];events=events||[];
  const pmap=new Map(profiles.map(p=>[p.id,p]));
  const who=uid=>{const p=pmap.get(uid);return{name:p?.display_name||(p?.email?p.email.split("@")[0]:"Compte "+String(uid||"?").slice(0,6)),email:p?.email||""}};
  const D=d=>new Date(d).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit",year:"numeric"});
  const DT=d=>new Date(d).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
  const plural=(n,s,p)=>n+" "+(n>1?p:s);
  const group=()=>{const g=new Map();events.forEach(e=>{if(!e.user_id)return;let x=g.get(e.user_id);if(!x){x={uid:e.user_id,count:0,last:e.created_at,types:{}};g.set(e.user_id,x)}x.count++;x.types[e.event_type]=(x.types[e.event_type]||0)+1;if(e.created_at>x.last)x.last=e.created_at});return [...g.values()]};
  const L={workout_saved:["séance","séances"],habit_updated:["habitude","habitudes"],water_added:["verre d'eau","verres d'eau"],outdoor_saved:["activité outdoor","activités outdoor"],login:["connexion","connexions"]};
  let title="",rows=[];
  if(kind==="signups"){
    title="Inscriptions · "+plural(profiles.length,"compte","comptes");
    rows=profiles.map(p=>({...who(p.id),meta:D(p.created_at),sub:""}));
  }else if(kind==="logins"){
    const g=group().sort((a,b)=>String(b.last).localeCompare(String(a.last)));
    title="Connexions · "+plural(g.length,"personne","personnes")+", "+plural(events.length,"connexion","connexions");
    rows=g.map(x=>({...who(x.uid),meta:plural(x.count,"connexion","connexions"),sub:"dernière : "+DT(x.last)}));
  }else if(kind==="installs"){
    title="Installations PWA · "+plural(events.length,"installation","installations");
    rows=events.map(e=>({...who(e.user_id),meta:DT(e.created_at),sub:""}));
  }else if(kind==="active"){
    const g=group().sort((a,b)=>b.count-a.count||String(b.last).localeCompare(String(a.last)));
    title="Utilisateurs actifs (30 jours) · "+plural(g.length,"personne","personnes");
    rows=g.map((x,i)=>{const bd=Object.entries(L).filter(([k])=>x.types[k]).map(([k,[s,p]])=>plural(x.types[k],s,p)).join(", ");return{...who(x.uid),name:(i+1)+". "+who(x.uid).name,meta:plural(x.count,"événement","événements"),sub:"dernière activité : "+D(x.last)+(bd?" · "+bd:"")}});
  }
  return{title,rows,note:truncated?"Liste limitée aux 1 000 derniers événements.":""};
}
/*ADMINLIST-END*/
let adminCache={},adminList={title:"",rows:[],note:""};
const escA=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function adminProfilesList(){
  if(!adminCache.profiles){const {data,error}=await supabase.from("profiles").select("id,display_name,email,created_at").order("created_at",{ascending:false}).range(0,999);if(error)throw error;adminCache.profiles=data||[]}
  return adminCache.profiles;
}
async function adminEventsList(type,since){
  let q=supabase.from("user_events").select("user_id,event_type,created_at,metadata").order("created_at",{ascending:false}).range(0,999);
  if(type)q=q.eq("event_type",type);
  if(since)q=q.gte("created_at",since);
  const {data,error}=await q;if(error)throw error;
  return{rows:data||[],truncated:(data||[]).length>=1000};
}
function renderAdminList(){
  const q=($("adminSearch")?.value||"").trim().toLowerCase();
  const rows=adminList.rows.filter(r=>!q||(r.name+" "+r.email).toLowerCase().includes(q));
  $("adminDetailTitle").textContent=adminList.title;
  $("adminDetailList").innerHTML=rows.length?rows.map(r=>`<div class="history-row admin-row"><span><b>${escA(r.name)}</b><small>${escA(r.email)}${r.sub?(r.email?" · ":"")+escA(r.sub):""}</small></span><small class="admin-meta">${escA(r.meta)}</small></div>`).join(""):'<div class="empty-state">Aucun résultat.</div>';
  $("adminDetailNote").textContent=adminList.note||"";
}
async function openAdminList(kind){
  const box=$("adminDetail");if(!box||!supabase||!adminRole)return;
  document.querySelectorAll("[data-admin-list]").forEach(b=>{const on=b.dataset.adminList===kind;b.classList.toggle("active",on);b.setAttribute("aria-pressed",on?"true":"false")});
  box.hidden=false;$("adminDetailTitle").textContent="Chargement…";$("adminDetailList").innerHTML="";$("adminDetailNote").textContent="";$("adminSearch").value="";
  try{
    const profiles=await adminProfilesList();
    let ev={rows:[],truncated:false};
    if(kind==="logins")ev=await adminEventsList("login");
    else if(kind==="installs")ev=await adminEventsList("pwa_install");
    else if(kind==="active")ev=await adminEventsList(null,new Date(Date.now()-30*864e5).toISOString());
    adminList=buildAdminList(kind,profiles,ev.rows,ev.truncated);
    renderAdminList();
    box.scrollIntoView({behavior:"smooth",block:"start"});
  }catch(e){
    $("adminDetailTitle").textContent="Erreur";
    $("adminDetailList").innerHTML='<div class="empty-state">'+escA(e.message||"Impossible de charger la liste.")+"</div>";
  }
}
async function loadAdmin(){
  if(!adminRole || !supabase) return;
  adminCache={};
  const since=new Date(Date.now()-30*864e5).toISOString();
  const [profiles,events,installs,active,subs,payments,recent,mods]=await Promise.all([
    supabase.from("profiles").select("id",{count:"exact",head:true}),
    supabase.from("user_events").select("id",{count:"exact",head:true}).eq("event_type","login"),
    supabase.from("user_events").select("id",{count:"exact",head:true}).eq("event_type","pwa_install"),
    supabase.from("user_events").select("user_id").gte("created_at",since),
    supabase.from("subscriptions").select("id",{count:"exact",head:true}).eq("status","active"),
    supabase.from("revenue_events").select("amount,currency").eq("status","confirmed"),
    supabase.from("user_events").select("event_type,created_at,metadata,user_id").order("created_at",{ascending:false}).limit(500),
    supabase.from("admin_roles").select("user_id,role,profiles(display_name,email)")
  ]);
  const put=(id,v)=>{if($(id))$(id).textContent=v};
  put("adminSignups",profiles.count??"—");put("adminLogins",events.count??"—");put("adminInstalls",installs.count??"—");
  put("adminActive",new Set((active.data||[]).map(x=>x.user_id)).size);
  put("adminSubs",subs.count??"—");
  const totals={};(payments.data||[]).forEach(x=>{const c=x.currency||"XOF";totals[c]=(totals[c]||0)+Number(x.amount||0)});
  put("adminRevenue",Object.keys(totals).length?Object.entries(totals).map(([c,v])=>money(v,c)).join(" · "):"0 XOF");
  const allEvents=recent.data||[];
  const draw=(id,items)=>{const el=$(id);if(!el)return;const max=Math.max(1,...items.map(x=>x.value));el.innerHTML=items.map(x=>`<div class="chart-bar-wrap"><div class="chart-value">${x.value}</div><div class="chart-bar" style="height:${Math.max(5,x.value/max*100)}%"></div><small>${x.label}</small></div>`).join("")||"<span class=muted>Pas encore de données.</span>"};
  const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));return d.toISOString().slice(0,10)});
  const accountSeries=days.map(day=>({label:day.slice(5),value:allEvents.filter(e=>e.created_at?.slice(0,10)===day&&["signup","login"].includes(e.event_type)).length}));draw("chartAccounts",accountSeries);
  draw("chartFitness",[{label:"Séances",value:allEvents.filter(e=>e.event_type==="workout_saved").length}]);draw("chartHabits",[{label:"Actions",value:allEvents.filter(e=>e.event_type==="habit_updated").length}]);draw("chartNutrition",[{label:"Verres ajoutés",value:allEvents.filter(e=>e.event_type==="water_added").length}]);
  draw("chartOutdoor",[{label:"Course",value:allEvents.filter(e=>e.event_type==="outdoor_saved"&&e.metadata?.type==="Course").length},{label:"Vélo",value:allEvents.filter(e=>e.event_type==="outdoor_saved"&&e.metadata?.type==="Vélo").length},{label:"Marche",value:allEvents.filter(e=>e.event_type==="outdoor_saved"&&e.metadata?.type==="Marche").length},{label:"Rapide",value:allEvents.filter(e=>e.event_type==="outdoor_saved"&&e.metadata?.type==="Marche rapide").length}]);
  draw("chartRevenue",[{label:"Actifs",value:subs.count||0},{label:"Paiements",value:(payments.data||[]).length}]);
  $("adminEvents").innerHTML=(recent.data||[]).slice(0,12).map(e=>`<div class="history-row"><span><b>${String(e.event_type).replaceAll("_"," ")}</b><small>${new Date(e.created_at).toLocaleString("fr-FR")}</small></span><small>${e.user_id.slice(0,8)}…</small></div>`).join("")||"Aucun événement.";
  $("moderatorList").textContent=(mods.data||[]).filter(x=>x.role==="moderator").map(x=>x.profiles?.email||x.user_id).join(" · ")||"Aucun modérateur.";
}
async function addModerator(){
  const email=$("moderatorEmail").value.trim().toLowerCase();
  if(!email) return;
  const {data,error}=await supabase.rpc("grant_moderator_by_email",{target_email:email});
  if(error) throw error;
  $("moderatorEmail").value="";
  message(data||"Accès modérateur mis à jour.");
  await loadAdmin();
}

function authChanged(){window.dispatchEvent(new Event("hp-auth"))}
// Nettoyage : retire toute ancienne inscription aux notifications push de cet appareil
async function removeOldPush(){
  try{
    if(!("serviceWorker" in navigator))return;
    const reg=await navigator.serviceWorker.getRegistration();
    const sub=await reg?.pushManager?.getSubscription();
    if(!sub)return;
    if(supabase&&currentUser)await supabase.from("push_subscriptions").delete().eq("endpoint",sub.endpoint);
    await sub.unsubscribe();
  }catch{}
}
// ---- Premium : lecture du statut et essai gratuit ----
async function premiumLoad(){
  if(!supabase||!currentUser)return null;
  const {data,error}=await supabase.from("subscriptions").select("plan,status,current_period_end").eq("user_id",currentUser.id).order("current_period_end",{ascending:false}).limit(1);
  if(error)throw error;
  return data&&data[0]?data[0]:null;
}
async function premiumStartTrial(){const {data,error}=await supabase.rpc("start_trial");if(error)throw error;return data}
window.HP_PREMIUM_API={load:premiumLoad,startTrial:premiumStartTrial,loggedIn:()=>!!currentUser};
function show(view){
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===view));
  document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
  window.scrollTo({top:0,behavior:"smooth"});
  if(view==="admin")loadAdmin().catch(e=>message(e.message,true));
}
async function boot(){
  if(!configured){
    message("Configuration manquante : renseigne l'URL du projet et la clé publique Supabase dans supabase-config.js.",true);
    $("openAuthBtn")?.addEventListener("click",()=>show("account"));
    return;
  }
  supabase=createClient(url,anon,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  $("openAuthBtn")?.addEventListener("click",()=>show("account"));
  $("superviseNav")?.addEventListener("click",async()=>{if(adminRole){show("admin");await loadAdmin()}});
  window.HP_LOAD_ADMIN=()=>{if(adminRole)return loadAdmin()};
  $("authForm")?.addEventListener("submit",async e=>{e.preventDefault();try{await signIn()}catch(err){message(err.message,true)}});
  $("signUpBtn")?.addEventListener("click",async()=>{try{await signUp()}catch(err){message(err.message,true)}});
  $("resetPasswordBtn")?.addEventListener("click",async()=>{try{await resetPassword()}catch(err){message(err.message,true)}});
  $('signOutBtn')?.addEventListener('click',async()=>{await syncState();const {error}=await supabase.auth.signOut();if(error){message(error.message,true);return;}currentUser=null;adminRole=null;updateAuthUI(null);['authName','authEmail','authPassword'].forEach(id=>{if($(id))$(id).value=''});if($('profilePhotoInput'))$('profilePhotoInput').value='';setAvatar('');show('dashboard');message('Déconnexion effectuée. Les champs du formulaire ont été vidés.');});
  $('changeProfilePhotoBtn')?.addEventListener('click',()=>{if(!currentUser){message('Connecte-toi pour modifier ta photo.',true);return;}$('profilePhotoInput')?.click()});
  $('profilePhotoInput')?.addEventListener('change',async e=>{try{await uploadAvatar(e.target.files?.[0])}catch(err){message(err.message,true)}finally{e.target.value=''}});
  $("refreshAdminBtn")?.addEventListener("click",async()=>{try{await loadAdmin()}catch(e){message(e.message,true)}});
  document.querySelectorAll("[data-admin-list]").forEach(b=>b.addEventListener("click",()=>openAdminList(b.dataset.adminList)));
  $("adminDetailClose")?.addEventListener("click",()=>{$("adminDetail").hidden=true;document.querySelectorAll("[data-admin-list]").forEach(b=>{b.classList.remove("active");b.setAttribute("aria-pressed","false")})});
  $("adminSearch")?.addEventListener("input",renderAdminList);
  $("moderatorForm")?.addEventListener("submit",async e=>{e.preventDefault();try{await addModerator()}catch(err){message(err.message,true)}});
  supabase.auth.onAuthStateChange(async(_event,session)=>{
    currentUser=session?.user||null;
    if(currentUser){await refreshRole();updateAuthUI(session);await restoreState();await loadProfile();if(adminRole==="owner"||adminRole==="moderator"){show("dashboard");}}
    else updateAuthUI(null);
    authChanged();removeOldPush();
  });
  const {data:{session}}=await supabase.auth.getSession();
  currentUser=session?.user||null;
  if(currentUser){await refreshRole();updateAuthUI(session);await restoreState();await loadProfile();await recordEvent("session_start");if(adminRole==="owner"||adminRole==="moderator"){show("dashboard");}}
  else updateAuthUI(null);
  authChanged();removeOldPush();
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&currentUser){clearTimeout(syncTimer);syncState()}});
  window.addEventListener("appinstalled",()=>recordEvent("pwa_install",{platform:"browser_appinstalled"}));
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&currentUser)recordEvent("app_open")});
}
boot();
