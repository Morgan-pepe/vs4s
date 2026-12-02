'use strict';

const $=s=>document.querySelector(s);
const VIEWS={
  dashboard:{title:'Tableau de bord',sub:'Vue synthétique de l\'activité de démonstration'},
  inbox:{title:'Nouvelles images satellites',sub:'Choisir une acquisition à examiner'},
  treatment:{title:'Exploitation — Poste d\'analyse',sub:'Préparation, lancement puis consultation des résultats'},
  catalog:{title:'Base de référence',sub:'Catalogue des matériels et visuels connus, éléments non qualifiés'},
  automatic:{title:'Flux automatique',sub:'Supervision des traitements — 14 acquisitions satellite récemment traitées : résultats de démonstration'},
  history:{title:'Recherche historique',sub:'Occurrences d\'un matériel dans les images déjà traitées'},
  settings:{title:'Paramètres',sub:'Paramètres de démonstration et configuration de l\'interface'}
};
let currentView='dashboard';
let progressTimer=null;
let selectedDet=null;

function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

function toast(msg){
  const t=$('#toast'); t.textContent=msg; t.classList.add('show');
  clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('show'),2600);
}

function openModal(title,bodyHTML,footHTML,wide){
  $('#modaltitle').textContent=title;
  $('#modalcontent').innerHTML=bodyHTML||'';
  $('#modalfoot').innerHTML=footHTML||'';
  $('#modalbox').classList.toggle('wide',!!wide);
  $('#modalback').classList.add('open');
  paint($('#modalcontent'));
}
function closeModal(){ $('#modalback').classList.remove('open'); }

function paint(root){
  if(!root) return;
  root.querySelectorAll('canvas[data-scene]').forEach(c=>{
    const acq=getAcq(c.dataset.scene); if(!acq) return;
    const src=sceneCanvas(acq); const ctx=c.getContext('2d');
    c.width=src.width; c.height=src.height; ctx.drawImage(src,0,0);
  });
  root.querySelectorAll('canvas[data-crop]').forEach(c=>{
    const p=c.dataset.crop.split('|'); const det=getDet(p[0],p[1]); if(!det) return;
    const src=cropCanvas(det, +(c.dataset.w||160), +(c.dataset.h||120));
    const ctx=c.getContext('2d'); c.width=src.width; c.height=src.height; ctx.drawImage(src,0,0);
  });
  root.querySelectorAll('canvas[data-refvis]').forEach(c=>{
    const p=c.dataset.refvis.split('|'); const ref=getRef(p[0]); if(!ref) return;
    const src=refVisualCanvas(ref, +(p[1]||0));
    const ctx=c.getContext('2d'); c.width=src.width; c.height=src.height; ctx.drawImage(src,0,0);
  });
}

function statusTag(det){
  switch(det.status){
    case 'auto': return '<span class="tag green">≥ '+state.settings.seuilAuto+' % · auto</span>';
    case 'pending': return '<span class="tag amber">'+state.settings.seuilVal+'–'+state.settings.seuilAuto+' % · à valider</span>';
    case 'unknown': return '<span class="tag red">Aucun match · inconnu</span>';
    case 'confirmed': return '<span class="tag green">Validée par l\'interprète</span>';
    case 'qualified': return '<span class="tag blue">Qualifiée · '+esc(det.refId)+'</span>';
    case 'rejected': return '<span class="tag red">Correspondance écartée</span>';
  }
  return '';
}

function matchCard(det){
  const ref=getRef(det.refId);
  if(!ref) return '';
  const sc=det.score!=null?det.score+' %':'—';
  return `<div class="match">
    <div class="matchvisual"><canvas data-refvis="${ref.id}|0"></canvas></div>
    <div class="match-copy"><b>${esc(ref.name)}</b><small>${esc(ref.cat)} · ${esc(ref.id)}</small></div>
    <span class="score ${det.score!=null&&det.score<state.settings.seuilAuto?'mid':''}">${sc}</span>
  </div>`;
}

function setView(v){
  currentView=v;
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===v));
  document.querySelectorAll('.view').forEach(s=>s.classList.toggle('active',s.id==='view-'+v));
  $('#topbar-title').textContent=VIEWS[v].title;
  $('#topbar-sub').textContent=VIEWS[v].sub;
  ({dashboard:renderDashboard,inbox:renderInbox,treatment:renderTreatment,catalog:renderCatalog,automatic:renderAutomatic,history:renderHistory,settings:renderSettings})[v]();
  updateNavCount();
}
function refresh(){ setView(currentView); }

function updateNavCount(){
  const setBadge=(view,val)=>{
    const b=document.querySelector('#nav button[data-view="'+view+'"]');
    if(!b) return;
    let c=b.querySelector('.count');
    if(val>0){ if(!c){ c=document.createElement('span'); c.className='count'; b.appendChild(c);} c.textContent=val; }
    else if(c) c.remove();
  };
  setBadge('inbox', (state.newAcqs||[]).length);
  setBadge('automatic', state.acqs.length);
  setBadge('treatment', toExamine());
}

function pagehead(title,eyebrow,sub,actions){
  return `<div class="pagehead"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1><div class="subtitle">${esc(sub)}</div></div><div class="actions">${actions||''}</div></div>`;
}

