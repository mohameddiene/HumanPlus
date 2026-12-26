/* HUMAN+ — Historique et statistiques détaillées (Premium) */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const iso=d=>d.toISOString().slice(0,10);
const DOW=["D","L","M","M","J","V","S"];
let period=7,shown=15;

function toSessions(workouts,outdoor){
  const out=[];
  (Array.isArray(workouts)?workouts:[]).forEach(w=>{if(w&&w.date)out.push({kind:"gym",label:w.activity||"Séance",date:String(w.date).slice(0,10),minutes:Number(w.duration)||0,km:0,detail:w.intensity||""})});
  (Array.isArray(outdoor)?outdoor:[]).forEach(o=>{if(o&&o.date)out.push({kind:"outdoor",label:o.type||"Outdoor",date:String(o.date).slice(0,10),minutes:Math.round((Number(o.duration_s)||0)/60),km:(Number(o.distance_m)||0)/1000,detail:"",ts:o.date})});
  return out;
}

function computeStats(workouts,outdoor,days,now){
  now=now||new Date();
  const end=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()));
  const start=new Date(end.getTime()-(days-1)*864e5);
  const all=toSessions(workouts,outdoor);
  const inRange=all.filter(s=>s.date>=iso(start)&&s.date<=iso(end));
  const minutes=inRange.reduce((a,s)=>a+s.minutes,0),km=inRange.reduce((a,s)=>a+s.km,0);
  const byDay={};inRange.forEach(s=>{byDay[s.date]=(byDay[s.date]||0)+s.minutes});
  // Série en cours : jours consécutifs avec activité (aujourd'hui ou hier compte comme point de départ)
  const daysWith=new Set(all.map(s=>s.date));
  let streak=0,cur=new Date(end);
  if(!daysWith.has(iso(cur)))cur=new Date(end.getTime()-864e5);
  while(daysWith.has(iso(cur))){streak++;cur=new Date(cur.getTime()-864e5)}
  // Série d'barres : par jour (≤ 30 j) ou par semaine (au-delà)
  const series=[];
  if(days<=30){for(let i=0;i<days;i++){const d=new Date(start.getTime()+i*864e5);series.push({label:days<=7?DOW[d.getUTCDay()]:String(d.getUTCDate()),value:byDay[iso(d)]||0})}}
  else{for(let i=0;i<days;i+=7){let v=0;for(let j=i;j<Math.min(i+7,days);j++)v+=byDay[iso(new Date(start.getTime()+j*864e5))]||0;series.push({label:"S"+(i/7+1),value:v})}}
  const act={};inRange.forEach(s=>{act[s.label]=(act[s.label]||0)+s.minutes});
  const byActivity=Object.entries(act).map(([label,min])=>({label,minutes:min})).sort((a,b)=>b.minutes-a.minutes);
  const longest=all.reduce((m,s)=>s.minutes>m?s.minutes:m,0);
  const farthest=all.reduce((m,s)=>s.km>m?s.km:m,0);
  return{count:inRange.length,minutes,km,activeDays:Object.keys(byDay).filter(k=>byDay[k]>0).length,avg:inRange.length?Math.round(minutes/inRange.length):0,streak,series,byActivity,records:{longest,farthest},total:all.length};
}
function allSessions(workouts,outdoor){
  return toSessions(workouts,outdoor).sort((a,b)=>String(b.ts||b.date).localeCompare(String(a.ts||a.date)));
}

