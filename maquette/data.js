'use strict';

function mulberry32(a){
  return function(){
    a|=0; a=a+0x6D2B79F5|0;
    let t=Math.imul(a^a>>>15,1|a);
    t=t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}

function makeCanvas(w,h){
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  return c;
}

function drawGround(ctx,w,h,r){
  const g=ctx.createLinearGradient(0,0,w,h);
  g.addColorStop(0,'#41503a');
  g.addColorStop(.55,'#39452f');
  g.addColorStop(1,'#2c3626');
  ctx.fillStyle=g;
  ctx.fillRect(0,0,w,h);
  for(let i=0;i<170;i++){
    const rr=20+r()*70, gg=32+r()*70, bb=22+r()*45;
    ctx.fillStyle=`rgba(${rr|0},${gg|0},${bb|0},${0.12+r()*0.18})`;
    const s=4+r()*26;
    ctx.fillRect(r()*w, r()*h, s, s);
  }
  ctx.fillStyle='#5b6065';
  ctx.fillRect(w*0.07,h*0.40,w*0.58,h*0.17);
  ctx.fillStyle='#4c5054';
  ctx.fillRect(w*0.69,h*0.08,w*0.045,h*0.84);
  ctx.fillStyle='#c9cac4';
  for(let x=w*0.09;x<w*0.63;x+=w*0.055) ctx.fillRect(x,h*0.48,w*0.018,h*0.012);
  ctx.fillStyle='#6b6257';
  for(let i=0;i<9;i++){
    ctx.fillRect(w*0.05+r()*w*0.9, h*0.66+r()*h*0.3, 10+r()*24, 8+r()*15);
  }
  ctx.strokeStyle='#575b56';
  ctx.lineWidth=3;
  ctx.beginPath(); ctx.moveTo(0,h*0.86); ctx.lineTo(w,h*0.79); ctx.stroke();
  ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(w*0.85,0); ctx.lineTo(w*0.9,h); ctx.stroke();
}

function drawObject(ctx,cx,cy,s,type){
  ctx.save();
  ctx.translate(cx,cy);
  if(type==='vehicle'){
    ctx.fillStyle='#7d8288';
    ctx.beginPath();
    if(ctx.roundRect) ctx.roundRect(-s*0.5,-s*0.22,s,s*0.44,s*0.1); else ctx.rect(-s*0.5,-s*0.22,s,s*0.44);
    ctx.fill();
    ctx.fillStyle='#3f444a';
    ctx.fillRect(-s*0.28,-s*0.16,s*0.2,s*0.32);
  }else{
    ctx.fillStyle='#b6bcc2';
    ctx.beginPath(); ctx.ellipse(0,0,s*0.11,s*0.52,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#a7adb4';
    ctx.beginPath();
    ctx.moveTo(-s*0.62,0); ctx.lineTo(s*0.62,0); ctx.lineTo(s*0.5,s*0.09); ctx.lineTo(-s*0.5,-s*0.09);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-s*0.1,-s*0.42); ctx.lineTo(s*0.1,-s*0.42); ctx.lineTo(s*0.07,-s*0.58); ctx.lineTo(-s*0.07,-s*0.58);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle='#565b61';
    ctx.beginPath(); ctx.ellipse(0,0,s*0.05,s*0.2,0,0,Math.PI*2); ctx.fill();
  }
  ctx.restore();
}

const REF_DEFS=[
  {id:'REF-001',name:'Chasseur F-16',cat:'Aéronef de combat',type:'plane',zone:'Apron nord',gps:'48.1200° N, 2.3400° E',
   desc:'Avion de combat monoréacteur, configuration parking apron. Envergure approx. 9,8 m.',
   meta:{Envergure:'9,8 m',Longueur:'15,0 m',Moteur:'1 × turboréacteur',Visuals:4}},
  {id:'REF-002',name:'Chasseur Rafale',cat:'Aéronef de combat',type:'plane',zone:'Lineup ouest',gps:'48.2300° N, 2.5100° E',
   desc:'Avion de combat biréacteur à aile delta, poste de stationnement lineup. Envergure approx. 10,8 m.',
   meta:{Envergure:'10,8 m',Longueur:'15,3 m',Moteur:'2 × turboréacteurs',Visuals:3}},
  {id:'REF-003',name:'Avion d\'entraînement',cat:'Aéronef d\'entraînement',type:'plane',zone:'Apron sud',gps:'48.0500° N, 2.5900° E',
   desc:'Avion d\'entraînement biplace, livrée claire, stationné en zone sud. Envergure approx. 9,1 m.',
   meta:{Envergure:'9,1 m',Longueur:'12,1 m',Moteur:'1 × turboréacteur',Visuals:3}},
  {id:'REF-004',name:'Véhicule de transport',cat:'Matériel terrestre',type:'vehicle',zone:'Voie de circulation',gps:'48.3900° N, 2.3100° E',
   desc:'Véhicule militaire de transport logistique, présent sur voie de circulation. Longueur approx. 8 m.',
   meta:{Longueur:'8,0 m',Largeur:'2,5 m',Essieux:'4',Visuals:2}}
];

const FLOW_DEFS=[
  ['SAT-014','26/11/2026 · 09:41','Apron nord','Pléiades Neo','0,50 m','48.1200° N, 2.3400° E',12,9,2,1],
  ['SAT-013','26/11/2026 · 09:35','Lineup ouest','Pléiades Neo','0,50 m','48.2300° N, 2.5100° E',34,31,3,0],
  ['SAT-012','26/11/2026 · 09:29','Zone contexte','WorldView-3','0,30 m','48.3100° N, 2.4200° E',30,27,3,0],
  ['SAT-011','26/11/2026 · 09:22','Apron est','Pléiades Neo','0,50 m','48.1800° N, 2.6800° E',24,21,2,1],
  ['SAT-010','26/11/2026 · 09:18','Lineup est','WorldView-3','0,30 m','48.0500° N, 2.5900° E',27,25,2,0],
  ['SAT-009','26/11/2026 · 09:12','Zone sud','Sentinel-2','1,50 m','48.2700° N, 2.2600° E',22,19,3,0],
  ['SAT-008','26/11/2026 · 09:08','Voie de circulation','Pléiades Neo','0,50 m','48.3900° N, 2.3100° E',18,16,2,0],
  ['SAT-007','26/11/2026 · 09:02','Apron nord','Pléiades Neo','0,50 m','48.4100° N, 2.5600° E',33,30,3,0],
  ['SAT-006','26/11/2026 · 08:57','Apron ouest','WorldView-3','0,30 m','48.0600° N, 2.1900° E',23,20,3,0],
  ['SAT-005','26/11/2026 · 08:51','Apron sud','Pléiades Neo','0,50 m','48.3400° N, 2.7100° E',21,19,2,0],
  ['SAT-004','26/11/2026 · 08:45','Lineup ouest','Pléiades Neo','0,50 m','48.1500° N, 2.1500° E',29,26,3,0],
  ['SAT-003','26/11/2026 · 08:40','Lineup est','WorldView-3','0,30 m','48.4400° N, 2.4700° E',17,15,2,0],
  ['SAT-002','26/11/2026 · 08:34','Zone contexte','Sentinel-2','1,50 m','48.0200° N, 2.4200° E',21,18,3,0],
  ['SAT-001','26/11/2026 · 08:29','Vue d\'ensemble','Pléiades Neo','0,50 m','48.2900° N, 2.1800° E',16,13,3,0]
];

const NEW_DEFS=[
  ['SAT-101','27/11/2026 · 08:12','Vue générale de la base','Pléiades Neo','0,50 m','48.2900° N, 2.1800° E',12,9,2,1],
  ['SAT-102','27/11/2026 · 08:20','Aire de stationnement (vue rapprochée)','WorldView-3','0,30 m','48.1200° N, 2.3400° E',8,6,2,0],
  ['SAT-103','27/11/2026 · 08:31','Alignement','Sentinel-2','1,50 m','48.2300° N, 2.5100° E',10,8,2,0]
];

const state={
  refs:[],
  acqs:[],
  settings:{seuilAuto:90,seuilVal:70},
  log:[],
  newQualifIds:[],
  retro:{},
  currentAcqId:'SAT-101',
  treatmentStep:1,
  analyzing:false,
  openAutoRow:0
};

function classifyDetection(det){
  if(det.status==='confirmed'||det.status==='qualified'||det.status==='rejected') return;
  if(det.score==null){ det.status='unknown'; return; }
  if(det.score>=state.settings.seuilAuto){ det.status='auto'; return; }
  if(det.score>=state.settings.seuilVal){ det.status='pending'; return; }
  det.status='unknown';
}

function buildAcquisitions(){
  return FLOW_DEFS.map((d,i)=>{
    const id=d[0], total=d[6], autoN=d[7], pendN=d[8];
    const r=mulberry32(1000+i*77);
    const dets=[];
    for(let k=0;k<total;k++){
      let score=null, refId=null;
      if(k<autoN){ refId=REF_DEFS[k%REF_DEFS.length].id; score=91+Math.floor(r()*8); }
      else if(k<autoN+pendN){ refId=REF_DEFS[(k+2)%REF_DEFS.length].id; score=70+Math.floor(r()*20); }
      dets.push({
        id:id+'-D'+String(k+1).padStart(2,'0'),
        acqId:id,
        bbox:{x:4+r()*78, y:6+r()*80, w:7+r()*7, h:5+r()*6},
        score:score, refId:refId, status:null,
        type:r()<0.72?'plane':'vehicle',
        retroScore:null
      });
    }
    const acq={id:id, date:d[1], zone:d[2], capteur:d[3], res:d[4], gps:d[5],
               seed:1000+i*77, total:total, autoN:autoN, pendN:pendN, unkN:d[9],
               detections:dets, analyzed:false};
    acq.detections.forEach(classifyDetection);
    return acq;
  });
}

function buildNewAcquisitions(){
  return NEW_DEFS.map((d,i)=>{
    const id=d[0], total=d[6], autoN=d[7], pendN=d[8];
    const r=mulberry32(5000+i*91);
    const dets=[];
    for(let k=0;k<total;k++){
      let score=null, refId=null;
      if(k<autoN){ refId=REF_DEFS[k%REF_DEFS.length].id; score=91+Math.floor(r()*8); }
      else if(k<autoN+pendN){ refId=REF_DEFS[(k+2)%REF_DEFS.length].id; score=70+Math.floor(r()*20); }
      dets.push({
        id:id+'-D'+String(k+1).padStart(2,'0'),
        acqId:id,
        bbox:{x:4+r()*78, y:6+r()*80, w:7+r()*7, h:5+r()*6},
        score:score, refId:refId, status:null,
        type:r()<0.72?'plane':'vehicle',
        retroScore:null
      });
    }
    const acq={id:id, date:d[1], zone:d[2], capteur:d[3], res:d[4], gps:d[5],
               seed:5000+i*91, total:total, autoN:autoN, pendN:pendN, unkN:d[9],
               detections:dets, analyzed:false, isNew:true};
    acq.detections.forEach(classifyDetection);
    return acq;
  });
}

function initState(){
  state.refs=REF_DEFS.map(r=>({...r, meta:{...r.meta}, new:false}));
  state.acqs=buildAcquisitions();
  state.newAcqs=buildNewAcquisitions();
  state.log=[
    {t:'Flux automatique exécuté sur 14 acquisitions', k:'green'},
    {t:'SAT-014 : 12 détections, 1 matériel non reconnu', k:'red'},
    {t:'Référentiel : 4 matériels, 12 visuels capitalisés', k:'green'}
  ];
}

function allAcqs(){ return (state.newAcqs||[]).concat(state.acqs||[]); }
function getAcq(id){ return allAcqs().find(a=>a.id===id); }
function getRef(id){ return state.refs.find(r=>r.id===id); }
function getDet(acqId,detId){ const a=getAcq(acqId); return a?a.detections.find(d=>d.id===detId):null; }

function poolUnqualified(){
  const pool=[];
  allAcqs().forEach(a=>a.detections.forEach(d=>{
    if(d.status==='unknown'||d.status==='rejected') pool.push(d);
  }));
  return pool;
}

function countByStatus(){
  const c={auto:0,pending:0,unknown:0,confirmed:0,qualified:0,rejected:0};
  allAcqs().forEach(a=>a.detections.forEach(d=>{ if(c[d.status]!=null) c[d.status]++; }));
  return c;
}

function totalVisuals(){ return state.refs.reduce((s,r)=>s+(r.meta.Visuals||0),0); }

function toExamine(){ const c=countByStatus(); return c.pending+c.unknown; }

function historyOccurrences(refId){
  const out=[];
  allAcqs().forEach(a=>a.detections.forEach(d=>{
    if(d.refId===refId && (d.status==='auto'||d.status==='confirmed'||d.status==='qualified')){
      out.push({acqId:a.id, detId:d.id, date:a.date, zone:a.zone, gps:a.gps, score:d.score, status:d.status, det:d});
    }
  }));
  return out.sort((x,y)=>String(y.acqId).localeCompare(String(x.acqId)));
}

function retroOccurrences(refId){
  return state.retro[refId]||[];
}

const sceneCache=new Map();
function sceneCanvas(acq){
  if(sceneCache.has(acq.id)) return sceneCache.get(acq.id);
  const W=800,H=500;
  const c=makeCanvas(W,H);
  const ctx=c.getContext('2d');
  const r=mulberry32(acq.seed);
  drawGround(ctx,W,H,r);
  acq.detections.forEach(d=>{
    const cx=(d.bbox.x+d.bbox.w/2)/100*W;
    const cy=(d.bbox.y+d.bbox.h/2)/100*H;
    const s=Math.max(14, d.bbox.w/100*W*0.9);
    drawObject(ctx,cx,cy,s,d.type);
  });
  sceneCache.set(acq.id,c);
  return c;
}

function cropCanvas(det,W,H){
  const acq=getAcq(det.acqId);
  const src=sceneCanvas(acq);
  const c=makeCanvas(W||160,H||120);
  const ctx=c.getContext('2d');
  const sx=det.bbox.x/100*src.width, sy=det.bbox.y/100*src.height;
  const sw=Math.max(8,det.bbox.w/100*src.width), sh=Math.max(8,det.bbox.h/100*src.height);
  ctx.imageSmoothingEnabled=true;
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  ctx.strokeStyle='rgba(255,255,255,.5)';
  ctx.lineWidth=2;
  ctx.strokeRect(1,1,c.width-2,c.height-2);
  return c;
}

function refVisualCanvas(ref,variant){
  const c=makeCanvas(200,140);
  const ctx=c.getContext('2d');
  const r=mulberry32(ref.id.charCodeAt(3)*991+(variant||0)*131);
  drawGround(ctx,200,140,r);
  const s=34+(variant||0)*6;
  drawObject(ctx, 60+r()*80, 45+r()*50, s, ref.type);
  return c;
}

function logActivity(msg,k){ state.log.unshift({t:msg,k:k||'green'}); if(state.log.length>30) state.log.pop(); }