function renderDashboard(){
  const c=countByStatus();
  const all=allAcqs();
  const recents=all.slice(0,5);
  const maxDet=Math.max(...all.map(a=>a.total));
  $('#view-dashboard').innerHTML=`
    ${pagehead('Tableau de bord','Vue d\'ensemble','Vision immédiate de l\'état du référentiel et des travaux à effectuer.')}
    <div class="grid4">
      <div class="card metric"><span>Matériels référencés</span><strong>${state.refs.length}</strong><small>${state.newQualifIds.length} créé(s) dans cette session</small></div>
      <div class="card metric"><span>Visuels capitalisés</span><strong>${totalVisuals()}</strong><small>visuels associés aux fiches de référence</small></div>
      <div class="card metric"><span>Images satellitaires</span><strong>${all.length}</strong><small>${state.acqs.length} en flux automatique · ${(state.newAcqs||[]).length} nouvelles à traiter</small></div>
      <div class="card metric"><span>Détections à examiner</span><strong>${toExamine()}</strong><small>${c.pending} à valider · ${c.unknown} inconnues</small></div>
    </div>
    <div class="section split">
      <div class="card">
        <div class="cardhead"><div><h3>Acquisitions récentes</h3><p>Principales caractéristiques des dernières acquisitions</p></div>
          <button class="btn small" data-go="inbox">Toutes les images</button></div>
        <div class="cardbody" style="padding:0">
          <table class="table"><thead><tr><th>Image</th><th>Date</th><th>Zone</th><th>Capteur</th><th>Résolution</th><th>Détections</th><th></th></tr></thead>
          <tbody>${recents.map(a=>`<tr><td class="mono"><b>${a.id}</b>${a.isNew?' <span class="tag amber">nouvelle</span>':''}</td><td>${a.date}</td><td>${esc(a.zone)}</td><td>${esc(a.capteur)}</td><td>${a.res}</td><td>${a.total}</td>
            <td><button class="btn small primary" data-analyze="${a.id}">Analyser</button></td></tr>`).join('')}</tbody></table>
        </div>
      </div>
      <div class="card">
        <div class="cardhead"><div><h3>Synthèse de l\'activité de traitement</h3><p>Répartition des détections du scénario</p></div></div>
        <div class="cardbody">
          <div class="kv">
            <div><span>Capitalisées auto (≥ ${state.settings.seuilAuto} %)</span><b>${c.auto+c.confirmed}</b></div>
            <div><span>À valider (${state.settings.seuilVal}–${state.settings.seuilAuto} %)</span><b>${c.pending}</b></div>
            <div><span>Non reconnues</span><b>${c.unknown+c.rejected}</b></div>
            <div><span>Qualifiées cette session</span><b>${c.qualified}</b></div>
          </div>
          <div class="mini-bars">${all.map(a=>`<div class="barcol"><div class="bar" style="--h:${Math.round(a.total/maxDet*82)}px"></div>${a.id.replace('SAT-','')}</div>`).join('')}</div>
          <div class="smalltext muted" style="margin-top:4px">Nombre de détections par acquisition (${all.length} acquisitions)</div>
          <div class="section">
            ${state.log.map(l=>`<div class="eventline"><span class="eventdot ${l.k==='red'?'red':(l.k==='amber'?'amber':'')}"></span><span>${esc(l.t)}</span></div>`).join('')||'<div class="empty">Aucune activité</div>'}
          </div>
        </div>
      </div>
    </div>
    <p class="footnote">Maquette interactive : les données, les résultats et les traitements sont simulés dans le navigateur. Les seuils (${state.settings.seuilVal} % / ${state.settings.seuilAuto} %) sont des paramètres illustratifs, et non des performances validées du moteur.</p>`;
  bindDashboard();
}

function bindDashboard(){
  const v=$('#view-dashboard');
  v.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>setView(b.dataset.go));
  v.querySelectorAll('[data-analyze]').forEach(b=>b.onclick=()=>{ state.currentAcqId=b.dataset.analyze; state.treatmentStep=1; setView('treatment'); });
}

function renderInbox(){
  const news=state.newAcqs||[];
  $('#view-inbox').innerHTML=`
    ${pagehead('Nouvelles images satellites','Flux d\'acquisition','Choisir une acquisition à examiner. Chaque image dispose de ses propres détections et de ses propres propositions de correspondance.',
      '<button class="btn" id="btn-synchro">⟳ Simuler une synchro</button>')}
    <div class="notice" style="margin-bottom:15px">Le scénario utilise trois vues complémentaires : une <b>vue générale de la base</b>, une <b>vue rapprochée d'une aire de stationnement</b> et une <b>vue d'alignement</b>. Les détections affichées sont propres à chaque image.</div>
    <div class="inboxgrid">
      ${news.map(a=>`<div class="card inboxcard">
        <div class="thumb"><canvas data-scene="${a.id}"></canvas></div>
        <div class="inboxbody">
          <b class="mono">${a.id}</b> <span class="tag blue">${esc(a.capteur)}</span> <span class="tag amber">À traiter</span>
          <p>${a.date} · ${esc(a.zone)}<br>${a.res} · GPS ${a.gps} · ${a.total} détection(s)</p>
          <div class="inboxfoot"><span class="tag ${a.analyzed?'green':'amber'}">${a.analyzed?'Analyse consultée':'Non analysée'}</span>
          <button class="btn small primary" data-analyze="${a.id}">Ouvrir le poste d'analyse</button></div>
        </div>
      </div>`).join('')}
    </div>`;
  paint($('#view-inbox'));
  $('#view-inbox').querySelectorAll('[data-analyze]').forEach(b=>b.onclick=()=>{ state.currentAcqId=b.dataset.analyze; state.treatmentStep=1; setView('treatment'); });
  const bs=$('#btn-synchro');
  if(bs) bs.onclick=()=>toast('Synchronisation simulée : '+news.length+' nouvelles acquisitions disponibles.');
}

