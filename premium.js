/* HUMAN+ Premium — statut d'abonnement, écran Premium, limites du gratuit */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const cfg=window.HP_PREMIUM_CONFIG||{enforced:false,plans:[],features:[],currency:"FCFA",trialDays:7};
let sub=null;
const api=()=>window.HP_PREMIUM_API;
const fmtPrice=n=>Number(n).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g," ");

function isActive(s,now=new Date()){
  return !!s&&(s.status==="active"||s.status==="trialing")&&!!s.current_period_end&&new Date(s.current_period_end)>now;
}
const isPremium=()=>!cfg.enforced||isActive(sub);
const canUse=()=>isPremium();
function daysLeft(s,now=new Date()){return Math.max(0,Math.ceil((new Date(s.current_period_end)-now)/864e5))}
function dateFr(s){return new Date(s).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"})}

async function refresh(){
  sub=null;
  try{if(api()?.loggedIn())sub=await api().load()}catch{}
  render();window.HP_STATS_RENDER?.();
}

function statusCard(){
  const logged=!!api()?.loggedIn();
  let title,text,cta="";
  if(!logged){title="Connecte-toi pour essayer Premium";text="Crée ton compte ou connecte-toi pour démarrer l'essai gratuit.";cta='<button class="primary-btn" data-act="login" type="button">Se connecter</button>'}
  else if(isActive(sub)){
    const t=sub.status==="trialing";
    title=t?"Essai gratuit en cours":"Premium actif";
    text=(t?"Il reste ":"Il reste ")+daysLeft(sub)+" jour(s) · jusqu'au "+dateFr(sub.current_period_end);
  }else if(sub){title="Ton abonnement est terminé";text="Il s'est arrêté le "+dateFr(sub.current_period_end)+". Choisis une formule pour continuer.";}
  else{title="Tu es en formule gratuite";text="Essaie toutes les options Premium pendant "+(cfg.trialDays||7)+" jours, sans payer.";cta='<button class="primary-btn" data-act="trial" type="button">Démarrer l\'essai gratuit</button>'}
  return `<article class="panel prem-status"><div><div class="eyebrow">TON STATUT</div><h3>${esc(title)}</h3><p class="muted">${esc(text)}</p></div>${cta}</article>`;
}
function featuresHtml(){
  return `<div class="prem-features">`+(cfg.features||[]).map(f=>`<div class="prem-feature"><span class="prem-ficon">${esc(f.icon)}</span><div><strong>${esc(f.title)}</strong><small>${esc(f.desc)}</small></div><b class="${f.ready?"ok":"soon"}">${f.ready?"Disponible":"Bientôt"}</b></div>`).join("")+`</div>`;
}
function plansHtml(){
  return `<div class="prem-plans">`+(cfg.plans||[]).map(p=>`<article class="prem-plan${p.badge?" best":""}">${p.badge?`<span class="prem-badge">${esc(p.badge)}</span>`:""}<h4>${esc(p.label)}</h4><div class="prem-price">${fmtPrice(p.price)} <small>${esc(cfg.currency)}</small></div><p>${p.days} jours d'accès à toutes les options Premium.</p><button class="gold-btn" data-act="pay" data-plan="${esc(p.id)}" type="button">Choisir cette formule</button></article>`).join("")+`</div>`;
}
function render(){
  const box=$("premiumApp");if(!box)return;
  box.innerHTML=(cfg.enforced?"":`<div class="prem-note">Mode test : toutes les options sont débloquées pour le moment.</div>`)+statusCard()+`<div class="section-heading"><div><div class="eyebrow">INCLUS DANS PREMIUM</div><h2>Ce que tu débloques</h2></div></div>`+featuresHtml()+`<div class="section-heading"><div><div class="eyebrow">FORMULES</div><h2>Choisis ta durée</h2></div></div>`+plansHtml();
  box.querySelectorAll("[data-act]").forEach(b=>b.onclick=()=>act(b.dataset.act,b.dataset.plan));
}
async function act(a,plan){
  if(a==="login"){window.showView?.("account");return}
  if(a==="trial"){
    try{const r=await api().startTrial();window.toast?.(r&&r.ok===false?"Tu as déjà utilisé ton essai gratuit.":"Essai gratuit activé !");await refresh()}
    catch(e){window.toast?.("Impossible de démarrer l'essai : exécute supabase-premium.sql sur Supabase.")}
    return;
  }
  if(a==="pay"){
    if(typeof window.HP_PREMIUM_PAY==="function")return window.HP_PREMIUM_PAY(plan);
    window.toast?.("Le paiement Wave / Orange Money arrive à la prochaine étape.");
  }
}
function boot(){
  if(!$("premiumApp"))return;
  render();refresh();
  window.addEventListener("hp-auth",refresh);
}
window.HP_PREMIUM={isPremium,canUse,refresh,isActive,get status(){return sub}};
window.HP_PREMIUM_RENDER=render;
if(typeof module!=="undefined")module.exports={isActive};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