function lockHtml(){
  return `<article class="panel st-lock"><div class="premium-icon">✧</div><h3>Statistiques détaillées</h3><p class="muted">Suis ta progression par période, tes séries, tes records et retrouve tout ton historique avec Premium.</p><button class="gold-btn" data-act="premium" type="button">Découvrir Premium</button></article>`;
}
function render(){
  const box=$("statsApp");if(!box)return;
  const P=window.HP_PREMIUM;
  if(P&&!P.canUse("stats")){box.innerHTML=lockHtml();box.querySelector("[data-act]").onclick=()=>window.showView?.("premium");return}
  const st=window.HP_GET_STATE?window.HP_GET_STATE():{workouts:[],outdoorHistory:[]};
  const s=computeStats(st.workouts,st.outdoorHistory,period);
  const max=Math.max(1,...s.series.map(x=>x.value));
  const step=s.series.length>14?Math.ceil(s.series.length/6):1;
  const bars=s.series.map((x,i)=>`<div class="st-col"><div class="st-bar${x.value?"":" zero"}" style="height:${x.value?Math.max(6,Math.round(x.value/max*100)):3}%" title="${x.value} min"></div><span>${i%step===0?esc(x.label):""}</span></div>`).join("");
  const amax=Math.max(1,...s.byActivity.map(a=>a.minutes));
  const acts=s.byActivity.length?s.byActivity.map(a=>`<div class="st-act"><div class="st-act-top"><span>${esc(a.label)}</span><b>${a.minutes} min</b></div><div class="st-track"><i style="width:${Math.round(a.minutes/amax*100)}%"></i></div></div>`).join(""):`<div class="empty-state">Aucune activité sur cette période.</div>`;
  const hist=allSessions(st.workouts,st.outdoorHistory);
  const rows=hist.slice(0,shown).map(h=>`<div class="history-row"><div class="plan-icon ${h.kind==="gym"?"orange-bg":"blue-bg"}">${h.kind==="gym"?"◈":"⌁"}</div><div class="plan-info"><strong>${esc(h.label)}</strong><small>${esc(new Date(h.ts||h.date).toLocaleDateString("fr-FR",{day:"numeric",month:"short",year:"numeric"}))} · ${h.minutes} min${h.km?" · "+h.km.toFixed(2)+" km":""}${h.detail?" · "+esc(h.detail):""}</small></div></div>`).join("");
  box.innerHTML=`
  <div class="st-periods">${[7,30,90].map(d=>`<button type="button" class="rem-chip${d===period?" active":""}" data-p="${d}">${d} jours</button>`).join("")}</div>
  <div class="stats-grid">
    <article class="stat-card"><div class="stat-top"><span>Séances</span><span class="stat-icon orange">◈</span></div><strong>${s.count}</strong><small>${s.activeDays} jour(s) actif(s)</small></article>
    <article class="stat-card"><div class="stat-top"><span>Temps total</span><span class="stat-icon violet">✦</span></div><strong>${s.minutes}<span class="small-total"> min</span></strong><small>${s.avg} min en moyenne</small></article>
    <article class="stat-card"><div class="stat-top"><span>Distance outdoor</span><span class="stat-icon blue">⌁</span></div><strong>${s.km.toFixed(1)}<span class="small-total"> km</span></strong><small>Série en cours : ${s.streak} jour(s)</small></article>
  </div>
  <article class="panel"><div class="panel-head"><h3>Minutes par ${period<=30?"jour":"semaine"}</h3></div><div class="st-chart">${bars}</div></article>
  <div class="two-col">
    <article class="panel"><div class="panel-head"><h3>Par activité</h3></div>${acts}</article>
    <article class="panel"><div class="panel-head"><h3>Tes records</h3></div>
      <div class="rem-item"><div class="rem-item-body"><strong>🏆 Séance la plus longue</strong><small>${s.records.longest} min</small></div></div>
      <div class="rem-item"><div class="rem-item-body"><strong>🏃 Plus longue distance</strong><small>${s.records.farthest.toFixed(2)} km</small></div></div>
      <div class="rem-item"><div class="rem-item-body"><strong>🔥 Série en cours</strong><small>${s.streak} jour(s) d'affilée</small></div></div>
    </article>
  </div>
  <article class="panel"><div class="panel-head"><h3>Historique complet</h3><span class="subtle-pill">${hist.length}</span></div>${rows||'<div class="empty-state">Aucune activité enregistrée.</div>'}${hist.length>shown?'<button class="secondary-btn" id="stMore" type="button" style="margin-top:12px">Voir plus</button>':""}</article>`;
  box.querySelectorAll("[data-p]").forEach(b=>b.onclick=()=>{period=Number(b.dataset.p);render()});
  const more=$("stMore");if(more)more.onclick=()=>{shown+=20;render()};
}
window.HP_STATS={compute:computeStats};
window.HP_STATS_RENDER=render;
if(typeof module!=="undefined")module.exports={computeStats};
})();