function renderTreatment(){
  const acq=getAcq(state.currentAcqId)||allAcqs()[0];
  const v=$('#view-treatment');
  const step=state.treatmentStep;
  v.innerHTML=`
    ${pagehead('Poste d\'analyse','Exploitation',acq.id+' · '+esc(acq.zone)+' · '+acq.date)}
    <div class="steps">
      <div class="step ${step>=1?'current':''} ${step>1?'done':''}"><span class="num">1</span><span><b>Préparation et lancement</b><br><small class="muted">Contexte et paramètres de traitement</small></span></div>
      <div class="step ${step===2?'current':''}"><span class="num">2</span><span><b>Consultation des résultats</b><br><small class="muted">Détections et correspondances dans le contexte de l'image</small></span></div>
    </div>
    <div id="treat-zone"></div>`;
  const zone=$('#treat-zone');
  if(step===1){
    zone.innerHTML=`
      <div class="split">
        <div class="card">
          <div class="cardhead"><div><h3>Contexte de l'acquisition</h3><p>Informations associées à l'image source</p></div></div>
          <div class="cardbody">
            <div class="searchrow" style="margin-bottom:12px"><label class="smalltext muted">Acquisition :</label>
              <select id="acq-select">${allAcqs().map(a=>`<option value="${a.id}" ${a.id===acq.id?'selected':''}>${a.id} · ${esc(a.zone)} · ${a.date}${a.isNew?' · nouvelle':''}</option>`).join('')}</select></div>
            <div class="kv">
              <div><span>Identifiant</span><b class="mono">${acq.id}</b></div>
              <div><span>Date / heure</span><b>${acq.date}</b></div>
              <div><span>Zone observée</span><b>${esc(acq.zone)}</b></div>
              <div><span>Coordonnées GPS</span><b class="mono">${acq.gps}</b></div>
              <div><span>Capteur simulé</span><b>${esc(acq.capteur)}</b></div>
              <div><span>Résolution</span><b>${acq.res}</b></div>
            </div>
            <div class="viewer" style="border-radius:8px;border:1px solid var(--line)"><canvas class="scene" data-scene="${acq.id}"></canvas></div>
          </div>
        </div>
        <div class="card">
          <div class="cardhead"><div><h3>Paramètres de traitement</h3><p>Disponibles dans la maquette</p></div></div>
          <div class="cardbody">
            <div class="field"><label>Seuil de capitalisation automatique</label>
              <input type="number" value="${state.settings.seuilAuto}" disabled> <div class="smalltext muted">correspondance ≥ ${state.settings.seuilAuto} % capitalisée automatiquement (réglable dans Paramètres)</div></div>
            <div class="field"><label>Seuil de validation opérateur</label>
              <input type="number" value="${state.settings.seuilVal}" disabled> <div class="smalltext muted">scores entre ${state.settings.seuilVal} % et ${state.settings.seuilAuto} % proposés à validation</div></div>
            <div class="field"><label>Options</label>
              <div class="smalltext"><span class="tag blue">Détection d'objets</span> <span class="tag blue">Recherche visuelle</span> <span class="tag blue">Géolocalisation</span></div></div>
            <div id="launch-zone">
              <button class="btn primary" id="btn-launch" style="width:100%;padding:12px">▶ Lancer l'analyse de ${acq.id}</button>
              <div class="smalltext muted" style="margin-top:8px;text-align:center">Traitement simulé dans le navigateur — aucun appel à Engine 8.</div>
            </div>
          </div>
        </div>
      </div>`;
    paint(zone);
    $('#acq-select').onchange=e=>{ state.currentAcqId=e.target.value; state.treatmentStep=1; renderTreatment(); };
    const bl=$('#btn-launch');
    if(bl) bl.onclick=()=>launchAnalysis(acq.id);
  }else{
    const c=countByStatus();
    const acqC={auto:0,pending:0,unknown:0,other:0};
    acq.detections.forEach(d=>{ if(d.status==='auto'||d.status==='confirmed'||d.status==='qualified') acqC.auto++; else if(d.status==='pending') acqC.pending++; else if(d.status==='unknown'||d.status==='rejected') acqC.unknown++; });
    zone.innerHTML=`
      <div class="section" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:13px">
        <span class="tag green">${acqC.auto} correspondances reconnues</span>
        <span class="tag amber">${acqC.pending} à valider</span>
        <span class="tag red">${acqC.unknown} non reconnues</span>
        <span class="tag">${acq.detections.length} détections au total</span>
        <button class="btn small" id="btn-relaunch">↺ Relancer l'analyse</button>
      </div>
      <div class="split">
        <div class="card">
          <div class="cardhead"><div><h3>Image et repères de détection</h3><p>${acq.id} · cliquez sur un repère pour examiner l'objet</p></div></div>
          <div class="viewer"><canvas class="scene" data-scene="${acq.id}"></canvas>
            ${acq.detections.map((d,i)=>`<div class="bbox ${d.status==='pending'?'pending':(d.status==='unknown'||d.status==='rejected')?'unknown':''} ${selectedDet&&selectedDet.detId===d.id?'selected':''}" style="left:${d.bbox.x}%;top:${d.bbox.y}%;width:${d.bbox.w}%;height:${d.bbox.h}%" data-det="${d.id}"><span>${d.id.replace(acq.id+'-','')}${d.score!=null?' · '+d.score+'%':''}</span></div>`).join('')}
          </div>
          <div class="legend">
            <span><i style="background:#45d6a6"></i>Reconnue (auto/validée)</span>
            <span><i style="background:#f0b429"></i>À valider</span>
            <span><i style="background:#e05c62"></i>Non reconnue</span>
          </div>
        </div>
        <div class="card">
          <div class="cardhead"><div><h3>Détections (${acq.detections.length})</h3><p>Objets détectés sur l'acquisition</p></div></div>
          <div class="cardbody"><div class="detlist">
            ${acq.detections.map(d=>`<div class="detrow ${selectedDet&&selectedDet.detId===d.id?'active':''}" data-det="${d.id}">
              <div class="detthumb"><canvas data-crop="${acq.id}|${d.id}" data-w="120" data-h="90"></canvas></div>
              <div class="detinfo"><b class="mono">${d.id}</b><small>${d.score!=null?'score '+d.score+' %':'aucun match'} · ${d.type==='plane'?'aéronef':'véhicule'}</small></div>
              ${statusTag(d)}
            </div>`).join('')}
          </div></div>
        </div>
      </div>
      <div id="det-detail"></div>`;
    paint(zone);
    zone.querySelectorAll('.bbox').forEach(b=>b.onclick=()=>{ selectedDet={acqId:acq.id,detId:b.dataset.det}; renderTreatment(); });
    zone.querySelectorAll('.detrow').forEach(b=>b.onclick=()=>{ selectedDet={acqId:acq.id,detId:b.dataset.det}; renderTreatment(); });
    $('#btn-relaunch').onclick=()=>{ state.treatmentStep=1; renderTreatment(); };
    if(selectedDet&&selectedDet.acqId===acq.id) renderDetDetail(selectedDet.acqId,selectedDet.detId);
    else selectedDet=null;
  }
}

function launchAnalysis(acqId){
  const acq=getAcq(acqId);
  state.analyzing=true;
  let p=0;
  renderTreatment();
  const lz=$('#launch-zone');
  if(lz) lz.innerHTML=`<div class="smalltext muted">Analyse de ${acqId} en cours… <span id="pct">0</span> %</div><div class="progress"><div id="pbar"></div></div>`;
  clearInterval(progressTimer);
  progressTimer=setInterval(()=>{
    p+=Math.random()*14+6;
    if(p>=100){
      p=100; clearInterval(progressTimer);
      acq.analyzed=true; state.analyzing=false; state.treatmentStep=2;
      logActivity(acqId+' analysée : '+acq.detections.length+' détections traitées','green');
      toast('Analyse terminée : '+acq.detections.length+' détections sur '+acqId);
      renderTreatment();
      return;
    }
    const bar=$('#pbar'), pct=$('#pct');
    if(bar) bar.style.width=p+'%';
    if(pct) pct.textContent=Math.floor(p);
  },140);
}

function renderDetDetail(acqId,detId){
  const det=getDet(acqId,detId); if(!det) return;
  const acq=getAcq(acqId);
  let body='';
  if(det.status==='auto'){
    body=`<div class="notice green">Correspondance de ${det.score} % ≥ seuil automatique (${state.settings.seuilAuto} %) : capitalisée automatiquement dans le référentiel.</div>${matchCard(det)}`;
  }else if(det.status==='confirmed'){
    body=`<div class="notice green">Correspondance validée par l'interprète (score ${det.score} %). Le visuel est ajouté à la fiche de référence.</div>${matchCard(det)}`;
  }else if(det.status==='pending'){
    body=`<div class="notice amber">Score intermédiaire (${det.score} %) : cette correspondance est proposée à validation. Examinez le candidat puis validez ou écartez.</div>
      ${matchCard(det)}
      <div class="actions"><button class="btn success small" id="btn-validate">✓ Valider la correspondance</button>
      <button class="btn danger small" id="btn-reject">✕ Écarter</button></div>`;
  }else if(det.status==='unknown'||det.status==='rejected'){
    body=`<div class="notice red">Aucun match satisfaisant dans la base de référence. Cet élément est conservé comme matériel non reconnu et peut faire l'objet d'une qualification.</div>
      <div class="actions"><button class="btn primary small" id="btn-qualify">＋ Qualifier ce matériel</button></div>`;
  }else if(det.status==='qualified'){
    body=`<div class="notice">Ce matériel a été qualifié : fiche <b class="mono">${esc(det.refId)}</b> créée dans la base de référence.</div>
      <div class="actions"><button class="btn small primary" id="btn-goto-history">🕘 Rechercher ses occurrences historiques</button></div>`;
  }
  $('#det-detail').innerHTML=`
    <div class="card section">
      <div class="cardhead"><div><h3>Examen de la détection ${esc(det.id)}</h3><p>${acq.id} · ${esc(acq.zone)} · ${acq.date}</p></div>${statusTag(det)}</div>
      <div class="cardbody">
        <div class="compare">
          <div class="cmp"><div class="crop"><canvas data-crop="${acqId}|${detId}" data-w="320" data-h="220"></canvas></div><b>Visuel détecté (crop)</b></div>
          <div class="cmp"><div class="crop"><canvas class="scene" data-scene="${acqId}" style="width:100%;height:150px;object-fit:cover"></canvas></div><b>Contexte de l'acquisition</b></div>
        </div>
        <div class="kv">
          <div><span>Détection</span><b class="mono">${det.id}</b></div>
          <div><span>Type estimé</span><b>${det.type==='plane'?'Aéronef':'Véhicule terrestre'}</b></div>
          <div><span>Score de correspondance</span><b>${det.score!=null?det.score+' %':'—'}</b></div>
          <div><span>Proposition</span><b>${det.refId?esc(det.refId):'Aucune'}</b></div>
        </div>
        ${body}
      </div>
    </div>`;
  paint($('#det-detail'));
  const bv=$('#btn-validate');
  if(bv) bv.onclick=()=>{
    det.status='confirmed';
    const ref=getRef(det.refId); if(ref) ref.meta.Visuals=(ref.meta.Visuals||0)+1;
    logActivity(det.id+' : correspondance validée ('+det.score+' %) avec '+det.refId,'green');
    toast('Correspondance validée — visuel capitalisé sur '+det.refId);
    selectedDet=null; refresh();
  };
  const br=$('#btn-reject');
  if(br) br.onclick=()=>{
    det.status='rejected';
    logActivity(det.id+' : correspondance écartée ('+det.score+' %)', 'amber');
    toast('Correspondance écartée — élément conservé comme non qualifié');
    selectedDet=null; refresh();
  };
  const bq=$('#btn-qualify');
  if(bq) bq.onclick=()=>openQualifyModal(det);
  const bh=$('#btn-goto-history');
  if(bh) bh.onclick=()=>{ state.historyPref=det.refId; setView('history'); };
}

function openUnknownModal(det){
  const acq=getAcq(det.acqId);
  openModal('Matériel non reconnu',
    `<div class="compare">
       <div class="cmp"><div class="crop"><canvas data-crop="${det.acqId}|${det.id}" data-w="320" data-h="220"></canvas></div><b>Visuel de la détection ${esc(det.id)}</b></div>
       <div class="cmp"><div class="crop"><canvas class="scene" data-scene="${det.acqId}" style="width:100%;height:150px;object-fit:cover"></canvas></div><b>${esc(det.acqId)} · ${esc(acq.zone)}</b></div>
     </div>
     <p class="smalltext muted" style="margin-top:10px">${esc(acq.date)} · GPS ${acq.gps} · capteur ${esc(acq.capteur)} · résolution ${acq.res}</p>
     <div class="notice red">Aucun match identifié. Aucune correspondance suffisamment proche dans la base de référence.</div>
     <p class="smalltext">Vous pouvez créer une fiche pour ce matériel : il deviendra une nouvelle référence pour les recherches ultérieures, et vous pourrez rechercher ses occurrences antérieures parmi les détections non qualifiées.</p>`,
    `<button class="btn" id="m-close">Fermer</button><button class="btn primary" id="m-qualify">＋ Qualifier ce matériel et rechercher dans l'historique</button>`);
  $('#m-close').onclick=closeModal;
  $('#m-qualify').onclick=()=>{ closeModal(); openQualifyModal(det); };
}

function openQualifyModal(det){
  const acq=getAcq(det.acqId);
  openModal('Qualification d\'un matériel inconnu',
    `<div class="compare" style="margin-bottom:8px">
       <div class="cmp"><div class="crop"><canvas data-crop="${det.acqId}|${det.id}" data-w="300" data-h="200"></canvas></div><b>Visuel examiné · ${esc(det.id)}</b></div>
       <div class="cmp"><div class="crop"><canvas class="scene" data-scene="${det.acqId}" style="width:100%;height:150px;object-fit:cover"></canvas></div><b>Contexte · ${esc(det.acqId)}</b></div>
     </div>
     <div class="form2">
       <div class="field"><label>Nom / désignation *</label><input id="q-nom" placeholder="ex. Drone tactique"></div>
       <div class="field"><label>Catégorie *</label><select id="q-cat"><option>Aéronef de combat</option><option>Aéronef d'entraînement</option><option>Drone</option><option>Matériel terrestre</option><option>Infrastructure</option><option>Autre</option></select></div>
       <div class="field"><label>Localisation / zone</label><input id="q-zone" value="${esc(acq.zone)}"></div>
       <div class="field"><label>Coordonnées GPS</label><input id="q-gps" class="mono" value="${esc(acq.gps)}"></div>
     </div>
     <div class="field"><label>Informations et notes complémentaires</label><textarea id="q-notes" placeholder="Observations de l'interprète, contexte, particularités visuelles…">Détection ${det.id} sur ${det.acqId} (${acq.date}). Aucun match dans le référentiel.</textarea></div>`,
    `<button class="btn" id="q-cancel">Annuler</button><button class="btn primary" id="q-submit">✓ Créer la fiche de référence</button>`);
  $('#q-cancel').onclick=closeModal;
  $('#q-submit').onclick=()=>{
    const nom=$('#q-nom').value.trim();
    if(!nom){ toast('Veuillez renseigner une désignation.'); $('#q-nom').focus(); return; }
    const ref=createRefFromDetection(det,{nom:nom,cat:$('#q-cat').value,zone:$('#q-zone').value.trim(),gps:$('#q-gps').value.trim(),notes:$('#q-notes').value.trim()});
    closeModal();
    logActivity('Nouvelle fiche créée : '+ref.id+' « '+ref.name+' » (depuis '+det.id+')','green');
    toast('Fiche '+ref.id+' créée — le référentiel est enrichi.');
    state.historyPref=ref.id;
    selectedDet=null;
    refresh();
    openModal('Fiche créée — '+ref.id,
      `<div class="notice green">Le matériel <b>${esc(ref.name)}</b> (${esc(ref.cat)}) est désormais référencé. Une nouvelle référence sert aux acquisitions futures <b>et</b> permet de retrouver des éléments présents dans des images déjà analysées.</div>
       <p class="smalltext">Lancer une recherche historique pour retrouver les occurrences de ce matériel, y compris parmi les détections antérieurement non qualifiées (rétro-enrichissement).</p>`,
      `<button class="btn" id="r-close">Plus tard</button><button class="btn primary" id="r-hist">🕘 Rechercher les occurrences historiques</button>`);
    $('#r-close').onclick=closeModal;
    $('#r-hist').onclick=()=>{ closeModal(); setView('history'); };
  };
}

function createRefFromDetection(det,f){
  const acq=getAcq(det.acqId);
  const id='REF-'+String(state.refs.length+1).padStart(3,'0');
  const ref={id:id,name:f.nom,cat:f.cat,type:det.type,zone:f.zone||acq.zone,gps:f.gps||acq.gps,desc:f.notes,
             meta:{Visuals:1,Origine:det.acqId+' · '+det.id,Catégorie:f.cat},new:true};
  state.refs.push(ref);
  det.status='qualified'; det.refId=id;
  const pool=poolUnqualified().filter(d=>d.id!==det.id);
  state.retro[id]=pool.map(d=>{
    const s=72+((d.id.charCodeAt(d.id.length-2)*13+d.id.length*7)%25);
    const a=getAcq(d.acqId);
    return {acqId:d.acqId,detId:d.id,date:a.date,zone:a.zone,gps:a.gps,score:s,det:d,retro:true};
  }).filter(o=>o.score>=state.settings.seuilVal)
    .sort((a,b)=>b.score-a.score);
  state.newQualifIds.push(id);
  return ref;
}

function renderCatalog(){
  const v=$('#view-catalog');
  const tab=state.catalogTab||'refs';
  const pool=poolUnqualified();
  v.innerHTML=`
    ${pagehead('Base de référence','Référentiel','Catalogue des matériels et visuels connus. Lorsqu\'un élément inconnu est qualifié, il devient une nouvelle référence pour les recherches ultérieures.')}
    <div class="tabs">
      <button data-tab="refs" class="${tab==='refs'?'active':''}">Fiches de référence (${state.refs.length})</button>
      <button data-tab="pool" class="${tab==='pool'?'active':''}">Éléments non qualifiés (${pool.length})</button>
    </div>
    <div id="catalog-zone"></div>`;
  const zone=$('#catalog-zone');
  v.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{ state.catalogTab=b.dataset.tab; renderCatalog(); });
  if(tab==='refs'){
    const sel=state.catalogSel||state.refs[0].id;
    const ref=getRef(sel);
    zone.innerHTML=`
      <div class="cataloglayout">
        <div class="cataloggrid">
          ${state.refs.map(r=>`<div class="catalogitem ${r.id===sel?'selected':''}" data-ref="${r.id}">
            <div class="cvisual"><canvas data-refvis="${r.id}|0"></canvas></div>
            <b>${esc(r.name)}</b><small>${esc(r.cat)} · ${r.meta.Visuals||0} visuel(s) ${r.new?'<span class="tag blue">nouveau</span>':''}</small>
          </div>`).join('')}
        </div>
        <div class="card"><div class="cardbody detail">
          ${ref?`<div class="detailhead">
            <div class="cvisual"><canvas data-refvis="${ref.id}|0"></canvas></div>
            <div><span class="tag blue">${esc(ref.id)}</span><h2>${esc(ref.name)}</h2><span class="tag">${esc(ref.cat)}</span></div>
          </div>
          <p class="smalltext" style="margin-top:10px">${esc(ref.desc||'—')}</p>
          <div class="kv">
            <div><span>Localisation / zone</span><b>${esc(ref.zone)}</b></div>
            <div><span>Coordonnées GPS</span><b class="mono">${esc(ref.gps)}</b></div>
            ${Object.entries(ref.meta).map(([k,val])=>`<div><span>${esc(k)}</span><b>${esc(val)}</b></div>`).join('')}
          </div>
          <h3 style="font-size:12px">Visuels de référence (${ref.meta.Visuals||0})</h3>
          <div class="gallery">${[0,1,2].map(i=>`<div class="gitem"><canvas data-refvis="${ref.id}|${i}"></canvas></div>`).join('')}</div>
          <div class="actions" style="margin-top:12px"><button class="btn small primary" id="cat-hist">🕘 Rechercher les occurrences</button></div>`
          :'<div class="empty">Sélectionnez une fiche</div>'}
        </div></div>
      </div>`;
    paint(zone);
    zone.querySelectorAll('.catalogitem').forEach(c=>c.onclick=()=>{ state.catalogSel=c.dataset.ref; renderCatalog(); });
    const ch=$('#cat-hist');
    if(ch) ch.onclick=()=>{ state.historyPref=sel; setView('history'); };
  }else{
    zone.innerHTML=`
      <div class="card"><div class="cardhead"><div><h3>Détections non qualifiées (${pool.length})</h3><p>Éléments non identifiés conservés pour reprise ultérieure — aucun n'est perdu</p></div></div>
      <div class="cardbody" style="padding:6px 15px">
        ${pool.length?pool.map(d=>{ const a=getAcq(d.acqId); return `<div class="hrow">
          <canvas class="sat" data-scene="${d.acqId}"></canvas>
          <div class="cropthumb"><canvas data-crop="${d.acqId}|${d.id}" data-w="120" data-h="90"></canvas></div>
          <div><b class="mono">${d.id}</b><small>${a.id} · ${a.date} · ${esc(a.zone)} · GPS ${a.gps}</small><div style="margin-top:4px">${statusTag(d)}</div></div>
          <div class="actions"><button class="btn small" data-examine="${d.acqId}|${d.id}">Examiner</button>
          <button class="btn small primary" data-qualify="${d.acqId}|${d.id}">Qualifier</button></div>
        </div>`;}).join(''):'<div class="empty">Aucun élément non qualifié — tout a été traité.</div>'}
      </div></div>`;
    paint(zone);
    zone.querySelectorAll('[data-examine]').forEach(b=>b.onclick=()=>{ const p=b.dataset.examine.split('|'); openUnknownModal(getDet(p[0],p[1])); });
    zone.querySelectorAll('[data-qualify]').forEach(b=>b.onclick=()=>{ const p=b.dataset.qualify.split('|'); openQualifyModal(getDet(p[0],p[1])); });
  }
}

function renderAutomatic(){
  const v=$('#view-automatic');
  const open=state.openAutoRow==null?0:state.openAutoRow;
  const tot=state.acqs.reduce((s,a)=>s+a.total,0);
  const auto=state.acqs.reduce((s,a)=>s+a.autoN,0);
  const pend=state.acqs.reduce((s,a)=>s+a.pendN,0);
  const unk=state.acqs.reduce((s,a)=>s+a.unkN,0);
  v.innerHTML=`
    ${pagehead('Flux automatique','Supervision des traitements','14 acquisitions satellite récemment traitées : résultats de démonstration.')}
    <div class="card section" style="margin-top:0">
      <div class="cardhead"><div><h3>Lot récent</h3><p>${state.acqs.length} acquisitions prises en charge automatiquement — détection automatique, comparaison Visual Search et tri des résultats selon leur score de similarité.</p></div>
        <span class="tag blue">${state.acqs.length} images traitées</span></div>
      <div class="cardbody"><div class="grid4">
        <div class="card metric"><span>Détections totales</span><strong>${tot}</strong><small>Sur les ${state.acqs.length} acquisitions</small></div>
        <div class="card metric"><span>Capitalisées automatiquement</span><strong>${auto}</strong><small>Correspondance ≥ ${state.settings.seuilAuto} %</small></div>
        <div class="card metric"><span>À valider</span><strong>${pend}</strong><small>Correspondance de ${state.settings.seuilVal} à ${state.settings.seuilAuto} %</small></div>
        <div class="card metric"><span>Non reconnues</span><strong>${unk}</strong><small>Sans correspondance suffisante</small></div>
      </div></div>
    </div>
    <div class="card section">
      <div class="cardhead"><div><h3>Images satellite traitées</h3><p>Chaque ligne résume le résultat du traitement — cliquez pour ouvrir le détail. La première acquisition est ouverte : un matériel non reconnu reste à traiter.</p></div></div>
      <div class="cardbody" style="padding:0">
      <table class="table"><thead><tr>
        <th></th><th>Acquisition</th><th>Date</th><th>Zone</th><th>État</th><th>Détections</th><th>≥ ${state.settings.seuilAuto} % auto</th><th>À valider</th><th>Inconnus</th>
      </tr></thead><tbody>
      ${state.acqs.map((a,i)=>`<tr class="clickable" data-row="${i}">
        <td style="width:86px"><canvas class="satthumb" data-scene="${a.id}" style="width:78px;height:50px;object-fit:cover;border-radius:5px;background:#17251e"></canvas></td>
        <td class="mono"><b>${a.id}</b></td><td>${a.date}</td><td>${esc(a.zone)}</td>
        <td><span class="tag green">Traité automatiquement</span></td>
        <td><b>${a.total}</b></td>
        <td><span class="tag green">${a.autoN}</span></td>
        <td><span class="tag amber">${a.pendN}</span></td>
        <td>${a.unkN?`<span class="tag red">${a.unkN}</span>`:'<span class="muted">0</span>'}</td>
      </tr>
      ${i===open?`<tr><td colspan="9" style="padding:0"><div class="auto-detail">${autoDetail(a)}</div></td></tr>`:''}`).join('')}
      </tbody></table>
    </div></div>
    <p class="footnote">Les chiffres et résultats sont fictifs et servent uniquement à illustrer le parcours fonctionnel : passage d'un traitement image par image à une logique de flux d'acquisitions.</p>`;
  paint(v);
  v.querySelectorAll('tr[data-row]').forEach(r=>r.onclick=()=>{ state.openAutoRow=state.openAutoRow===+r.dataset.row?-1:+r.dataset.row; renderAutomatic(); });
  v.querySelectorAll('[data-examine]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); const p=b.dataset.examine.split('|'); openUnknownModal(getDet(p[0],p[1])); });
  v.querySelectorAll('[data-qualify]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); const p=b.dataset.qualify.split('|'); openQualifyModal(getDet(p[0],p[1])); });
  v.querySelectorAll('[data-validate]').forEach(b=>b.onclick=e=>{
    e.stopPropagation();
    const p=b.dataset.validate.split('|'); const det=getDet(p[0],p[1]);
    det.status='confirmed'; const ref=getRef(det.refId); if(ref) ref.meta.Visuals=(ref.meta.Visuals||0)+1;
    logActivity(det.id+' validée depuis le flux ('+det.score+' %)','green');
    toast('Correspondance validée'); refresh();
  });
}

function autoDetail(a){
  const known=a.detections.filter(d=>d.status==='auto'||d.status==='confirmed');
  const pend=a.detections.filter(d=>d.status==='pending');
  const unk=a.detections.filter(d=>d.status==='unknown'||d.status==='rejected'||d.status==='qualified');
  const is14=a.id==='SAT-014';
  return `
    <h3 style="font-size:13px;margin:2px 0 8px">${a.id} · Résultat détaillé du traitement</h3>
    ${is14?`<div class="notice">Exemple représentatif de la chaîne de traitement : <b>${a.total} détections</b> — <b>${known.length} correspondances automatiques</b>, <b>${pend.length} à valider</b>, <b>${unk.length} matériel non reconnu</b>.</div>`:''}
    <div class="auto-group"><h4><span class="tag green">${known.length} correspondances ≥ ${state.settings.seuilAuto} % · ajout automatique au référentiel</span></h4>
      <div class="thumbrow">${known.slice(0,8).map(d=>`<div class="t"><div class="cropthumb"><canvas data-crop="${a.id}|${d.id}" data-w="96" data-h="72"></canvas></div>${d.score}%</div>`).join('')}${known.length>8?`<div class="t">+${known.length-8}</div>`:''}</div></div>
    <div class="auto-group"><h4><span class="tag amber">${pend.length} correspondances ${state.settings.seuilVal}–${state.settings.seuilAuto} % · validation requise</span></h4>
      ${pend.map(d=>`<div class="match" style="max-width:520px">
        <div class="matchvisual"><canvas data-refvis="${d.refId}|1"></canvas></div>
        <div class="match-copy"><b class="mono">${d.id}</b><small>candidat ${esc(d.refId)} · ${esc(getRef(d.refId)?getRef(d.refId).name:'')}</small></div>
        <div style="display:flex;gap:6px;align-items:center"><span class="score mid">${d.score} %</span><button class="btn small success" data-validate="${a.id}|${d.id}">Valider</button></div>
      </div>`).join('')||'<div class="smalltext muted">Aucun cas intermédiaire.</div>'}</div>
    <div class="auto-group"><h4><span class="tag red">${unk.length} matériel non reconnu</span></h4>
      ${unk.map(d=>`<div class="unknowntile" data-examine="${a.id}|${d.id}" style="max-width:520px">
        <div class="cropthumb"><canvas data-crop="${a.id}|${d.id}" data-w="96" data-h="72"></canvas></div>
        <div><b>Matériel non reconnu · ${d.id}</b><small>Aucun match — cliquez pour examiner et engager la qualification</small></div>
      </div>`).join('')||'<div class="smalltext muted">Aucun élément inconnu.</div>'}</div>`;
}

function renderHistory(){
  const v=$('#view-history');
  const pref=state.historyPref||state.refs[0].id;
  const ref=getRef(pref)||state.refs[0];
  v.innerHTML=`
    ${pagehead('Recherche historique','Occurrences','Retrouvez les occurrences d\'un matériel dans les images déjà traitées, y compris parmi les détections antérieurement non qualifiées.')}
    <div class="historyws">
      <div class="card"><div class="cardhead"><div><h3>Recherche</h3><p>Matériel du référentiel</p></div></div>
      <div class="cardbody">
        <div class="field"><label>Matériel recherché</label>
          <select id="h-ref">${state.refs.map(r=>`<option value="${r.id}" ${r.id===ref.id?'selected':''}>${r.id} · ${esc(r.name)}${r.new?' (nouveau)':''}</option>`).join('')}</select></div>
        <div class="field"><label class="smalltext" style="display:flex;gap:7px;align-items:center;font-weight:400;color:var(--text)">
          <input type="checkbox" id="h-retro" style="width:auto" ${state.newQualifIds.includes(ref.id)?'checked':''}> Inclure les détections non qualifiées (rétro-enrichissement)</label>
          <div class="smalltext muted">Une nouvelle référence permet aussi de retrouver des éléments présents dans des images déjà analysées.</div></div>
        <button class="btn primary" id="h-search" style="width:100%">🕘 Lancer la recherche</button>
        <div id="h-results" style="margin-top:14px"></div>
      </div></div>
      <div class="card"><div class="cardhead"><div><h3>Occurrences trouvées</h3><p id="h-count"></p></div></div>
      <div class="cardbody" id="h-list" style="padding:6px 15px"><div class="empty">Lancez une recherche pour consulter les occurrences.</div></div></div>
    </div>`;
  $('#h-ref').onchange=e=>{ state.historyPref=e.target.value; renderHistory(); };
  $('#h-search').onclick=()=>runHistorySearch();
  if(state.historyPref) runHistorySearch();
}

function runHistorySearch(){
  const refId=($('#h-ref')&&$('#h-ref').value)||state.historyPref||state.refs[0].id;
  const ref=getRef(refId);
  const withRetro=$('#h-retro')&&$('#h-retro').checked;
  const occ=historyOccurrences(refId);
  const retro=withRetro?retroOccurrences(refId):[];
  const list=$('#h-list');
  $('#h-count').textContent=(occ.length+retro.length)+' occurrence(s) pour '+refId;
  list.innerHTML=(occ.length===0&&retro.length===0)?'<div class="empty">Aucune occurrence trouvée pour ce matériel.</div>':
    occ.map(o=>`<div class="hrow ${o.status==='confirmed'?'confirmed':''}">
      <canvas class="sat" data-scene="${o.acqId}"></canvas>
      <div class="cropthumb"><canvas data-crop="${o.acqId}|${o.detId}" data-w="120" data-h="90"></canvas></div>
      <div><b class="mono">${o.detId}</b><small>${o.acqId} · ${o.date} · ${esc(o.zone)} · GPS ${o.gps}</small>
        <div style="margin-top:4px">${statusTag(o.det)} <span class="tag blue">score ${o.score} %</span></div></div>
      <span class="tag blue">${esc(ref.name)}</span>
    </div>`).join('')
    +(retro.length?`<div class="auto-group" style="padding:10px 0"><h4><span class="tag amber">${retro.length} occurrence(s) antérieure(s) retrouvée(s) par rétro-enrichissement (détections non qualifiées)</span></h4></div>`:'' )
    +retro.map(o=>`<div class="hrow">
      <canvas class="sat" data-scene="${o.acqId}"></canvas>
      <div class="cropthumb"><canvas data-crop="${o.acqId}|${o.detId}" data-w="120" data-h="90"></canvas></div>
      <div><b class="mono">${o.detId}</b><small>${o.acqId} · ${o.date} · ${esc(o.zone)} · GPS ${o.gps}</small>
        <div style="margin-top:4px"><span class="tag amber">Anciennement non qualifiée</span> <span class="tag blue">score ${o.score} % vs ${refId}</span></div></div>
      <span class="tag blue">${esc(ref.name)}</span>
    </div>`).join('');
  paint(list);
}

function renderSettings(){
  const c=countByStatus();
  $('#view-settings').innerHTML=`
    ${pagehead('Paramètres','Configuration','Paramètres de démonstration et éléments de configuration de l\'interface.')}
    <div class="split">
      <div class="card"><div class="cardhead"><div><h3>Seuils de correspondance (illustratifs)</h3><p>Ils répartissent les actions entre traitement automatique et intervention humaine</p></div></div>
      <div class="cardbody">
        <div class="form2">
          <div class="field"><label>Capitalisation automatique si score ≥ (%)</label><input type="number" id="s-auto" min="50" max="100" value="${state.settings.seuilAuto}"></div>
          <div class="field"><label>Validation opérateur si score ≥ (%)</label><input type="number" id="s-val" min="1" max="99" value="${state.settings.seuilVal}"></div>
        </div>
        <div class="notice">≥ <span id="s-a2">${state.settings.seuilAuto}</span> % : capitalisation automatique · entre <span id="s-v2">${state.settings.seuilVal}</span> % et <span id="s-a3">${state.settings.seuilAuto}</span> % : proposition à validation · en dessous : élément inconnu. Les seuils sont des paramètres illustratifs de la maquette, non des performances validées du moteur.</div>
        <div class="actions"><button class="btn primary" id="s-apply">Appliquer et reclasser les détections</button></div>
        <div class="kv" style="margin-top:14px">
          <div><span>Actuellement auto / validées</span><b>${c.auto+c.confirmed}</b></div>
          <div><span>Actuellement à valider</span><b>${c.pending}</b></div>
          <div><span>Actuellement inconnues</span><b>${c.unknown+c.rejected}</b></div>
          <div><span>Éléments non qualifiés en attente</span><b>${poolUnqualified().length}</b></div>
        </div>
      </div></div>
      <div class="card"><div class="cardhead"><div><h3>Scénario de démonstration</h3><p>Données simulées</p></div></div>
      <div class="cardbody">
        <div class="kv">
          <div><span>Acquisitions simulées</span><b>${allAcqs().length}</b></div>
          <div><span>Fiches de référence</span><b>${state.refs.length}</b></div>
          <div><span>Détections totales</span><b>${allAcqs().reduce((s,a)=>s+a.total,0)}</b></div>
          <div><span>Nouvelles fiches cette session</span><b>${state.newQualifIds.length}</b></div>
        </div>
        <div class="actions"><button class="btn warn" id="s-reset">↺ Réinitialiser la démonstration</button></div>
        <div class="notice" style="margin-top:12px">Cette maquette est une démonstration fonctionnelle : acquisitions, scores et traitements sont fictifs et simulés dans le navigateur. Aucune donnée n'est persistée dans une base opérationnelle et aucun traitement n'est exécuté par Engine 8.</div>
      </div></div>
    </div>`;
  $('#s-auto').oninput=e=>{ $('#s-a2').textContent=e.target.value; $('#s-a3').textContent=e.target.value; };
  $('#s-val').oninput=e=>{ $('#s-v2').textContent=e.target.value; };
  $('#s-apply').onclick=()=>{
    let a=+$('#s-auto').value, v=+$('#s-val').value;
    if(!(a>v&&v>0&&a<=100)){ toast('Seuils invalides : 0 < validation < auto ≤ 100.'); return; }
    state.settings.seuilAuto=a; state.settings.seuilVal=v;
    allAcqs().forEach(acq=>acq.detections.forEach(classifyDetection));
    logActivity('Seuils mis à jour : auto ≥ '+a+' %, validation ≥ '+v+' %','amber');
    toast('Seuils appliqués — les détections non traitées ont été reclassées.');
    refresh();
  };
  $('#s-reset').onclick=()=>{
    clearInterval(progressTimer);
    initState(); selectedDet=null; state.treatmentStep=1; state.openAutoRow=0; state.catalogTab='refs';
    toast('Démonstration réinitialisée.');
    setView('dashboard');
  };
}

function bindChrome(){
  document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>setView(b.dataset.view));
  $('#modalclose').onclick=closeModal;
  $('#modalback').addEventListener('click',e=>{ if(e.target===$('#modalback')) closeModal(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeModal(); });
}

initState();
bindChrome();
setView('dashboard');
