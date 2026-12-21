const STRINGS=[
 {num:1,name:'e',midi:64},{num:2,name:'B',midi:59},{num:3,name:'G',midi:55},
 {num:4,name:'D',midi:50},{num:5,name:'A',midi:45},{num:6,name:'E',midi:40}
];
const MIDI_MIN=38; // D2
const MIDI_MAX=84; // E6
const NOTE_NAMES=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const midiToFreq=m=>440*Math.pow(2,(m-69)/12);
const midiToName=m=>NOTE_NAMES[((m%12)+12)%12]+(Math.floor(m/12)-1);
function applyTuningToStrings(id){const T=TUNINGS[id]||TUNINGS.standard;STRINGS.forEach((st,i)=>{st.midi=T.midi[i];st.name=T.names[i]})}
const MEASURE_TAG_RE=/^\[(\d+)(?:-(\d+))?\]$/;

function parsePitchName(tok){
 const m=tok.match(/^([A-G])([#b]?)(-?\d)$/);
 if(!m)return null;
 const map={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
 const acc=m[2]==='#'?1:m[2]==='b'?-1:0;
 return (parseInt(m[3],10)+1)*12+map[m[1]]+acc;
}
function midiToTab(midi,preferredStr=null,preferredFret=null){
 const clampedMidi=Math.min(MIDI_MAX,Math.max(MIDI_MIN,midi));
 const candidates=[];
 for(let s=1;s<=6;s++){
  const fret=clampedMidi-STRINGS[s-1].midi;
  if(fret>=0&&fret<=20)candidates.push({str:s,fret});
 }
 if(!candidates.length)return {str:1,fret:20};
 candidates.sort((a,b)=>{
  const sameStrA=(preferredStr!==null&&a.str===preferredStr)?0:1;
  const sameStrB=(preferredStr!==null&&b.str===preferredStr)?0:1;
  if(sameStrA!==sameStrB)return sameStrA-sameStrB;
  const fretDistA=(preferredFret!==null&&Number.isFinite(preferredFret))?Math.abs(a.fret-preferredFret):a.fret;
  const fretDistB=(preferredFret!==null&&Number.isFinite(preferredFret))?Math.abs(b.fret-preferredFret):b.fret;
  return fretDistA-fretDistB||a.str-b.str;
 });
 return candidates[0];
}
function isDottedDuration(d){
 return [6,3,1.5,.75,.375,.1875,.09375,2.5].some(v=>Math.abs(d-v)<1e-4);
}
function notatedBase(d){
 for(const base of [4,2,1,.5,.25,.125,.0625]){
  if([1,1.5,2/3].some(f=>Math.abs(d-base*f)<1e-4))return base;
 }
 return d>=4?4:d>=2?2:d>=1?1:d>=.5?.5:d>=.25?.25:d>=.125?.125:.0625;
}
function isOpenHeadDuration(d){
 return notatedBase(d)>=2;
}

const LIB=window.GUITAR_LIBRARY || {};

const ARTIFACT_LABELS={
 p:'p',i:'i',m:'m',a:'a',
 L0:'0',L1:'1',L2:'2',L3:'3',L4:'4',
 s1:'①',s2:'②',s3:'③',s4:'④',s5:'⑤',s6:'⑥',
 h:'h',p_slur:'p',vib:'vib',nh:'nh',ah:'A.H.',
 acc:'>',stacc:'.',tr:'tr',
 CII:'CII',CIV:'CIV',CVII:'CVII',
 ppp:'ppp',pp:'pp',p_dyn:'p',mp:'mp',mf:'mf',f:'f',ff:'ff',fff:'fff',sfz:'sfz',fp:'fp',
 rasg:'rasg.',trem:'trem.',golpe:'golpe',tamb:'tamb.',pizz:'pizz.',
 rit:'rit.',accel:'accel.',atempo:'a tempo',dolce:'dolce',espr:'espress.',cant:'cantabile',legato:'legato',
 sulpont:'sul pont.',sultasto:'sul tasto',ord:'ord.',simile:'simile',
 segno:'§',coda:'⊕ Coda',tocoda:'To ⊕',DC:'D.C.',DS:'D.S.',fine:'Fine',dcfine:'D.C. al Fine',dscoda:'D.S. al Coda'
};
/* tags drawn as real engraved symbols (not as text) */
const BARLINE_ARTS={barfinal:'final',bardouble:'double',bardashed:'dashed',barthin:'thin'};
const SPECIAL_ARTS=new Set(['tie','slur','ferm','arp','gliss','cresc','dim','hend','ten','marc','mord','rs','re','v1','v2','up','down','bb','bc','be','s1','s2','s3','s4','s5','s6',...Object.keys(BARLINE_ARTS)]);
const GLYPH_ARTS=['ferm','marc','ten','mord','s1','s2','s3','s4','s5','s6'];
const HP_STOP=new Set(['cresc','dim','ppp','pp','p_dyn','mp','mf','f','ff','fff','sfz','fp']);
const DYN_MULT={ppp:.35,pp:.5,p_dyn:.65,mp:.8,mf:1,f:1.25,ff:1.5,fff:1.75,fp:.7};
function artLabel(a){
 if(ARTIFACT_LABELS[a]!==undefined)return ARTIFACT_LABELS[a];
 if(a.startsWith('tempo_')&&TEMPO_WORDS.some(w=>w[0]===a.slice(6)))return a.slice(6);
 let m=a.match(/^C([IVX]+)$/);if(m)return 'C'+m[1];
 m=a.match(/^hC([IVX]+)$/);if(m)return '½C'+m[1];
 return a;
}
function hairpinEndX(list,i,xOf,inRange){
 const e=list[i];
 if(!e||!e.arts||!(e.arts.includes('cresc')||e.arts.includes('dim')))return undefined;
 let last=e;
 for(let j=i+1;j<list.length;j++){
  const q=list[j];
  if(!inRange(q))break;
  const a=q.arts||[];
  if(a.includes('hend'))return xOf(q)+4;
  if(a.some(t=>HP_STOP.has(t)))return xOf(q)-12;
  last=q;
 }
 return xOf(last)+(last===e?44:16);
}
/* playback helpers: dynamics level, ties, rolled chords */
function dynMultAt(idx){
 for(let j=idx;j>=0;j--){const a=(PLAY_EV[j]&&PLAY_EV[j].arts)||[];for(let k=a.length-1;k>=0;k--)if(DYN_MULT[a[k]])return DYN_MULT[a[k]]}
 return 1;
}
const HARM_SHIFT={12:12,7:19,19:19,5:24,24:24,4:28,9:28,16:28};
function playEventHeads(w){
 const arts=w.arts||[],sec=60/bpm,dur=Math.max(.06,(w.pd||w.d)*sec);
 const all=(w.chord||[w]);let heads=all.slice();
 const prev=w.prev,contiguous=!!(prev&&Math.abs(prev.s+prev.pd-w.s)<1e-3);
 if(contiguous&&prev.arts&&prev.arts.includes('tie')){const pm=(prev.chord||[prev]).map(h=>h.midi);heads=heads.filter(h=>!pm.includes(h.midi))}
 const soft=contiguous&&prev.arts&&(prev.arts.includes('h')||prev.arts.includes('p_slur'));
 const arp=arts.includes('arp'),rasg=arts.includes('rasg');
 if(arp||rasg)heads.sort((x,y)=>x.midi-y.midi);
 let mult=w.vm||1;
 if(arts.includes('acc')||arts.includes('marc'))mult*=1.35;
 if(arts.includes('sfz'))mult*=1.7;
 if(soft)mult*=.55;
 if(arts.includes('nh')||arts.includes('ah'))mult*=.75;
 const base=(all.length>1?.2:.3)*mult;
 const o={};
 if(arts.includes('stacc'))o.T=Math.min(.3,dur*.55);
 else if(arts.includes('marc'))o.T=Math.min(.9,dur*.9);
 if(arts.includes('pizz'))o.T=Math.min(.45,o.T||9);
 if(arts.includes('vib'))o.vib=true;
 if(arts.includes('gliss')&&w.nextEv&&!w.nextEv.isRest){o.glissTo=w.nextEv.midi;o.glissDur=dur*.9}
 // grace notes: played on the beat, the main note follows
 const gr=w.grace||[];
 gr.forEach((g,i)=>pluckMidi(g.midi,.24*mult,i*.075,{T:.5}));
 const off=gr.length*.075;
 const shiftOf=h=>{
  if(arts.includes('ah'))return 12;
  if(arts.includes('nh')&&(w.sourceKind==='tab'||w.sourceKind==='both'))return HARM_SHIFT[h.fret]||12;
  return 0;
 };
 if(arts.includes('golpe'))knock('golpe',base,off);
 if(arts.includes('tamb'))knock('tamb',base,off);
 const step=arp?.055:.011;
 if(rasg){
  const sweeps=4;
  for(let k=0;k<sweeps;k++)heads.forEach((h,i)=>pluckMidi(h.midi,base*(k?.7-k*.08:1),off+k*.1+i*.012,{T:.7}));
  return;
 }
 if(arts.includes('trem')){
  const n=Math.max(3,Math.round(5*(w.pd||w.d)));
  heads.forEach((h,i)=>{for(let k=0;k<n;k++)pluckMidi(h.midi+shiftOf(h),base*(k?.55:1),off+i*step+k*sec/5,{T:.9})});
  return;
 }
 if(arts.includes('tr')){
  heads.forEach((h,i)=>{
   const up=((h.midi%12)===4||(h.midi%12)===11)?1:2,n=Math.max(2,Math.floor(dur/.085));
   for(let k=0;k<n;k++){const m=(k%2===0||k===n-1)?h.midi:h.midi+up;pluckMidi(m,base*(k?.6:1),off+i*step+k*.085,{T:.4})}
  });
  return;
 }
 if(arts.includes('mord')){
  heads.forEach((h,i)=>{
   const up=((h.midi%12)===4||(h.midi%12)===11)?1:2;
   pluckMidi(h.midi,base,off+i*step,{T:.2});pluckMidi(h.midi+up,base*.8,off+i*step+.06,{T:.2});pluckMidi(h.midi,base*.9,off+i*step+.12,o);
  });
  return;
 }
 heads.forEach((h,i)=>pluckMidi(h.midi+shiftOf(h),base,off+(heads.length>1?i*step:0),o));
}


let USER={},DRAFT=null;


const $=id=>document.getElementById(id);
const score=$('score'),editorStaff=$('editorStaff'),edStaffWrap=$('edStaffWrap');
const edFullStaff=$('edFullStaff');
const staff8vbToggle=$('staff8vbToggle'),tabStaff=$('tabStaff'),showNoteNames=$('showNoteNames'),pageStaffMode=$('pageStaffMode');
const clickEditToggle=$('clickEditToggle'),capoPick=$('capoPick'),restIcon=$('restIcon');
const tuningSel=$('tuning'),metronome=$('metronome'),metroDot=$('metroDot');
const ed=$('ed'),err=$('err'),edTempo=$('edTempo'),edTempoValue=$('edTempoValue');
const NS='http://www.w3.org/2000/svg';

for(let c=0;c<=12;c++){const o=document.createElement('option');o.value=String(c);o.textContent=c===0?'Off (0)':`Fret ${c}`;capoPick.appendChild(o)}

let capoSemi=0;
let currentDur=1;
let previewMode='both'; // 'staff' | 'tab' | 'both'
let paperPage=0,paperPageCount=1,playbackRow=0;
const ROW_BARS=4;
const ROW_WIDTH=848;
const DEFAULT_LAYOUT={margin:8,outer:8,top:18,bottom:8,gap:0,justify:false,breaks:'',pages:'',composer:'',
 titlePage:false,running:false,facing:false,copyright:''};
let engravingStyle={...DEFAULT_LAYOUT};
let editHistory=[],historyIndex=-1,restoringHistory=false,recoveryTimer=0;
function projectSnapshot(){return {version:1,score:ed.value,layout:{...engravingStyle}}}
function resetEditHistory(){editHistory=[ed.value];historyIndex=0;updateHistoryButtons()}
function updateHistoryButtons(){
 $('undoEdit').disabled=ed.readOnly||historyIndex<=0;
 $('redoEdit').disabled=ed.readOnly||historyIndex>=editHistory.length-1;
}
function captureEditHistory(){
 if(ed.readOnly||restoringHistory)return;
 if(historyIndex<0)resetEditHistory();
 if(editHistory[historyIndex]!==ed.value){
  editHistory.splice(historyIndex+1);editHistory.push(ed.value);
  if(editHistory.length>150)editHistory.shift();
  historyIndex=editHistory.length-1;queueDraftRecovery();
 }
 updateHistoryButtons();
}
function restoreEditHistory(delta){
 const next=historyIndex+delta;
 if(ed.readOnly||next<0||next>=editHistory.length)return;
 historyIndex=next;restoringHistory=true;
 ed.value=editHistory[next];selectedEditorNoteIdx=null;selectedSource=null;
 selectedPreviewMeterIdx=null;selectedPreviewBoundary=null;setPendingPreviewPlacement(null);
 validateEditorLive({syncDraftScore:false});restoringHistory=false;
 queueDraftRecovery();updateHistoryButtons();
}
function recoveryStore(mode,value){
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(Error('Draft recovery is unavailable in this browser.'));return}
  const req=indexedDB.open('guitar-engraving-recovery',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('drafts');
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('drafts',mode==='read'?'readonly':'readwrite'),store=tx.objectStore('drafts');
   const op=mode==='read'?store.get('current'):store.put(value,'current');
   tx.oncomplete=()=>{db.close();resolve(op.result)};
   tx.onerror=()=>{db.close();reject(tx.error)};
  };
 });
}
function queueDraftRecovery(){
 if(ed.readOnly)return;
 clearTimeout(recoveryTimer);
 recoveryTimer=setTimeout(()=>{recoveryStore('write',projectSnapshot()).catch(()=>{})},700);
}
function layoutMeasures(s){return String(s||'').split(/[\s,]+/).map(Number).filter(n=>Number.isInteger(n)&&n>1)}
function layoutNumberSet(){return new Set([...layoutMeasures(engravingStyle.breaks),...layoutMeasures(engravingStyle.pages)])}
function paginateScoreRows(rows,available,height,pageBreaks){
 const breaks=new Set(layoutMeasures(pageBreaks)),pages=[];let page=[];
 rows.forEach((row,i)=>{
  if(page.length&&(page.length*height+height>available||breaks.has(row.bars[0].i+1))){pages.push(page);page=[]}
  page.push(i);
 });
 if(page.length)pages.push(page);
 return pages.length?pages:[[]];
}
let scoreLayout={rows:[{start:0,end:4,x:-16,bars:[]}]};
let EV=[],PLAY_EV=[],END=0,COUNT=4,BAR=4,TS=[4,4],cur=Object.keys(LIB)[0];
let SCORE_METERS=[];
let edKey=cur,edBase='',edMode=null,edReturnKey=cur;
let selectedEditorNoteIdx=null,selectedSource=null,lastMovedNoteIdx=null;
let selectedPreviewMeterIdx=null,selectedPreviewBoundary=null,pendingPreviewPlacement=null;
let editorPreviewHitAreas=[],previewGhostLayer=null,previewPointerClient=null;
let t=-4,playing=false,last=0,bpm=76,fired=-1,nextI=0,lastTick=-99,lastMetroBeat=-999,lastStatus='';
let lastRenderFired=-2,lastRenderNextI=-2,lastRenderPlaying=false;
let scoreBeatToX=beat=>beat;
const SW=1120,PX=250;

const STAFF_TOP=36;
const STAFF_STEP=5;
const STAFF_BOT=76;
const TAB_GAP=56;
const TAB_TOP=STAFF_BOT+TAB_GAP;
const TAB_STEP=14;
const TAB_Ys=STRINGS.map((_,i)=>TAB_TOP+i*TAB_STEP);
const TAB_BOT=TAB_Ys[5];
let maxStaffBottomExtent=STAFF_BOT+24;
let minStaffTopExtent=STAFF_TOP-12;
let noteNameLanes=1;

function mkEl(tag,a,p){const e=document.createElementNS(NS,tag);for(const k in a)e.setAttribute(k,a[k]);if(p)p.appendChild(e);return e}
function tempoTerm(v){return v<30?'Larghissimo':v<45?'Grave':v<52?'Lento':v<60?'Largo':v<66?'Larghetto':v<76?'Adagio':v<96?'Andante':v<110?'Moderato':v<120?'Allegretto':v<144?'Allegro':v<168?'Vivace':v<200?'Presto':'Prestissimo'}
const tempoMarkingText=v=>`♩ = ${v}  ${tempoTerm(v)}`;
function updateTempoUI(){
 $('bpm').value=bpm;$('bpmv').textContent=bpm+' · '+tempoTerm(bpm);edTempo.value=bpm;edTempoValue.textContent=bpm+' BPM · '+tempoTerm(bpm);
}
function setStatus(msg){if(msg!==lastStatus){lastStatus=msg;$('status').textContent=msg}}

function syncRestButtonIcon(){
 while(restIcon.firstChild)restIcon.removeChild(restIcon.firstChild);
 const d=currentDur;
 if(d>=4)mkEl('rect',{x:5,y:8,width:12,height:4.5,fill:'currentColor'},restIcon);
 else if(d>=2&&Math.abs(d-3)>1e-4)mkEl('rect',{x:5,y:11.5,width:12,height:4.5,fill:'currentColor'},restIcon);
 else if(d>=1&&Math.abs(d-3)>1e-4)mkEl('path',{d:'M9 5 L14.5 10 L9.5 15 L14.5 19.5 C11.5 18.8 9 20 9.5 22 C7.5 20 8.5 17.5 11 17.5 L8 13.5 L12.5 9 Z',fill:'currentColor'},restIcon);
 else{mkEl('circle',{cx:8.5,cy:8.5,r:2.4,fill:'currentColor'},restIcon);mkEl('path',{d:'M10.5 8.5 L14.5 19',stroke:'currentColor','stroke-width':1.8,fill:'none'},restIcon)}
 if(isDottedDuration(d))mkEl('circle',{cx:19,cy:12,r:1.7,fill:'currentColor'},restIcon);
}

function setDuration(d){
 currentDur=parseDur(d)||1;
 document.querySelectorAll('[data-dur]').forEach(btn=>{
  btn.classList.toggle('active',Math.abs(parseDur(btn.getAttribute('data-dur'))-currentDur)<1e-4);
 });
 syncRestButtonIcon();
}

let ac=null,guitarOut=null,sampleOut=null;
function audio(){
 if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)();buildGuitarBus(ac)}catch(e){}}
 if(ac&&ac.state==='suspended')ac.resume();
 return ac;
}

/* ---------- Nylon-string classical guitar voice ----------
   Karplus-Strong plucked-string model (rendered once per pitch into a cached buffer),
   with a soft finger/nail attack and a body-resonance + warm-room output chain. */
function buildGuitarBus(a){
 const body=[
  ['peaking',100,3.0,6],   // Helmholtz air resonance of the body
  ['peaking',205,2.2,4],   // top-plate resonance
  ['peaking',420,1.4,-2],  // slight scoop for woodiness
  ['peaking',1800,1.2,1.5],// nylon "presence"
  ['lowpass',5200,.6,0]    // nylon is mellow: roll off the highs
 ];
 let node=a.createGain();const input=node;
 body.forEach(([type,f,q,g])=>{
  const b=a.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;
  if(type==='peaking')b.gain.value=g;
  node.connect(b);node=b;
 });
 const comp=a.createDynamicsCompressor();
 comp.threshold.value=-14;comp.knee.value=18;comp.ratio.value=3;comp.attack.value=.004;comp.release.value=.25;
 const out=a.createGain();out.gain.value=.95;
 node.connect(comp);comp.connect(out);out.connect(a.destination);
 // subtle, short room reverb (synthesised impulse) for natural warmth
 const len=Math.floor(a.sampleRate*.9),ir=a.createBuffer(2,len,a.sampleRate);
 for(let c=0;c<2;c++){const d=ir.getChannelData(c);let lp=0;
  for(let i=0;i<len;i++){const w=Math.random()*2-1;lp+=(w-lp)*.35;d[i]=lp*Math.pow(1-i/len,3.2)}}
 const conv=a.createConvolver();conv.buffer=ir;
 const wet=a.createGain();wet.gain.value=.12;
 node.connect(conv);conv.connect(wet);wet.connect(out);
 guitarOut=input;
 // recorded samples already contain the guitar body: only tame the top end slightly
 const sIn=a.createBiquadFilter();sIn.type='lowpass';sIn.frequency.value=7500;sIn.Q.value=.5;
 sIn.connect(comp);sIn.connect(conv);
 sampleOut=sIn;
}

const pluckCache=new Map();
function renderPluck(a,hz){
 const key=Math.round(hz*100),hit=pluckCache.get(key);
 if(hit)return hit;
 const sr=a.sampleRate;
 // string loop: delay line + one-pole lowpass damping + allpass for exact tuning
 const b=.5;                                   // damping blend (0.5 ≈ classic KS lowpass)
 const D=sr/hz;
 const Lint=Math.max(2,Math.floor(D-b-.5));
 const frac=D-b-Lint;                          // in [0.5,1.5)
 const C=(1-frac)/(1+frac);
 // lower strings ring longer, higher strings fade sooner (like real nylon)
 const T60=Math.min(3.4,Math.max(1.3,3.2*Math.pow(220/hz,.3)));
 const rho=Math.pow(10,-3/(T60*hz));           // per-loop loss for the chosen T60
 const total=Math.floor(sr*T60*.85);
 // excitation: soft noise burst (fingertip+nail), low-passed, with pluck-position comb
 const dl=new Float32Array(Lint);
 let lpn=0;
 for(let i=0;i<Lint;i++){const w=Math.random()*2-1;lpn+=(w-lpn)*.55;dl[i]=lpn}
 const k=Math.max(1,Math.round(Lint*.17));     // plucked ~1/6 along the string
 const ex=new Float32Array(Lint);
 for(let i=0;i<Lint;i++)ex[i]=dl[i]-dl[(i-k+Lint)%Lint];
 let mean=0,pk=0;for(let i=0;i<Lint;i++)mean+=ex[i];mean/=Lint;
 for(let i=0;i<Lint;i++){ex[i]-=mean;pk=Math.max(pk,Math.abs(ex[i]))}
 for(let i=0;i<Lint;i++)dl[i]=ex[i]/(pk||1);
 const buf=a.createBuffer(1,total,sr),out=buf.getChannelData(0);
 let p=0,prevD=0,apx=0,apy=0,peak=0;
 for(let n=0;n<total;n++){
  const d=dl[p];
  const lp=(1-b)*d+b*prevD;prevD=d;
  const y=C*lp+apx-C*apy;apx=lp;apy=y;
  dl[p]=rho*y;p=(p+1)%Lint;
  out[n]=d;
 }
 // soft nail/finger attack transient (tiny, band-limited tick)
 const tn=Math.floor(sr*.012);let tl=0;
 for(let n=0;n<tn&&n<total;n++){
  const w=Math.random()*2-1;tl+=(w-tl)*.3;
  out[n]+=tl*.22*Math.pow(1-n/tn,2);
 }
 // gentle fade-in (avoid clicks) and fade-out tail
 const fi=Math.floor(sr*.002),fo=Math.floor(sr*.25);
 for(let n=0;n<fi;n++)out[n]*=n/fi;
 for(let n=0;n<fo&&n<total;n++)out[total-1-n]*=n/fo;
 for(let n=0;n<total;n++)peak=Math.max(peak,Math.abs(out[n]));
 const g=peak?1/peak:1;for(let n=0;n<total;n++)out[n]*=g;
 pluckCache.set(key,buf);
 return buf;
}
function pluckSynth(midi,vol=.3,delay=0){
 const a=audio();if(!a)return;
 const ratio=(+tuningSel.value||440)/440,hz=midiToFreq(midi+capoSemi)*ratio;
 const t0=a.currentTime+delay;
 const src=a.createBufferSource(),G=a.createGain();
 src.buffer=renderPluck(a,hz);
 // softer gain for high notes, tiny random variation so repeats feel human
 const hum=1+(Math.random()-.5)*.08;
 G.gain.value=vol*2.2*hum*Math.min(1,Math.pow(330/hz,.15));
 src.connect(G).connect(guitarOut||a.destination);
 src.start(t0);
}
/* ---------- Sampled nylon guitar (used as soon as the samples are decoded; synth above is the fallback) ---------- */
let nylonZones=null;
function b64ToBuf(b64){const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u.buffer}
function decodeAudio(ctx,ab){return new Promise((res,rej)=>{const r=ctx.decodeAudioData(ab,res,rej);if(r&&r.catch)r.catch(rej)})}
async function loadNylonSamples(){
 try{
  const OAC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  const dctx=new OAC(1,1,44100);
  const zones=[];
  for(const z of NYLON_SF){
   const buf=await decodeAudio(dctx,b64ToBuf(z.b64));
   const sr=buf.sampleRate,ch=buf.getChannelData(0),n=ch.length;
   // loudness of the first 0.25 s (for level matching) and leading silence (MP3 decoder delay)
   const w=Math.min(n,Math.floor(sr*.25));let e=0,pk=0;
   for(let i=0;i<w;i++){e+=ch[i]*ch[i];pk=Math.max(pk,Math.abs(ch[i]))}
   const rms=Math.sqrt(e/w)||.1;
   let lead=0;const th=pk*.02;while(lead<n&&Math.abs(ch[lead])<th)lead++;
   const leadSec=lead/sr>.02?lead/sr:0;    // only treat clear silence (>20 ms) as MP3 decoder padding
   const dur=buf.duration;
   // keep the sustain loop (a few ms at the tail of the sample) strictly inside the decoded audio
   const le=Math.min(z.le+leadSec,dur-.001);
   const ls=Math.max(0,Math.min(z.ls+leadSec,le-.008));
   zones.push({lo:z.lo,hi:z.hi,orig:z.orig,coarse:z.coarse,fine:z.fine,buf,
    ls,le,off:Math.max(0,leadSec-.001),norm:Math.min(3,.11/rms)});
  }
  nylonZones=zones;
 }catch(e){console.warn('Nylon samples unavailable, using synth fallback',e);nylonZones=null}
}
loadNylonSamples();

function pluckSample(midi,vol,delay,o={}){
 const a=audio();if(!a||!nylonZones)return false;
 const m=Math.max(0,Math.min(127,Math.round(midi+capoSemi)));
 const z=nylonZones.find(q=>m>=q.lo&&m<=q.hi)||nylonZones[nylonZones.length-1];
 const ratio=(+tuningSel.value||440)/440;
 const baseDetune=z.orig-100*z.coarse-z.fine;
 const rate=Math.pow(2,(100*m-baseDetune)/1200)*ratio;
 const hz=midiToFreq(m)*ratio;
 const t0=a.currentTime+delay;
 const src=a.createBufferSource(),G=a.createGain();
 src.buffer=z.buf;src.playbackRate.value=rate;
 if(z.le>z.ls&&z.ls>0){src.loop=true;src.loopStart=z.ls;src.loopEnd=Math.min(z.le,z.buf.duration-.001)}
 // natural nylon decay: basses ring long, trebles die sooner
 let T=Math.min(6,Math.max(2.2,5.5*Math.pow(220/hz,.25)));
 if(o.T)T=Math.min(T,o.T);
 const peak=(vol/.3)*z.norm*(1+(Math.random()-.5)*.08);
 G.gain.setValueAtTime(0,t0);
 G.gain.linearRampToValueAtTime(peak,t0+.003);
 G.gain.exponentialRampToValueAtTime(peak*.001,t0+T);
 if(o.vib){const lfo=a.createOscillator(),lg=a.createGain();lfo.frequency.value=5.4;lg.gain.setValueAtTime(0,t0);lg.gain.linearRampToValueAtTime(24,t0+.5);lfo.connect(lg);lg.connect(src.detune);lfo.start(t0);lfo.stop(t0+T+.05)}
 if(o.glissTo!=null){const r2=Math.pow(2,(100*(m+(o.glissTo-midi))-baseDetune)/1200)*ratio;src.playbackRate.setValueAtTime(rate,t0+.05);src.playbackRate.linearRampToValueAtTime(r2,t0+.05+Math.max(.08,o.glissDur||.3))}
 src.connect(G).connect(sampleOut||a.destination);
 src.start(t0,z.off);src.stop(t0+T+.05);
 return true;
}
function pluckMidi(midi,vol=.3,delay=0,o={}){
 if(!pluckSample(midi,vol,delay,o))pluckSynth(midi,vol,delay);
}
/* percussive guitar effects: golpe (tap on the top), tambora (hit near the bridge) */
function knock(kind,vol,delay){
 const a=audio();if(!a)return;
 const t0=a.currentTime+delay,sr=a.sampleRate,len=Math.floor(sr*.3),buf=a.createBuffer(1,len,sr),d=buf.getChannelData(0);
 const dec=kind==='golpe'?26:16;
 for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/sr*dec);
 const src=a.createBufferSource();src.buffer=buf;
 const f=a.createBiquadFilter();f.type=kind==='golpe'?'lowpass':'bandpass';f.frequency.value=kind==='golpe'?300:900;f.Q.value=kind==='golpe'?.7:1.2;
 const g=a.createGain();g.gain.value=vol*(kind==='golpe'?3.2:2.4);
 src.connect(f).connect(g).connect(sampleOut||a.destination);src.start(t0);
 if(kind==='golpe'){const o=a.createOscillator(),og=a.createGain();o.frequency.setValueAtTime(130,t0);o.frequency.exponentialRampToValueAtTime(55,t0+.12);og.gain.setValueAtTime(vol*1.4,t0);og.gain.exponentialRampToValueAtTime(.001,t0+.14);o.connect(og).connect(sampleOut||a.destination);o.start(t0);o.stop(t0+.16)}
}
let metroFlashTimer=0;
function pulseMetroDot(accent){
 clearTimeout(metroFlashTimer);
 metroDot.classList.remove('beat','accent');
 void metroDot.offsetWidth;
 metroDot.classList.add('beat');
 if(accent)metroDot.classList.add('accent');
 metroFlashTimer=setTimeout(()=>metroDot.classList.remove('beat','accent'),110);
}
function metroClick(accent){
 const a=audio();if(!a)return;
 const t0=a.currentTime,o=a.createOscillator(),g=a.createGain();
 o.type='sine';o.frequency.value=accent?1480:980;
 g.gain.setValueAtTime(.0001,t0);
 g.gain.linearRampToValueAtTime(accent?.13:.07,t0+.003);
 g.gain.exponentialRampToValueAtTime(.0008,t0+.045);
 o.connect(g).connect(a.destination);o.start(t0);o.stop(t0+.05);
}

/* ---- tempo: numbers or Italian words mean the same thing ---- */
const TEMPO_WORDS=[['Larghissimo',24,'extremely slow'],['Grave',36,'very slow, solemn'],['Lento',48,'slow'],['Largo',54,'broad and slow'],['Larghetto',62,'rather broad'],['Adagio',70,'slow and stately'],['Andante',84,'at a walking pace'],['Moderato',104,'at a moderate speed'],['Allegretto',116,'moderately fast'],['Allegro',132,'fast and cheerful'],['Vivace',156,'lively and quick'],['Presto',180,'very fast'],['Prestissimo',208,'as fast as possible']];
function parseTempo(v){
 const str=String(v).trim();
 if(/^\d+(\.\d+)?$/.test(str))return Math.min(360,Math.max(12,+str));
 const w=TEMPO_WORDS.find(x=>x[0].toLowerCase()===str.split(/[\s(=]/)[0].toLowerCase());
 if(w)return w[1];
 const n=str.match(/(\d+(?:\.\d+)?)/);
 if(n)return Math.min(360,Math.max(12,+n[1]));
 throw Error('Bad tempo: '+v+' (use a number 12–360 or a word like Andante, Allegro)');
}
/* ---- string tunings (string 1 = highest) ---- */
const TUNINGS={
 standard:{label:'Standard (E A D G B E)',midi:[64,59,55,50,45,40],names:['e','B','G','D','A','E']},
 dropD:{label:'Drop D (D A D G B E)',midi:[64,59,55,50,45,38],names:['e','B','G','D','A','D']},
 doubleDropD:{label:'Double drop D (D A D G B D)',midi:[62,59,55,50,45,38],names:['d','B','G','D','A','D']},
 dadgad:{label:'DADGAD (D A D G A D)',midi:[62,57,55,50,45,38],names:['d','A','G','D','A','D']},
 lute:{label:'Renaissance lute / vihuela (E A D F♯ B E)',midi:[64,59,54,50,45,40],names:['e','B','F#','D','A','E']},
 halfDown:{label:'Half step down (E♭ A♭ D♭ G♭ B♭ E♭)',midi:[63,58,54,49,44,39],names:['eb','Bb','Gb','Db','Ab','Eb']},
 wholeDown:{label:'Whole step down (D G C F A D)',midi:[62,57,53,48,43,38],names:['d','A','F','C','G','D']},
 openD:{label:'Open D (D A D F♯ A D)',midi:[62,57,54,50,45,38],names:['d','A','F#','D','A','D']},
 openG:{label:'Open G (D G D G B D)',midi:[62,59,55,50,43,38],names:['d','B','G','D','G','D']},
 openE:{label:'Open E (E B E G♯ B E)',midi:[64,59,56,52,47,40],names:['e','B','G#','E','B','E']}
};
let TUNING_ID='standard';
function tuningIdFrom(v){
 const k=String(v).trim().toLowerCase().replace(/[^a-z0-9]/g,'');
 return Object.keys(TUNINGS).find(id=>id.toLowerCase()===k)||null;
}

/* ---- durations: decimals or fractions (1/3, 2/3, 1/6 …) ---- */
function parseDur(str){
 const m=String(str).trim().match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
 return m?(+m[1])/(+m[2]):+str;
}
function fmtDur(d){
 for(const q of [3,6,12]){const x=d*q;if(Math.abs(x-Math.round(x))<1e-6&&Math.abs(d*8-Math.round(d*8))>1e-6)return Math.round(d*q)+'/'+q}
 return String(+(+d).toFixed(4));
}
/* ---- key signatures: number of sharps (+) or flats (-) ---- */
const KEY_MAJOR={C:0,G:1,D:2,A:3,E:4,B:5,'F#':6,'C#':7,F:-1,Bb:-2,Eb:-3,Ab:-4,Db:-5,Gb:-6,Cb:-7};
const KEY_MINOR={A:0,E:1,B:2,'F#':3,'C#':4,'G#':5,'D#':6,'A#':7,D:-1,G:-2,C:-3,F:-4,Bb:-5,Eb:-6,Ab:-7};
function parseKeySig(str){
 const m=String(str||'').trim().match(/^([A-Ga-g])([#b]?)\s*(m|min|minor|maj|major)?$/);
 if(!m)return null;
 const name=m[1].toUpperCase()+m[2],minor=/^m(in|inor)?$/.test(m[3]||'');
 const tbl=minor?KEY_MINOR:KEY_MAJOR;
 return (name in tbl)?tbl[name]:null;
}

function parseCore(txt,opts={}){
 const strictMeasures=opts.strictMeasures!==false;
 const o={title:'My piece',time:[4,4],bpm:0,key:0,keyName:'',tuning:'standard',polyphonic:false,notes:[],notes2:[],barMarks:[]};
 applyTuningToStrings('standard');
 const mkV=notes=>({notes,pos:0,start:0,firstNote:0,index:0,meter:null,blocks:[],cur:{label:null,beats:0,hasItems:false}});
 const V1=mkV(o.notes),V2=mkV(o.notes2);let V=V1;
 const activeMeter=()=>V===V2?(V1.blocks[V.index]?.meter||V.meter||o.time):(V.meter||o.time);
 const flushBlock=()=>{
  if(V.cur.hasItems){
   const meter=activeMeter(),expected=meter[0]*4/meter[1];
   if(strictMeasures&&Math.abs(V.cur.beats-expected)>1e-4)
    throw Error('Measure '+(V.cur.label||V.index+1)+' has '+fmtDur(V.cur.beats)+' beats, expected '+fmtDur(expected)+'.');
   let at=V.start;
   for(let i=V.firstNote;i<V.notes.length;i++){V.notes[i].at=at;at+=V.notes[i].d}
   V.firstNote=V.notes.length;V.start+=expected;
   V.blocks.push({...V.cur,meter});V.index++;
  }
  V.cur={label:null,beats:0,hasItems:false};
 };
 for(const raw of txt.split('\n')){
  let line=raw.replace(/^\s*#.*/,'').trim();if(!line)continue;
  const vm=line.match(/^v([12])\s*:\s*(.*)$/i);
  if(vm){flushBlock();V=(vm[1]==='2')?V2:V1;line=vm[2].trim();if(!line)continue}
  const h=line.match(/^(title|time|tempo|key|tuning|voices)\s*:\s*(.+)$/i);
  if(h){
   const k=h[1].toLowerCase(),v=h[2].trim();
   if(k==='title')o.title=v;
   else if(k==='voices'){if(v.toLowerCase()!=='polyphonic')throw Error('Use voices: polyphonic');o.polyphonic=true}
   else if(k==='tempo')o.bpm=parseTempo(v);
   else if(k==='tuning'){const tid=tuningIdFrom(v);if(!tid)throw Error('Unknown tuning: '+v+' (try '+Object.keys(TUNINGS).join(', ')+')');o.tuning=tid;applyTuningToStrings(tid)}
   else if(k==='key'){const kk=parseKeySig(v);if(kk===null)throw Error('Bad key signature: '+v+' (try C, G, Bb, Em, F#m …)');o.key=kk;o.keyName=v}
   else{const m=v.match(/^(\d+)\s*\/\s*(\d+)$/);if(!m||+m[1]<1||![1,2,4,8,16].includes(+m[2]))throw Error('Bad time signature: '+v);o.time=[+m[1],+m[2]]}
   continue;
  }
  for(const tok of line.split(/\s+/).filter(Boolean)){
   const meterMark=tok.match(/^\{(\d+)\/(\d+)\}$/);
   if(meterMark){
    if(V.cur.hasItems)throw Error('Place a meter change at the beginning of a measure.');
    const meter=[+meterMark[1],+meterMark[2]];
    if(meter[0]<1||![1,2,4,8,16].includes(meter[1]))throw Error('Invalid meter change: '+tok);
    if(V===V2)throw Error('Put meter changes in voice 1; voice 2 follows automatically.');
    V.meter=meter;continue;
   }
   if(tok==='|'){
    flushBlock();continue;
   }
   const tm=tok.match(MEASURE_TAG_RE);
   if(tm){
    flushBlock();
    o.barMarks.push({pos:V.pos,label:tm[2]?`${tm[1]}–${tm[2]}`:tm[1]});
    V.cur.label=tm[1];continue;
   }
   const arts=[];
   let body=tok.replace(/@([A-Za-z0-9_]+)/g,(_,a)=>{arts.push(a);return ''});
   let explicitLabel='';
   const eqIdx=body.indexOf('=');
   if(eqIdx>=0){explicitLabel=body.slice(eqIdx+1);body=body.slice(0,eqIdx)}
   let durStr='';
   const colIdx=body.indexOf(':');
   if(colIdx>=0){durStr=body.slice(colIdx+1);body=body.slice(0,colIdx)}
   const d=durStr?parseDur(durStr):1;
   if(!(d>0))throw Error('Bad length in '+tok);

   if(/^r$/i.test(body)){
    V.notes.push({isRest:true,d,l:explicitLabel,arts,sourceKind:'rest'});
    V.pos+=d;V.cur.beats+=d;V.cur.hasItems=true;continue;
   }
   const chordMatch=body.match(/^\(([^)]+)\)$/);
   if(chordMatch){
    const parts=chordMatch[1].split(',').map(s=>s.trim()).filter(Boolean);
    if(!parts.length)throw Error('Empty chord in '+tok);
    const chordNotes=parts.map(p=>{
     const tm2=p.match(/^([1-6])\.(\d{1,2})$/);
     if(tm2){
      const str=+tm2[1],fret=+tm2[2];
      return {str,fret,midi:STRINGS[str-1].midi+fret,name:midiToName(STRINGS[str-1].midi+fret)};
     }
     const midi=parsePitchName(p);
     if(midi===null)throw Error('Bad chord note '+p+' in '+tok);
     const tf=midiToTab(midi);
     return {str:tf.str,fret:tf.fret,midi,name:p};
    });
    const lead=chordNotes[0];
    V.notes.push({isRest:false,str:lead.str,fret:lead.fret,midi:lead.midi,chord:chordNotes,d,l:explicitLabel||chordNotes.map(c=>c.name).join('/'),arts,sourceKind:'chord'});
    V.pos+=d;V.cur.beats+=d;V.cur.hasItems=true;continue;
   }
   const comb=body.match(/^([1-6])\.(\d{1,2})=([A-G][#b]?-?\d)$/);
   if(comb){
    const str=+comb[1],fret=+comb[2];
    const midi=parsePitchName(comb[3]);
    if(midi===null)throw Error('Bad pitch in '+tok);
    V.notes.push({isRest:false,str,fret,midi,d,l:explicitLabel||comb[3],arts,sourceKind:'both'});
    V.pos+=d;V.cur.beats+=d;V.cur.hasItems=true;continue;
   }
   const tabOnly=body.match(/^([1-6])\.(\d{1,2})$/);
   if(tabOnly){
    const str=+tabOnly[1],fret=+tabOnly[2];
    const midi=STRINGS[str-1].midi+fret;
    V.notes.push({isRest:false,str,fret,midi,d,l:explicitLabel||midiToName(midi),arts,sourceKind:'tab'});
    V.pos+=d;V.cur.beats+=d;V.cur.hasItems=true;continue;
   }
   const midi=parsePitchName(body);
   if(midi!==null){
    const tf=midiToTab(midi);
    V.notes.push({isRest:false,str:tf.str,fret:tf.fret,midi,d,l:explicitLabel||body,arts,sourceKind:'staff'});
    V.pos+=d;V.cur.beats+=d;V.cur.hasItems=true;continue;
   }
   throw Error('Cannot read token: '+tok);
  }
 }
 flushBlock();
 const gfix=list=>list.forEach(n=>{const g=[];(n.arts||[]).forEach(a=>{const m=a.match(/^gr([1-6])_(\d{1,2})$/);if(m){const str=+m[1],fret=+m[2];g.push({str,fret,midi:STRINGS[str-1].midi+fret})}});if(g.length)n.grace=g});
 gfix(o.notes);gfix(o.notes2);
 if(!o.notes.length)throw Error('No notes or rests found.');
 let meterStart=0;
 o.meters=V1.blocks.map((b,i)=>{
  const length=b.meter[0]*4/b.meter[1],m={i,start:meterStart,length,time:b.meter};
  meterStart+=length;return m;
 });
 return o;
}

function parse(txt,opts){
 const prev=TUNING_ID;
 try{return parseCore(txt,opts||{})}
 finally{applyTuningToStrings(prev)}
}
function retuneSong(S){
 if(!S||(S.tuning||'standard')===TUNING_ID)return S;
 const conv=h=>{const tf=midiToTab(h.midi,h.str,h.fret);return Object.assign({},h,{str:tf.str,fret:tf.fret})};
 const mapN=n=>{if(n.isRest)return n;const m=conv(n);if(n.chord)m.chord=n.chord.map(conv);if(n.grace)m.grace=n.grace.map(conv);return m};
 return Object.assign({},S,{notes:S.notes.map(mapN),notes2:(S.notes2||[]).map(mapN),tuning:TUNING_ID});
}
/* ---- text <-> tuning: tab numbers in the script are rewritten so the music keeps its pitches ---- */
function textTuningOf(text){
 const m=String(text||'').match(/^\s*tuning\s*:\s*(.+)$/im);
 return (m&&tuningIdFrom(m[1]))||'standard';
}
function convertTextTuning(text,from,to){
 if(from===to)return text;
 const retok=(str,fret)=>{
  const oldMidi=TUNINGS[from].midi[str-1]+fret;
  applyTuningToStrings(to);
  const tf=midiToTab(oldMidi,str,fret);
  applyTuningToStrings(TUNING_ID);
  return tf;
 };
 return String(text).split('\n').map(line=>{
  const t=line.trim();
  if(!t||/^(title|time|tempo|key|tuning)\s*:/i.test(t)||t.startsWith('#'))return line;
  return line
   .replace(/@gr([1-6])_(\d{1,2})/g,(m,a,b)=>{const tf=retok(+a,+b);return '@gr'+tf.str+'_'+tf.fret})
   .replace(/(^|[\s(,])([1-6])\.(\d{1,2})(?=$|[\s,):=@])/g,(m,pre,a,b)=>{const tf=retok(+a,+b);return pre+tf.str+'.'+tf.fret});
 }).join('\n');
}
function setHeaderIn(text,name,value){
 const lines=String(text).split('\n');
 const isHdr=l=>/^\s*(title|time|tempo|key|tuning|voices)\s*:/i.test(l);
 let firstBody=lines.findIndex(l=>/^\s*(\[|v[12]\s*:)/.test(l));if(firstBody<0)firstBody=lines.length;
 const re=new RegExp('^\\s*'+name+'\\s*:','i');
 let idx=-1;for(let i=0;i<firstBody;i++)if(re.test(lines[i])){idx=i;break}
 if(value===null||value===''){if(idx>=0)lines.splice(idx,1)}
 else if(idx>=0)lines[idx]=name+': '+value;
 else{let at=0;for(let i=0;i<firstBody;i++)if(isHdr(lines[i]))at=i+1;lines.splice(at,0,name+': '+value)}
 return lines.join('\n');
}
function normalizeTextToApp(text){
 const from=textTuningOf(text);
 let out=convertTextTuning(text,from,TUNING_ID);
 return setHeaderIn(out,'tuning',TUNING_ID==='standard'?null:TUNING_ID);
}

function getSong(k){
 if(!k)return {title:'',time:[4,4],bpm:0,key:0,keyName:'',tuning:'standard',
  notes:[{isRest:true,d:4,arts:[]}],notes2:[]};
 if(k==='draft')return retuneSong(DRAFT);
 if(LIB[k])return retuneSong(parse(LIB[k],{strictMeasures:false}));
 if(k.startsWith('u:')&&USER[k.slice(2)])return retuneSong(parse(USER[k.slice(2)].text,{strictMeasures:false}));
 return retuneSong(parse(LIB[Object.keys(LIB)[0]],{strictMeasures:false}));
}

let SPELL='default'; // 'default' (C# Eb F# Ab Bb) | 'sharp' | 'flat'
const SPELL_TABLE={
 default:[[0,0],[0,1],[1,0],[2,-1],[2,0],[3,0],[3,1],[4,0],[5,-1],[5,0],[6,-1],[6,0]],
 sharp:[[0,0],[0,1],[1,0],[1,1],[2,0],[3,0],[3,1],[4,0],[4,1],[5,0],[5,1],[6,0]],
 flat:[[0,0],[1,-1],[1,0],[2,-1],[2,0],[3,0],[4,-1],[4,0],[5,-1],[5,0],[6,-1],[6,0]]
};
function spell(midi){
 const pc=((midi%12)+12)%12,[l,a]=SPELL_TABLE[SPELL][pc],oct=Math.floor(midi/12)-1;
 return {idx:(oct*7+l-30)+7,acc:a,letter:l,oct};
}
function stepIdx(midi){return spell(midi).idx}
function stepToMidi8vb(idx){
 const baseIdx=idx-7;
 const totalDiatonic=baseIdx+30;
 const oct=Math.floor(totalDiatonic/7);
 const pc=((totalDiatonic%7)+7)%7;
 const pcToSemi=[0,2,4,5,7,9,11];
 return (oct+1)*12+pcToSemi[pc];
}
function clampMidiToBounds(midi){
 if(midi<=MIDI_MIN)return MIDI_MIN;
 if(midi>=MIDI_MAX)return MIDI_MAX;
 return midi;
}

function drawRestGlyph(g,x,d,c){
 const base=notatedBase(d);
 // The vector rest remains available if the Leland font cannot load.
 const v=mkEl('g',{class:'rest-vector'},g);
 if(base>=4)mkEl('rect',{x:x-6,y:30,width:12,height:5,style:`fill:${c}`},v);
 else if(base>=2)mkEl('rect',{x:x-6,y:35,width:12,height:5,style:`fill:${c}`},v);
 else if(base>=1)mkEl('path',{d:`M${x-2} 27 L${x+5} 34 L${x-1} 41 L${x+5} 48 C${x+1} 47 ${x-3} 49 ${x-2} 53 C${x-5} 50 ${x-4} 46 ${x} 46 L${x-4} 40 L${x+2} 33 Z`,style:`fill:${c}`},v);
 else{mkEl('circle',{cx:x-2,cy:33,r:2.6,style:`fill:${c}`},v);mkEl('path',{d:`M${x} 33 L${x+5} 48`,stroke:c,'stroke-width':1.8,fill:'none'},v)}
 const restCode=String.fromCharCode(base>=4?0xE4E3:base>=2?0xE4E4:base>=1?0xE4E5:base>=.5?0xE4E6:base>=.25?0xE4E7:base>=.125?0xE4E8:0xE4E9);
 mkEl('text',{x,y:41,class:'smufl-glyph smufl-rest'},g).textContent=restCode;
 if(isDottedDuration(d))mkEl('circle',{cx:x+10,cy:36,r:2.1,class:'dot-aug'},g);
}

function drawLedgerLines(parent,x,idx,staffBottomY,stepY){
 let lowestY=staffBottomY,highestY=staffBottomY-4*stepY;
 for(let k=-2;k>=idx;k-=2){
  const ly=staffBottomY-k*stepY;
  mkEl('line',{x1:x-11,x2:x+11,y1:ly,y2:ly,class:'stf led'},parent);
  if(ly>lowestY)lowestY=ly;
 }
 for(let k=10;k<=idx;k+=2){
  const ly=staffBottomY-k*stepY;
  mkEl('line',{x1:x-11,x2:x+11,y1:ly,y2:ly,class:'stf led'},parent);
  if(ly<highestY)highestY=ly;
 }
 return {lowestY,highestY};
}

function formatArtifacts(arts){
 if(!arts||!arts.length)return {above:'',slur:false,glyphs:[],hairpin:null};
 const labels=arts.filter(a=>!SPECIAL_ARTS.has(a)&&!/^gr\d_\d+$/.test(a)&&!/^[xy]off[pm]\d+$/.test(a)).map(artLabel);
 const slur=arts.includes('h')||arts.includes('p_slur')||arts.includes('slur');
 const glyphs=GLYPH_ARTS.filter(g=>arts.includes(g));
 const hairpin=arts.includes('cresc')?'cresc':(arts.includes('dim')?'dim':null);
 return {above:labels.join(' '),slur,glyphs,hairpin};
}
function placementOffset(arts,axis){
 const tag=(arts||[]).find(a=>new RegExp('^'+axis+'off[pm]\\d+$').test(a));
 return tag?Math.max(-30,Math.min(30,Number(tag.slice(5))*(tag[4]==='m'?-1:1))):0;
}
function drawArtGlyph(parent,kind,x,y){ // y = baseline just above the note area
 const A={class:'art-glyph'};
 if(kind==='ferm'){
  mkEl('path',{d:`M${x-9} ${y} Q${x-9} ${y-13} ${x} ${y-13} Q${x+9} ${y-13} ${x+9} ${y}`,class:'art-glyph'},parent);
  mkEl('circle',{cx:x,cy:y-4,r:1.8,class:'art-glyph-fill'},parent);
 }else if(kind==='marc'){
  mkEl('path',{d:`M${x-5} ${y-1} L${x} ${y-11} L${x+5} ${y-1}`,class:'art-glyph'},parent);
 }else if(kind==='ten'){
  mkEl('line',{x1:x-6,x2:x+6,y1:y-5,y2:y-5,class:'art-glyph thick'},parent);
 }else if(kind==='mord'){
  mkEl('path',{d:`M${x-9} ${y-2} L${x-6} ${y-9} L${x-3} ${y-2} L${x} ${y-9} L${x+3} ${y-2} L${x+6} ${y-9}`,class:'art-glyph'},parent);
 }else if(/^s[1-6]$/.test(kind)){
  const n=Number(kind.slice(1)),code=String.fromCharCode(0xE833+n);
  const fallback=mkEl('text',{x,y:y-2,class:'art-tag guitar-string-vector'},parent);fallback.textContent=['','①','②','③','④','⑤','⑥'][n];
  mkEl('text',{x,y,class:'smufl-glyph guitar-string-glyph'},parent).textContent=code;
 }
}

/* =====================  ENGRAVING HELPERS  ===================== */
function flagCount(d){
 return Math.max(0,Math.round(Math.log2(1/notatedBase(d))));
}
function beamUnitFor(time){return (time[1]===8&&time[0]%3===0)?1.5:4/time[1]}
function stemDirection(e,fallback=null){
 return (e.arts||[]).includes('up')?'up':(e.arts||[]).includes('down')?'down':fallback;
}
function planBeams(list,unit,meters=[]){
 list.forEach(e=>{e._bm=null});
 let cur=[],curKey=null;
 const build=()=>{
  if(cur.length>=2){
   const idxs=cur.map(n=>stepIdx(n.midi+capoSemi));
   const avg=idxs.reduce((a,b)=>a+b,0)/idxs.length;
   const dir=cur[0]._dir||(avg<4?'up':'down');
   const edgeY=cur.map((n,i)=>dir==='up'
     ? -idxs[i]*STAFF_STEP-30
     : -idxs[i]*STAFF_STEP+30);
   const rawDelta=edgeY[edgeY.length-1]-edgeY[0];
   const delta=Math.max(-3.5,Math.min(3.5,rawDelta));
   const span=Math.max(1e-6,cur[cur.length-1].s-cur[0].s);
   const offsets=cur.map(n=>delta*(n.s-cur[0].s)/span);
   // The beam must clear every head, including wide bass-to-treble leaps.
   const base=dir==='up'
    ?Math.min(...edgeY.map((y,i)=>y-offsets[i]))
    :Math.max(...edgeY.map((y,i)=>y-offsets[i]));
   const grp={stems:[],size:cur.length};
   cur.forEach((n,i)=>{
    const lineY=base+offsets[i];
    const tipIdx=-lineY/STAFF_STEP;
    n._bm={grp,dir,tipIdx};
   });
  }
  cur=[];
 };
 for(const e of list){
  const ok=!e.isRest&&!e.chord&&flagCount(e.d)>0;
  const marks=e.arts||[],begin=marks.includes('bb'),middle=marks.includes('bc')||marks.includes('be');
  const m=meters.length?meterAtBeat(meters,e.s):null;
  const u=m?beamUnitFor(m.time):unit;
  const key=m?m.start+':'+Math.floor((e.s-m.start+1e-6)/u):Math.floor((e.s+1e-6)/u);
  const last=cur[cur.length-1];
  const contiguous=last&&Math.abs(last.s+last.d-e.s)<1e-4&&!begin&&(middle||key===curKey);
  if(ok&&(!cur.length||contiguous)){cur.push(e);curKey=key}
  else{build();if(ok){cur=[e];curKey=key}}
  if(marks.includes('be'))build();
 }
 build();
}

// Both views use the same measure widths and system breaks. A busy measure
// receives its minimum optical width before the remaining space is justified.
function meterAtBeat(meters,beat){
 let lo=0,hi=meters.length-1;
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(meters[mid].start<=beat+1e-6)lo=mid;else hi=mid-1}
 return meters[lo];
}
function makeScoreLayout(events,bar,end,meters=[]){
 const count=meters.length||Math.max(1,Math.ceil((end-1e-6)/bar));
 const measures=Array.from({length:count},(_,i)=>({i,start:meters[i]?.start??i*bar,length:meters[i]?.length??bar,
  time:meters[i]?.time,onsets:new Map()}));
 const at=b=>meters.length?meterAtBeat(measures,b):measures[Math.max(0,Math.min(count-1,Math.floor((b+1e-6)/bar)))];
 const key=b=>Math.round(b*1e5)/1e5;
 events.forEach(e=>{
  const m=at(e.s);
  const k=key(e.s);
  if(!m.onsets.has(k))m.onsets.set(k,[]);
  m.onsets.get(k).push(e);
 });
 measures.forEach(m=>{
  // Reserve space for the larger note labels and performance markings.
  const labelHalf=events=>Math.max(0,...events.map(e=>{
   const label=e.l||'',mark=formatArtifacts(e.arts).above||'';
   return Math.min(120,Math.max(label.length,mark.length)*3.75);
  }));
  const maxLabelHalf=labelHalf([...m.onsets.values()].flat());
  m.beats=[...m.onsets.keys()].sort((a,b)=>a-b);
  m.gaps=m.beats.slice(1).map((b,i)=>{
   const here=m.onsets.get(m.beats[i]),next=m.onsets.get(b);
   const acc=Math.max(0,...next.map(e=>(e.chord||[e]).filter(h=>h.accShow).length));
   const grace=Math.max(0,...next.map(e=>(e.grace||[]).length));
   const labels=maxLabelHalf*2+4;
   return Math.max(labels,20+(here.some(e=>isDottedDuration(e.d))?4:0)+Math.min(3,acc)*8+(grace?16+(grace-1)*13:0));
  });
  const first=m.onsets.get(m.beats[0])||[];
  const acc=Math.min(3,Math.max(0,...first.map(e=>(e.chord||[e]).filter(h=>h.accShow).length)));
  const grace=Math.max(0,...first.map(e=>(e.grace||[]).length));
  m.first=Math.max(24,18+acc*9,34+(grace-1)*13+(acc?11:0)*(grace>0));
  if(!grace)m.first=Math.max(24,18+acc*9);
  m.first=Math.max(m.first,labelHalf(first)+8);
  m.change=!!(m.i&&m.time&&m.time.join('/')!==measures[m.i-1].time.join('/'));
  if(m.change)m.first+=34;
  m.tail=Math.max(18,labelHalf(m.onsets.get(m.beats.at(-1))||[])+6);
  m.min=Math.max(68,m.first+m.tail+m.gaps.reduce((a,b)=>a+b,0));
  // An exceptionally dense single measure must still fit its own system.
  if(m.min>ROW_WIDTH){
   const scale=ROW_WIDTH/m.min;
   m.first*=scale;m.tail*=scale;m.gaps=m.gaps.map(g=>g*scale);m.min=ROW_WIDTH;
  }
 });
 const rows=[],breaks=layoutNumberSet();
 for(let i=0;i<count;){
  const ms=[];let used=0;
  while(i<count&&ms.length<ROW_BARS&&(!ms.length||(!breaks.has(i+1)&&used+measures[i].min<=ROW_WIDTH))){
   const m=measures[i++];ms.push(m);used+=m.min;
  }
  // Keep a short final system near the usual measure width. Stretching two
  // measures across a full system makes evenly beamed eighths look too far apart.
  const width=i===count&&!engravingStyle.justify?Math.min(ROW_WIDTH,Math.max(used,ROW_WIDTH*ms.length/ROW_BARS)):ROW_WIDTH;
  const row={start:ms[0].start,end:ms[ms.length-1].start+ms[ms.length-1].length,x:rows.length*ROW_WIDTH-16,width,bars:ms};
  rows.push(row);
  const spare=Math.max(0,width-used),weight=ms.reduce((a,m)=>a+Math.max(1,m.beats.length),0);
  let x=row.x;
  ms.forEach(m=>{
   m.x=x;m.width=m.min+spare*Math.max(1,m.beats.length)/weight;x+=m.width;
   const n=m.beats.length;
   m.xs=[];
   if(n){
    const fixed=m.first+m.gaps.reduce((a,b)=>a+b,0)+m.tail;
    const extra=Math.max(0,m.width-fixed);
    const weights=m.beats.map((b,j)=>Math.max(1e-6,(j+1<n?m.beats[j+1]:m.start+m.length)-b));
    const sum=weights.reduce((a,b)=>a+b,0);
    let nx=m.x+m.first;
    m.beats.forEach((b,j)=>{
     const simultaneous=m.onsets.get(b);
     m.xs.push(nx);simultaneous.forEach(e=>{e._engraveX=nx;e._staffShift=0});
     const upper=simultaneous.filter(e=>e.voice!==2&&!e.isRest);
     simultaneous.filter(e=>e.voice===2&&!e.isRest).forEach(e=>{
      if(upper.some(q=>(q.chord||[q]).some(a=>(e.chord||[e]).some(h=>Math.abs(stepIdx(a.midi+capoSemi)-stepIdx(h.midi+capoSemi))<=1))))e._staffShift=-11;
     });
     nx+=(m.gaps[j]||0)+extra*weights[j]/sum;
    });
   }
  });
  // Reserve separate vertical lanes for nearby fingering and expression text.
  const tagLanes=[];
  ms.flatMap(m=>[...m.onsets.values()].flat()).sort((a,b)=>a.s-b.s).forEach(e=>{
   e._tagLane=0;
   const info=formatArtifacts(e.arts),width=Math.max(info.above.length*8,info.glyphs.length*20,info.hairpin?32:0);
   if(!width)return;
   const left=e._engraveX-width/2,right=e._engraveX+width/2;
   let lane=0;
   while(tagLanes[lane]?.some(p=>left<p.right+5&&right>p.left-5))lane++;
   if(!tagLanes[lane])tagLanes[lane]=[];
   tagLanes[lane].push({left,right});e._tagLane=lane;
  });
 }
 const boundary=beat=>{
  const last=rows[rows.length-1];
  if(beat>=measures[count-1].start+measures[count-1].length-1e-6)return last.x+last.width;
  return at(beat).x;
 };
 const xOf=beat=>{
  const endBeat=measures[count-1].start+measures[count-1].length;
  if(beat>=endBeat-1e-8)return boundary(endBeat);
  const m=at(beat);
  const bs=m.beats,xs=m.xs;
  if(!bs.length)return m.x+m.width*Math.max(0,Math.min(1,(beat-m.start)/m.length));
  if(beat<bs[0])return m.x+(xs[0]-m.x)*Math.max(0,(beat-m.start)/Math.max(1e-6,bs[0]-m.start));
  for(let i=0;i<bs.length-1;i++)if(beat<=bs[i+1])return xs[i]+(xs[i+1]-xs[i])*(beat-bs[i])/(bs[i+1]-bs[i]);
  const j=bs.length-1;
  return xs[j]+(m.x+m.width-xs[j])*Math.max(0,Math.min(1,(beat-bs[j])/Math.max(1e-6,m.start+m.length-bs[j])));
 };
 return {rows,measures,boundary,xOf,rowAt:beat=>Math.max(0,Math.min(rows.length-1,rows.findIndex(r=>beat<r.end-1e-6)<0?rows.length-1:rows.findIndex(r=>beat<r.end-1e-6)))};
}

// Place one label per onset, sharing it between simultaneous voices. Nearby
// labels use separate vertical lanes so that the text remains readable.
function planNoteNameLabels(events,xOf,left,right,capo=0){
 const onsets=new Map();
 events.filter(e=>!e.isRest&&e.l).forEach(e=>{
  const key=Math.round(e.s*1e5);
  if(!onsets.has(key))onsets.set(key,[]);
  onsets.get(key).push(e);
 });
 const lanes=[],labels=[];
 [...onsets.values()].sort((a,b)=>a[0].s-b[0].s).forEach(group=>{
  const names=[];
  group.forEach(e=>{
   const parts=capo?(e.chord||[e]).map(h=>midiToName(h.midi+capo)):String(e.l).split('/');
   parts.forEach(n=>{if(n&&!names.includes(n))names.push(n)});
  });
  const lines=[];
  names.forEach(n=>{
   const last=lines.length-1;
   if(last>=0&&(lines[last]+' / '+n).length<=20)lines[last]+=' / '+n;
   else lines.push(n);
  });
  lines.forEach(text=>{
   const half=Math.min((right-left)/2,Math.max(9,text.length*4.6+3));
   const x=Math.max(left+half,Math.min(right-half,xOf(group[0])));
   let lane=0;
   while(lanes[lane]?.some(p=>x-half<p.right+4&&x+half>p.left-4))lane++;
   if(!lanes[lane])lanes[lane]=[];
   lanes[lane].push({left:x-half,right:x+half});
   labels.push({x,text,lane,idx:group[0].idx});
  });
 });
 return {labels,lanes:Math.max(1,lanes.length)};
}
const NOTE_NAME_LANE_HEIGHT=20;
function drawNoteNameLabels(parent,plan,y,cls,editable=false){
 plan.labels.forEach(label=>{
  const attrs={x:label.x,y:y+label.lane*NOTE_NAME_LANE_HEIGHT,class:'lyr '+cls};
  if(editable&&Number.isInteger(label.idx))attrs['data-note-idx']=String(label.idx);
  mkEl('text',attrs,parent).textContent=label.text;
 });
}

function isTripletD(d){return Math.abs(d*8-Math.round(d*8))>1e-3&&Math.abs(d*24-Math.round(d*24))<1e-3}
function planTuplets(list){
 const groups=[];let cur=[],sum=0;
 const close=()=>{if(cur.length>=2)groups.push({members:cur,n:cur.length>=6?6:3});cur=[];sum=0};
 list.forEach(e=>{
  if(isTripletD(e.d)){cur.push(e);sum+=e.d;if(sum>.5&&Math.abs(sum-Math.round(sum))<1e-3)close()}
  else close();
 });
 close();
 return groups;
}
const SHARP_ORDER=[3,0,4,1,5,2,6],FLAT_ORDER=[6,2,5,1,4,0,3];
function keyAccForLetter(l,K){
 if(K>0)return SHARP_ORDER.slice(0,K).includes(l)?1:0;
 if(K<0)return FLAT_ORDER.slice(0,-K).includes(l)?-1:0;
 return 0;
}
function computeAccidentals(list,capo,K,bar){
 let meas=-1,state=new Map();
 list.forEach(e=>{
  if(e.isRest)return;
  const m=Array.isArray(bar)?meterAtBeat(bar,e.s)?.i:Math.floor(e.s/bar+1e-6);
  if(m!==meas){meas=m;state=new Map()}
  (e.chord||[e]).forEach(h=>{
   const sp=spell(h.midi+capo),key=sp.oct*7+sp.letter;
   const cur=state.has(key)?state.get(key):keyAccForLetter(sp.letter,K);
   h.accShow=(sp.acc===cur)?'':(sp.acc>0?'#':sp.acc<0?'b':'n');
   state.set(key,sp.acc);
  });
 });
}
function drawBeams(parent,grp,tipY,up){
 const st=grp.stems,off=up?2:-2,sp=up?6:-6;
 const first=st[0],last=st[st.length-1],span=Math.max(1,last.x-first.x);
 const delta=Math.max(-3.5,Math.min(3.5,last.headY-first.headY));
 const offsets=st.map(s=>delta*(s.x-first.x)/span);
 const base=up?Math.min(...st.map((s,i)=>s.headY-30-offsets[i]))
              :Math.max(...st.map((s,i)=>s.headY+30-offsets[i]));
 st.forEach((s,i)=>s.line.setAttribute('y2',base+offsets[i]));
 const beamY=x=>base+delta*(x-first.x)/span+off;
 mkEl('line',{x1:st[0].x,x2:st[st.length-1].x,y1:beamY(st[0].x),y2:beamY(st[st.length-1].x),class:'beam'},parent);
 for(let L=2;L<=4;L++){
  let i=0;
  while(i<st.length){
   if(st[i].fl<L){i++;continue}
   let j=i;while(j+1<st.length&&st[j+1].fl>=L)j++;
   if(j>i){
    const x0=st[i].x,x1=st[j].x;
    mkEl('line',{x1:x0,x2:x1,y1:beamY(x0)+sp*(L-1),y2:beamY(x1)+sp*(L-1),class:'beam'},parent);
   }else{
    const a=(i<st.length-1)?[st[i].x,st[i].x+9]:[st[i].x-9,st[i].x];
    mkEl('line',{x1:a[0],x2:a[1],y1:beamY(a[0])+sp*(L-1),y2:beamY(a[1])+sp*(L-1),class:'beam'},parent);
   }
   i=j+1;
  }
 }
}
function drawFlags(parent,sx,tipY,n,up){
 for(let k=0;k<n;k++){
  const yk=tipY+(up?1:-1)*k*6,s=up?1:-1;
  mkEl('path',{d:`M${sx} ${yk} C${sx+4} ${yk+s*5} ${sx+13} ${yk+s*8} ${sx+10} ${yk+s*17} C${sx+9} ${yk+s*20} ${sx+7} ${yk+s*22} ${sx+5} ${yk+s*24} C${sx+10} ${yk+s*13} ${sx+3} ${yk+s*10} ${sx} ${yk+s*8} Z`,class:'flag-fill'},parent);
 }
}
function drawKeySig(parent,x0,botY,stepY,K){
 if(!K)return 0;
 const idxs=K>0?[8,5,9,6,3,7,4]:[4,7,3,6,2,5,1];
 for(let i=0;i<Math.abs(K);i++){
  const gx=x0+i*9,gy=botY-idxs[i]*stepY;
  mkEl('text',{x:gx,y:gy+6,class:'ks-sym ks-vector'},parent).textContent=K>0?'♯':'♭';
  mkEl('text',{x:gx,y:gy,class:'smufl-glyph smufl-key'},parent).textContent=K>0?'\uE262':'\uE260';
 }
 return Math.abs(K)*9;
}
function drawTrebleClef(parent,botY,extraClass=''){
 if(window.GUITAR_GLYPH_PATHS){
  ['Leland'].forEach(font=>{
   mkEl('path',{d:window.GUITAR_GLYPH_PATHS[font].E050.d,transform:`translate(12 ${botY-10})`,class:'engraved-clef glyph-'+font+' '+extraClass},parent);
  });
  return;
 }
 // SMuFL G clef origin sits on the second staff line from the bottom.
 mkEl('path',{d:'M18 76 C18 83 27 83 26 74 L29 18 C30 6 40 4 38 14 C36 26 20 33 20 46 C20 59 38 59 38 47 C38 37 26 37 25 46 C24 52 31 55 33 49',class:'clef clef-vector '+extraClass,transform:`translate(0 ${botY-60})`},parent);
 mkEl('text',{x:12,y:botY-10,class:'smufl-glyph smufl-clef '+extraClass},parent).textContent='\uE050';
}
function drawEngravedHead(parent,x,y,code,grace=false,hitAttr){
 if(!window.GUITAR_GLYPH_PATHS)return false;
 ['Leland'].forEach(font=>{
  const glyph=window.GUITAR_GLYPH_PATHS[font][code],scale=grace ? .625 : 1;
  const p=mkEl('path',{d:glyph.d,transform:`translate(${x} ${y}) scale(${scale}) translate(${-glyph.center} 0)`,class:'engraved-head smufl-notehead glyph-'+font},parent);
  if(hitAttr)p.setAttribute('data-hit-layer',hitAttr);
 });
 return true;
}
// Leland SMuFL noteheadBlack/Half anchors, in staff spaces.
function lelandStemAnchor(x,up,code='E0A4',scale=1){
 const center=window.GUITAR_GLYPH_PATHS?.Leland[code]?.center ?? 6.5;
 const origin=x-center*scale;
 return {x:origin+(up?12:1)*scale,dy:(up?-1:1)*scale};
}
function drawStructure(parent,M,xOf,topY,botY,r0,r1){
 const eps=1e-6;
 const dots=x=>[topY+15,topY+25].forEach(y=>mkEl('circle',{cx:x,cy:y,r:2.3,class:'rep-dot'},parent));
 M.rs.forEach(p=>{if(p>=r0-eps&&p<r1-eps){const x=xOf(p);
  mkEl('line',{x1:x,x2:x,y1:topY,y2:botY,class:'rep-thick'},parent);
  mkEl('line',{x1:x+6,x2:x+6,y1:topY,y2:botY,class:'rep-thin'},parent);dots(x+13)}});
 M.re.forEach(p=>{if(p>r0+eps&&p<=r1+eps){const x=xOf(p);
  mkEl('line',{x1:x,x2:x,y1:topY,y2:botY,class:'rep-thick'},parent);
  mkEl('line',{x1:x-6,x2:x-6,y1:topY,y2:botY,class:'rep-thin'},parent);dots(x-13)}});
 const vy=topY-46;
 const volta=(st,label)=>{
  const en=M.re.find(r=>r>st+eps),end=en!==undefined?en:st+M.bar;
  const a=Math.max(st,r0),b=Math.min(end,r1);
  if(b<=a+eps)return;
  const x0=xOf(a)+2,x1=xOf(b)-2;
  mkEl('path',{d:`M${x0} ${vy+11} V${vy} H${x1}`,class:'volta'},parent);
  mkEl('text',{x:x0+4,y:vy+12,class:'volta-num'},parent).textContent=label;
 };
 M.v1.forEach(st=>volta(st,'1.'));M.v2.forEach(st=>volta(st,'2.'));
}
function drawBarline(parent,x,top,bottom,type,extraClass=''){
 const line=(xx,width,dash)=>mkEl('line',{x1:xx,x2:xx,y1:top,y2:bottom,
  class:'engraved-barline '+extraClass,style:`stroke:#211f1b;stroke-width:${width}${dash?';stroke-dasharray:3 3':''}`},parent);
 if(type==='final'){line(x-5,1.2);line(x,3.8)}
 else if(type==='double'){line(x-3,1.2);line(x,1.2)}
 else if(type==='dashed')line(x,1.2,true);
 else line(x,1.2);
}
function drawTupletBrackets(parent,groups,xOf,topY,botY,stepY,capo){
 groups.forEach(g=>{
  const notes=g.members.filter(e=>!e.isRest);
  const ys=notes.flatMap(e=>(e.chord||[e]).map(h=>botY-stepIdx(h.midi+capo)*stepY));
  const below=notes.length&&notes.every(e=>((e._bm&&e._bm.dir)||e._dir)==='down');
  const y=below?Math.max(botY+10,(ys.length?Math.max(...ys):botY)+38):Math.min(topY-8,(ys.length?Math.min(...ys):topY)-38);
  const x0=xOf(g.members[0])-8,x1=xOf(g.members[g.members.length-1])+8,xm=(x0+x1)/2,h=below?-6:6;
  mkEl('path',{d:`M${x0} ${y+h} L${x0} ${y} L${xm-8} ${y} M${xm+8} ${y} L${x1} ${y} L${x1} ${y+h}`,class:'volta'},parent);
  mkEl('text',{x:xm,y:y+4,class:'tup-num'},parent).textContent=String(g.n);
 });
}

function render8vaStaffGroup(parent,e,opts){
 const {staffTopY,staffBottomY,stepY,nextX,labelYOffset,showLabel,nameClass,hitAttr,capoOffset=0}=opts;
 const x=opts.x+(e._staffShift||0)+placementOffset(e.arts,'x');
 const markOffset=placementOffset(e.arts,'y');
 const heads=(e.chord||[e]).map(h=>Object.assign({},h,{midi:h.midi+capoOffset}));
 const artInfo=formatArtifacts(e.arts);
 let lowestY=staffBottomY;
 let highestY=staffTopY;
 const idxs=heads.map(h=>stepIdx(h.midi)),ys=idxs.map(i=>staffBottomY-i*stepY);
 const avgIdx=idxs.reduce((a,b)=>a+b,0)/idxs.length;
 const bm=e._bm||null;
 const dir=(bm&&bm.dir)||e._dir||(avgIdx<4?'up':'down');
 const up=dir==='up',hasStem=notatedBase(e.d)<4;
 const headCode=notatedBase(e.d)>=4?'E0A2':(isOpenHeadDuration(e.d)?'E0A3':'E0A4');
 const stemAnchor=lelandStemAnchor(x,up,headCode);
 const sx=stemAnchor.x;
 const minY=Math.min(...ys),maxY=Math.max(...ys);
 let tipY=up?minY-30:maxY+30;
 if(bm)tipY=staffBottomY-bm.tipIdx*stepY;
 const accBaseX=x-17-((e.arts||[]).includes('arp')?11:0);
 // Accidentals in close-position chords are assigned separate columns to avoid collisions.
 const accCols=[];
 heads.filter(h=>h.accShow).sort((a,b)=>stepIdx(b.midi+capoOffset)-stepIdx(a.midi+capoOffset)).forEach(h=>{
  const yy=staffBottomY-stepIdx(h.midi)*stepY;let col=0;
  while(accCols[col]&&accCols[col].some(v=>Math.abs(v-yy)<8))col++;
  if(!accCols[col])accCols[col]=[];accCols[col].push(yy);h._accCol=col;
 });
 // Alternate adjacent chord seconds across the stem.
 const headOffsets=Array(heads.length).fill(0);
 const order=idxs.map((v,i)=>({v,i})).sort((a,b)=>up?a.v-b.v:b.v-a.v);
 for(let i=1;i<order.length;i++){
  if(Math.abs(order[i].v-order[i-1].v)===1&&!headOffsets[order[i-1].i])
   headOffsets[order[i].i]=up?11:-11;
 }
 heads.forEach((h,hi)=>{
  const idx=idxs[hi],y=ys[hi],hx=x+headOffsets[hi];
  const led=drawLedgerLines(parent,hx,idx,staffBottomY,stepY);
  if(led.lowestY>lowestY)lowestY=led.lowestY;
  if(led.highestY<highestY)highestY=led.highestY;
  if(y+5>lowestY)lowestY=y+5;
  if(y-5<highestY)highestY=y-5;
  const openHead=isOpenHeadDuration(e.d);
  const noteCode=headCode;
  if(!drawEngravedHead(parent,hx,y,noteCode,false,hitAttr)){
  const head=mkEl('ellipse',{cx:hx,cy:y,rx:6.35,ry:4.45,transform:`rotate(-20 ${hx} ${y})`,class:'hd hd-vector '+(openHead?'open':'')},parent);
  if(hitAttr)head.setAttribute('data-hit-layer',hitAttr);
  const nh=mkEl('text',{x:hx,y,class:'smufl-glyph smufl-notehead'},parent);if(hitAttr)nh.setAttribute('data-hit-layer',hitAttr);nh.textContent=String.fromCharCode(parseInt(noteCode,16));
  }
  if(h.accShow){
   const ac=h.accShow==='#'?'\uE262':h.accShow==='b'?'\uE260':'\uE261';
   const ax=accBaseX-(h._accCol||0)*9;
   mkEl('text',{x:ax,y:y+6,class:'acc-sym acc-vector'},parent).textContent=h.accShow==='#'?'♯':h.accShow==='b'?'♭':'♮';
   mkEl('text',{x:ax,y,class:'smufl-glyph smufl-accidental'},parent).textContent=ac;
  }
  if(isDottedDuration(e.d)){
   const dotY=(idx%2===0)?y-3:y;
   mkEl('circle',{cx:Math.max(x,hx)+11,cy:dotY,r:2.1,class:'dot-aug'},parent);
  }
 });
 if(hasStem){
  const stem=mkEl('line',{x1:sx,x2:sx,y1:(up?maxY:minY)+stemAnchor.dy,y2:tipY,class:'stf stem'},parent);
  if(hitAttr)stem.setAttribute('data-hit-layer',hitAttr);
  if(!up&&tipY>lowestY)lowestY=tipY;
  if(up&&tipY<highestY)highestY=tipY;
  const fc=flagCount(e.d);
  if(bm){bm.grp.stems.push({x:sx,fl:fc,headY:up?minY:maxY,line:stem});if(bm.grp.stems.length===bm.grp.size)drawBeams(parent,bm.grp,tipY,up)}
  else if(fc>0)drawFlags(parent,sx,tipY,fc,up);
 }
 (e.grace||[]).forEach((g,gi)=>{
  const gIdx=stepIdx(g.midi+capoOffset),gy=staffBottomY-gIdx*stepY,gx=x-(heads.some(h=>h.accShow)?36:25)-gi*13;
  drawLedgerLines(parent,gx,gIdx,staffBottomY,stepY);
  if(!drawEngravedHead(parent,gx,gy,'E0A4',true)){
  mkEl('ellipse',{cx:gx,cy:gy,rx:4.2,ry:3.1,transform:`rotate(-20 ${gx} ${gy})`,class:'hd hd-vector'},parent);
  mkEl('text',{x:gx,y:gy,class:'smufl-glyph smufl-notehead grace-smufl'},parent).textContent='\uE0A4';
  }
  const ga=lelandStemAnchor(gx,true,'E0A4',.625);
  mkEl('line',{x1:ga.x,x2:ga.x,y1:gy+ga.dy,y2:gy-17,class:'stf stem'},parent);
  mkEl('path',{d:`M${ga.x} ${gy-17} q6 2 4 9`,class:'flag',style:'stroke-width:1.5'},parent);
  mkEl('line',{x1:gx-1,y1:gy-8,x2:gx+9,y2:gy-15,class:'stf stem',style:'stroke-width:1.2'},parent);
  if(gy-17<highestY)highestY=gy-17;
 });

 // ---- engraved connections: tie, glissando, rolled-chord (arpeggio) sign ----
 const eArts=e.arts||[];
 if(eArts.includes('tie')&&typeof nextX==='number'){
  heads.forEach(h=>{
   const idx=stepIdx(h.midi),y=staffBottomY-idx*stepY,sg=up?1:-1;
   const span=Math.max(12,nextX-x),curve=Math.min(18,Math.max(8,span*.10));
   mkEl('path',{d:`M${x+4} ${y+sg*6} C${x+span*.28} ${y+sg*(6+curve)} ${nextX-span*.28} ${y+sg*(6+curve)} ${nextX-4} ${y+sg*6}`,class:'slur-arc'},parent);
   if(sg>0&&y+16>lowestY)lowestY=y+16;
   if(sg<0&&y-16<highestY)highestY=y-16;
  });
 }
 if(eArts.includes('gliss')&&typeof nextX==='number'&&typeof opts.nextMidi==='number'){
  const y0=staffBottomY-stepIdx(e.midi+capoOffset)*stepY,y1=staffBottomY-stepIdx(opts.nextMidi+capoOffset)*stepY;
  const dir=y1<y0?-1:1;
  mkEl('line',{x1:x+11,y1:y0+dir*2,x2:nextX-11,y2:y1-dir*2,class:'gliss-line'},parent);
 }
 if(eArts.includes('arp')){
  const ysA=heads.map(h=>staffBottomY-stepIdx(h.midi)*stepY);
  let yT=Math.min(...ysA)-5,yB=Math.max(...ysA)+5;
  if(yB-yT<20){const m=(yT+yB)/2;yT=m-10;yB=m+10}
  let d=`M${x-15} ${yB}`;
  for(let yy=yB;yy-6>=yT-1e-6;yy-=6)d+=' q-3 -1.5 0 -3 q3 -1.5 0 -3';
  mkEl('path',{d,class:'arp-line'},parent);
 }
const arcTop=Math.min(staffTopY-6,highestY-6);
 if(artInfo.slur&&typeof nextX==='number'){
  const span=Math.max(12,nextX-x),curve=Math.min(20,Math.max(9,span*.12));
  mkEl('path',{d:`M${x+6} ${arcTop} C${x+span*.28} ${arcTop-curve} ${nextX-span*.28} ${arcTop-curve} ${nextX-4} ${arcTop}`,class:'slur-arc'},parent);
  highestY=Math.min(highestY,arcTop-12);
 }
 let rowY=null;
 if(artInfo.above){
  const tagY=Math.min(staffTopY-22,highestY-(artInfo.slur?8:12))-(e._tagLane||0)*18+markOffset;
  const at=mkEl('text',{x,y:tagY,class:'art-tag'},parent);
  at.textContent=artInfo.above;
  highestY=Math.min(highestY,tagY-12);
  rowY=tagY-14;
 }else if(artInfo.glyphs.length||artInfo.hairpin){
  rowY=Math.min(staffTopY-14,highestY-(artInfo.slur?10:8))-(e._tagLane||0)*18+markOffset;
 }
 if(artInfo.glyphs.length){
  let gx=x-(artInfo.glyphs.length-1)*10;
  artInfo.glyphs.forEach(k=>{drawArtGlyph(parent,k,gx,rowY);gx+=20});
  highestY=Math.min(highestY,rowY-14);rowY-=17;
 }
 if(artInfo.hairpin&&typeof opts.spanEndX==='number'){
  const x0=x-4,x1=Math.max(opts.spanEndX,x0+18),yc=rowY-6;
  const wide=artInfo.hairpin==='cresc';
  mkEl('path',{d:wide?`M${x0} ${yc} L${x1} ${yc-5} M${x0} ${yc} L${x1} ${yc+5}`:`M${x0} ${yc-5} L${x1} ${yc} M${x0} ${yc+5} L${x1} ${yc}`,class:'art-glyph'},parent);
  highestY=Math.min(highestY,yc-9);
 }
 const labelY=Math.max(staffBottomY+labelYOffset,lowestY+24);
 if(showLabel&&e.l){
  const dispLabel=capoOffset?(e.chord?heads.map(h=>midiToName(h.midi)).join('/'):midiToName(heads[0].midi)):e.l;
  const sn=mkEl('text',{x,y:labelY,class:'lyr '+(nameClass||'staff-name')},parent);
  sn.textContent=dispLabel;
 }
 return {lowestY:Math.max(lowestY,showLabel&&e.l?labelY+10:lowestY),highestY};
}

const defs=mkEl('defs',{},score);
const cp=mkEl('clipPath',{id:'sc'},defs);
const cpRect=mkEl('rect',{x:74,y:-60,width:SW-74,height:420},cp);

for(let i=0;i<5;i++){
 const y=STAFF_TOP+i*10;
 mkEl('line',{x1:6,x2:SW-6,y1:y,y2:y,class:'stf treble-part system-line'},score);
}
const tempoMarkEl=mkEl('text',{x:78,y:20,class:'tempo-mark'},score);
drawTrebleClef(score,STAFF_BOT,'treble-part');
const octave8Label=mkEl('text',{x:28,y:105,class:'ink octave8 treble-part'},score);
octave8Label.textContent='8';
const ksG=mkEl('g',{class:'treble-part'},score);
const tsT=[4,4].map((n,i)=>{const e=mkEl('text',{x:60,y:i?76:56,class:'ink ts treble-part'},score);e.textContent=n;return e});

const tabGroup=mkEl('g',{class:'tab-row'},score);
TAB_Ys.forEach((y,i)=>{
 mkEl('line',{x1:6,x2:SW-6,y1:y,y2:y,class:'stf system-line'},tabGroup);
 mkEl('text',{x:58,y:y+4,class:'tab-lbl'},tabGroup).textContent=STRINGS[i].name;
});
const gm=mkEl('g',{},mkEl('g',{'clip-path':'url(#sc)'},score));
const phLine=mkEl('line',{x1:PX,x2:PX,y1:12,y2:TAB_BOT+18,class:'ph'},score);

function applyNoteHighlight(e,isAct,isDone){
 if(!e.g)return;
 const stroke=isAct?'#e86f1c':(isDone?'#f09b59':'var(--fg)');
 e.g.querySelectorAll('.led,.stem,.beam,.flag').forEach(el=>{el.style.stroke=stroke;el.style.strokeWidth=isAct?'2.8':(isDone?'1.9':'')});
 e.g.querySelectorAll('.hd:not(.open)').forEach(el=>{el.style.fill=isAct?'#ffb884':(isDone?'#ffd7b5':'var(--fg)')});
 e.g.querySelectorAll('.hd').forEach(el=>{el.style.stroke=isAct?'#e86f1c':(isDone?'#f09b59':'');el.style.strokeWidth=isAct?'3.4':'1.5'});
 e.g.querySelectorAll('.smufl-notehead').forEach(el=>{el.style.fill=isAct?'#e86f1c':(isDone?'#d98548':'var(--fg)')});
 e.g.querySelectorAll('.flag-fill').forEach(el=>{el.style.fill=stroke});
 if(e.tabNum){e.tabNum.style.fill=isAct?'#c2571a':'var(--fg)'}
}

function syncDisplayOptions(){
 if(!staff8vbToggle.checked&&!tabStaff.checked)staff8vbToggle.checked=true;
 const showStaff=staff8vbToggle.checked;
 const showTab=tabStaff.checked;
 const showNames=showNoteNames.checked;
 score.querySelectorAll('.treble-part').forEach(el=>el.classList.toggle('hidden',!showStaff));
 tabGroup.classList.toggle('hidden',!showTab);
 score.querySelectorAll('.tab-bar').forEach(el=>el.classList.toggle('hidden',!showTab));
 score.querySelectorAll('.tab-marker').forEach(el=>el.classList.toggle('hidden',!showTab));
 score.querySelectorAll('.staff-name').forEach(el=>el.classList.toggle('hidden',!(showNames&&showStaff&&!showTab)));
 score.querySelectorAll('.tab-name').forEach(el=>el.classList.toggle('hidden',!(showNames&&showTab)));

 const vTop=showStaff?Math.min(-16,minStaffTopExtent-16):(TAB_TOP-28);
 const nameExtra=(noteNameLanes-1)*NOTE_NAME_LANE_HEIGHT;
 const staffOnlyBot=showNames?Math.max(172,maxStaffBottomExtent+40+nameExtra):128;
 const vBot=showStaff&&!showTab?staffOnlyBot:(TAB_BOT+(showNames?44+nameExtra:34));
 cpRect.setAttribute('y',String(vTop-12));
 cpRect.setAttribute('height',String(vBot-vTop+24));
 score.setAttribute('viewBox','0 '+vTop+' '+SW+' '+(vBot-vTop));
 tempoMarkEl.setAttribute('y',showStaff?String(Math.min(18,STAFF_TOP-16)):String(TAB_TOP-14));
 phLine.setAttribute('y1',String(vTop+12));
 phLine.setAttribute('y2',String(vBot-8));
 tempoMarkEl.textContent=tempoMarkingText(bpm)+(capoSemi?` · Capo ${capoSemi}`:'');
 editorStaff.classList.toggle('edit-hit',!ed.readOnly&&clickEditToggle.checked);
 if(edFullStaff.checked)renderEditorStaff();
 render();
}

function buildScore(){
 while(gm.firstChild)gm.removeChild(gm.firstChild);
 maxStaffBottomExtent=STAFF_BOT+24;
 minStaffTopExtent=STAFF_TOP-12;
 noteNameLanes=1;
 tsT[0].textContent=TS[0];tsT[1].textContent=TS[1];
 const MKS=marksFromEvents(EV,BAR,SCORE_METERS);
 const L1=EV.filter(e=>e.voice!==2),L2=EV.filter(e=>e.voice===2);
 [L1,L2].forEach(L=>{
  L.forEach(e=>{e._dir=stemDirection(e,POLYPHONIC&&L2.length?(L===L1?'up':'down'):null)});
  computeAccidentals(L,capoSemi,KEYSIG,SCORE_METERS.length?SCORE_METERS:BAR);
  planBeams(L,beamUnitFor(TS),SCORE_METERS);
 });
 scoreLayout=makeScoreLayout(POLYPHONIC?EV:L1,BAR,END,SCORE_METERS);
 scoreBeatToX=scoreLayout.xOf;
 for(const meter of scoreLayout.measures){
  const b=meter.start,m=meter.i+1;
  const bx=scoreLayout.boundary(b);
  const type=barlineAt(MKS,b,END);
  if(type)drawBarline(gm,bx,STAFF_TOP,STAFF_BOT,type,'treble-part');
  else mkEl('line',{x1:bx,x2:bx,y1:STAFF_TOP,y2:STAFF_BOT,class:'stf treble-part'},gm);
  const rowStart=scoreLayout.rows.some(r=>Math.abs(r.start-b)<1e-6);
  if(meter.change&&!rowStart){
   [0,1].forEach(i=>{mkEl('text',{x:bx+15,y:STAFF_TOP+17+i*20,class:'ink ts treble-part'},gm).textContent=meter.time[i]});
  }
  mkEl('text',{x:bx+(rowStart?4:-10),y:STAFF_TOP-5,class:'bar-num treble-part'},gm).textContent=String(m);
  if(type)drawBarline(gm,bx,TAB_TOP,TAB_BOT,type,'tab-bar');
  else mkEl('line',{x1:bx,x2:bx,y1:TAB_TOP,y2:TAB_BOT,class:'stf tab-bar'},gm);
 }
 const endType=barlineAt(MKS,END,END)||'thin';
 const endX=scoreLayout.boundary(scoreLayout.measures.at(-1).start+scoreLayout.measures.at(-1).length);
 drawBarline(gm,endX,STAFF_TOP,STAFF_BOT,endType,'treble-part');
 drawBarline(gm,endX,TAB_TOP,TAB_BOT,endType,'tab-bar');

 while(ksG.firstChild)ksG.removeChild(ksG.firstChild);
 drawKeySig(ksG,48,STAFF_BOT,STAFF_STEP,KEYSIG);
 tsT.forEach(el=>el.setAttribute('x',String(48+Math.abs(KEYSIG)*9+12)));
 const xForEvent=e=>Number.isFinite(e._engraveX)?e._engraveX:scoreBeatToX(e.s);
 drawStructure(gm,MKS,b=>scoreLayout.boundary(b),STAFF_TOP,STAFF_BOT,0,END+1e-6);
 if(MKS.v1.length||MKS.v2.length)minStaffTopExtent=Math.min(minStaffTopExtent,STAFF_TOP-60);
 EV.forEach((e,noteIdx)=>{
  const x=xForEvent(e),g=mkEl('g',{class:'n'},gm);e.g=g;
  // The teacher part remains audible. The displayed score is the student part.
  if(e.voice===2&&!POLYPHONIC)return;
  if(e.isRest){
   if(e.voice===2&&!POLYPHONIC)return;
   const rg=mkEl('g',{transform:`translate(0 ${16+(POLYPHONIC?(e.voice===2?12:-12):0)})`,class:'treble-part'},g);
   drawRestGlyph(rg,x,e.d,'var(--fg)');
   return;
  }
  const tg=mkEl('g',{class:'treble-part'},g);
  const nx=e.nextEv,nextX=nx&&scoreLayout.rowAt(nx.s)===scoreLayout.rowAt(e.s)?xForEvent(nx):undefined,vL=e.voice===2?L2:L1;
  const extents=render8vaStaffGroup(tg,e,{
   x,
   staffTopY:STAFF_TOP,
   staffBottomY:STAFF_BOT,
   stepY:STAFF_STEP,
   nextX,
   nextMidi:(nx&&!nx.isRest)?nx.midi:undefined,
   spanEndX:hairpinEndX(vL,vL.indexOf(e),q=>xForEvent(q),()=>true),
   labelYOffset:28,
   showLabel:false,
   nameClass:'staff-name',
   capoOffset:capoSemi
  });
  if(extents.lowestY>maxStaffBottomExtent)maxStaffBottomExtent=extents.lowestY;
  if(extents.highestY<minStaffTopExtent)minStaffTopExtent=extents.highestY;

  const heads=(e.chord||[e]).map(h=>Object.assign({},h,{midi:h.midi+capoSemi}));
  const tm=mkEl('g',{class:'tab-marker'},g);
  heads.forEach(h=>{
   const dispFret=Math.max(0,h.fret-capoSemi);
   const ty=TAB_Ys[h.str-1];
   mkEl('rect',{x:x-8,y:ty-7,width:16,height:14,rx:3,class:'tab-bg'},tm);
   const tn=mkEl('text',{x,y:ty+4,class:'tab-num'},tm);
   tn.textContent=String(dispFret);
   if(!e.tabNum)e.tabNum=tn;
  });
  (e.grace||[]).forEach((gr,gi)=>{
   const ty=TAB_Ys[gr.str-1];
   mkEl('text',{x:x-22-gi*11,y:ty+3.5,class:'tab-num grace-num'},tm).textContent=String(Math.max(0,gr.fret-capoSemi));
  });
 });
 scoreLayout.rows.forEach(row=>{
  const events=row.bars.flatMap(m=>[...m.onsets.values()].flat()).filter(e=>e.voice!==2||POLYPHONIC);
  const plan=planNoteNameLabels(events,xForEvent,row.x,row.x+row.width,capoSemi);
  noteNameLanes=Math.max(noteNameLanes,plan.lanes);
  drawNoteNameLabels(gm,plan,maxStaffBottomExtent+20,'staff-name');
  drawNoteNameLabels(gm,plan,TAB_BOT+24,'tab-name');
 });
 drawTupletBrackets(gm,planTuplets(L1).concat(POLYPHONIC?planTuplets(L2):[]),q=>xForEvent(q),STAFF_TOP,STAFF_BOT,STAFF_STEP,capoSemi);
 syncDisplayOptions();
}

function render(){
 const vNow=visualOf(t);
 const row=scoreLayout.rows[playbackRow]||scoreLayout.rows[0];
 const rowMeter=SCORE_METERS.length?meterAtBeat(SCORE_METERS,row.start).time:TS;
 tsT.forEach((el,i)=>{el.textContent=rowMeter[i]});
 score.querySelectorAll('.system-line').forEach(el=>el.setAttribute('x2',pageStaffMode.checked?PX+row.width:SW-6));
 if(pageStaffMode.checked){
  const curBeat=Math.max(0,vNow);
  const right=Math.min(SW,PX+row.width);
  cpRect.setAttribute('width',String(Math.max(1,right-74)));
  // Keep the score still while the playhead travels during the count-in.
  const preparing=t<0&&playbackRow===0;
  const remaining=preparing?Math.max(0,Math.min(1,-t/COUNT)):0;
  const firstX=PX+scoreBeatToX(row.start)-row.x;
  const headTravel=Math.max(32,Math.min(120,firstX-(160+Math.abs(KEYSIG)*7)));
  gm.setAttribute('transform','translate('+(PX-row.x)+' 0)');
  const lineX=preparing?firstX-headTravel*remaining:
    Math.min(SW-12,Math.max(PX,PX+scoreBeatToX(curBeat)-row.x));
  phLine.setAttribute('x1',lineX);phLine.setAttribute('x2',lineX);
 }else{
  cpRect.setAttribute('width',String(SW-74));
  const scoreX=t<0?PX-scoreBeatToX(0)+100*Math.max(0,Math.min(1,-t/COUNT)):PX-scoreBeatToX(vNow);
  gm.setAttribute('transform','translate('+scoreX+' 0)');
  phLine.setAttribute('x1',PX);phLine.setAttribute('x2',PX);
 }
 const rowCount=scoreLayout.rows.length;
 $('playbackRowLabel').textContent='Row '+(playbackRow+1)+' of '+rowCount;
 $('prevPlaybackRow').disabled=playbackRow<=0;
 $('nextPlaybackRow').disabled=playbackRow>=rowCount-1;
 if(fired!==lastRenderFired||nextI!==lastRenderNextI||playing!==lastRenderPlaying){
  EV.forEach(e=>{
   if(e.isRest||(e.voice===2&&!POLYPHONIC))return;
   const fw=fired>=0?PLAY_EV[fired]:null;
   const isAct=!!(playing&&fw&&fw.ref===e);
   const isDone=isAct||(e.s+1e-6<vNow&&fired>=0);
   if(e.wasOn!==isAct){e.g.classList.toggle('on',isAct);e.wasOn=isAct}
   if(e.wasDone!==isDone){e.g.classList.toggle('done',isDone);e.wasDone=isDone}
   applyNoteHighlight(e,isAct,isDone);
  });
  lastRenderFired=fired;lastRenderNextI=nextI;lastRenderPlaying=playing;
 }
}

function frame(now){
 if(!playing)return;
 const dt=Math.min((now-last)/1000,.1);last=now;
 t+=dt*bpm/60;
 if(t<0){
  const pulse=beamUnitFor(TS),b=Math.floor((t+COUNT+1e-8)/pulse);
  if(b!==lastTick){
   lastTick=b;
   if(metronome.checked){const acc=b===0;metroClick(acc);pulseMetroDot(acc)}
   setStatus('Count-in: '+Math.ceil(-t));
  }
 }else{
  playbackRow=scoreLayout.rowAt(visualOf(t));
  const visual=visualOf(t),meter=SCORE_METERS.length?meterAtBeat(SCORE_METERS,visual):{start:0,time:TS};
  const pulse=beamUnitFor(meter.time),beat=Math.floor((visual-meter.start+1e-8)/pulse);
  const b=meter.start+':'+beat;
  if(b!==lastMetroBeat){
   lastMetroBeat=b;
   if(metronome.checked){const acc=beat===0;metroClick(acc);pulseMetroDot(acc)}
  }
  while(nextI<PLAY_EV.length&&t>=PLAY_EV[nextI].s){
   const e=PLAY_EV[nextI];
   const heads=e.chord||[e];
   playEventHeads(e);
   fired=nextI;nextI++;
   setStatus('Playing…');
  }
 }
 if(t>=PLAYTOTAL){stop();setStatus('Done. Press Play to repeat.');t=PLAYTOTAL;render();return}
 render();requestAnimationFrame(frame);
}

function start(){
 if(!cur)return;
 if(t>=PLAYTOTAL-1e-6){
  playbackRow=0;t=-COUNT;fired=-1;nextI=0;lastTick=-99;render();
 }
 audio();playing=true;last=performance.now();lastMetroBeat=-999;$('play').textContent='❚❚ Pause';requestAnimationFrame(frame)
}
function stop(){playing=false;lastMetroBeat=-999;metroDot.classList.remove('beat','accent');$('play').textContent='▶ Play'}

function seekScoreToBeat(beat){
 const clamped=Math.max(0,Math.min(Math.max(0,END),beat));
 playbackRow=scoreLayout.rowAt(clamped);
 t=playOf(clamped);
 let idx=PLAY_EV.findIndex(e=>e.s>=t-1e-6);
 if(idx<0)idx=PLAY_EV.length;
 nextI=idx;fired=idx>0?idx-1:-1;
 lastTick=Math.floor(t)-1;lastMetroBeat=Math.floor(t)-1;
 lastRenderFired=-2;lastRenderNextI=-2;
 const barNum=(SCORE_METERS.length?meterAtBeat(SCORE_METERS,clamped).i:0)+1;
 const totalBars=Math.max(1,SCORE_METERS.length);
 setStatus(`Measure ${barNum} of ${totalBars}. ${playing?'Playing…':'Press Play to start here.'}`);
 render();
}

let dragId=null,dragStartX=0,dragStartT=0;
function scoreXToBeat(x){
 let lo=0,hi=Math.max(END,1);
 for(let i=0;i<36;i++){
  const mid=(lo+hi)/2;
  if(scoreBeatToX(mid)<x)lo=mid;else hi=mid;
 }
 return (lo+hi)/2;
}
score.addEventListener('pointerdown',e=>{
 if(e.button>0)return;
 dragId=e.pointerId;dragStartX=e.clientX;dragStartT=Math.max(0,visualOf(t));
 score.classList.add('dragging');score.setPointerCapture(e.pointerId);
});
score.addEventListener('pointermove',e=>{
 if(e.pointerId!==dragId)return;
 const rect=score.getBoundingClientRect();if(!rect.width)return;
 const svgDx=(e.clientX-dragStartX)*(SW/rect.width);
 seekScoreToBeat(scoreXToBeat(scoreBeatToX(dragStartT)-svgDx));
});
function endDrag(e){if(e.pointerId!==dragId)return;dragId=null;score.classList.remove('dragging')}
score.addEventListener('pointerup',endDrag);score.addEventListener('pointercancel',endDrag);

function formatMeasuresInText(txt){
 const rawLines=String(txt||'').replace(/\r\n?/g,'\n').split('\n');
 // Meter markers belong to the following measure and must stay in place.
 if(rawLines.some(l=>/\{\d+\/\d+\}/.test(l)))return rawLines.join('\n');
 const headerLines=[];
 const bodyChunks=[];
 for(const raw of rawLines){
  const trimmed=raw.trim();
  if(trimmed.startsWith('#')){
   if(bodyChunks.length===0)headerLines.push(trimmed);
   continue;
  }
  if(!trimmed){
   if(bodyChunks.length===0)headerLines.push('');
   continue;
  }
  if(bodyChunks.length===0&&/^(title|time|tempo|key|tuning|voices)\s*:/i.test(trimmed)){
   headerLines.push(trimmed);
   continue;
  }
  bodyChunks.push(raw);
 }
 const bodyText=bodyChunks.join(' ').replace(/\s+/g,' ').trim();
 const v2m=bodyText.match(/\bv2\s*:/i);
 if(v2m){
  const left=formatMeasuresInText((headerLines.length?headerLines.join('\n')+'\n':'')+bodyText.slice(0,v2m.index));
  const right=formatMeasuresInText(bodyText.slice(v2m.index+v2m[0].length));
  return left.replace(/\n+$/,'\n')+'v2:\n'+right;
 }
 if(!bodyText)return headerLines.join('\n')+(headerLines.length?'\n':'');

 if(!bodyText.includes('|')){
  return (headerLines.length?headerLines.join('\n')+'\n\n':'')+bodyText+'\n';
 }

 const segments=bodyText.split('|').map(s=>s.trim()).filter(Boolean);
 let nextMeasureNum=1;
 const formattedBars=segments.map(seg=>{
  const tokens=seg.split(/\s+/).filter(Boolean);
  let label=null;
  const noteTokens=[];
  for(const tok of tokens){
   const tm=tok.match(MEASURE_TAG_RE);
   if(tm){
    label=tm[2]?`${tm[1]}-${tm[2]}`:tm[1];
    const n=parseInt(tm[1],10);
    if(Number.isFinite(n))nextMeasureNum=Math.max(nextMeasureNum,n+1);
   }else{
    noteTokens.push(tok);
   }
  }
  if(!label)label=String(nextMeasureNum++);
  return `[${label}] ${noteTokens.join(' ')} |`.trim();
 });

 const head=headerLines.filter((l,i)=>!(l===''&&i===headerLines.length-1)).join('\n');
 return (head?head+'\n\n':'')+formattedBars.join('\n')+'\n';
}

function validateEditorLive({syncDraftScore=false}={}){
 captureEditHistory();
 const txt=ed.value,issues=analyzeScoreDiagnostics(txt);
 showScoreDiagnostics(issues);
 const blocked=issues.some(i=>i.severity==='error'||i.message.startsWith('Has ')||i.message.startsWith('Empty measure.'));
 err.textContent='';
 if(!issues.some(i=>i.severity==='error')){
  try{
   parse(txt,{strictMeasures:false});
   renderEditorStaff(txt);
   if(syncDraftScore&&!blocked){
    DRAFT=parse(txt,{strictMeasures:true});
    fillSongs('draft');loadSong('draft');
   }
  }catch(e){
   err.style.color='#c0392b';err.textContent='Score could not be parsed: '+e.message;
   renderEditorStaff(txt);return false;
  }
 }else renderEditorStaff(txt);
 return !blocked;
}

// Keep preview indices tied to the original text, including both voices.
function sourceNoteLocations(text=ed.value){
 const notes={1:[],2:[]};let voice=1,offset=0;
 for(const raw of String(text).split('\n')){
  if(!raw.trim()||raw.trimStart().startsWith('#')){offset+=raw.length+1;continue}
  const vm=raw.match(/^\s*v([12])\s*:\s*/i),start=vm?vm[0].length:0;
  if(vm)voice=+vm[1];
  const body=raw.slice(start);
  if(!/^\s*(title|time|tempo|key|tuning|voices)\s*:/i.test(body)){
   for(const m of body.matchAll(/\S+/g)){
    const token=m[0];
    if(token==='|'||MEASURE_TAG_RE.test(token)||/^\{\d+\/\d+\}$/.test(token))continue;
    const at=offset+start+m.index;
    notes[voice].push({start:at,end:at+token.length,token});
   }
  }
  offset+=raw.length+1;
 }
 return notes;
}
function selectedPreviewToken(){
 if(selectedEditorNoteIdx===null)return null;
 const notes=sourceNoteLocations(),i=selectedEditorNoteIdx;
 return i>=0?notes[1][i]||null:notes[2][-i-1]||null;
}
function editSelectedPreviewToken(change){
 if(ed.readOnly)return false;
 const source=selectedPreviewToken();if(!source)return false;
 const next=change(source.token);
 ed.setRangeText(next,source.start,source.end,'select');
 validateEditorLive({syncDraftScore:false});
 return true;
}
function toggleNoteMark(token,mark){
 const group=a=>{
  if(/^@[pima]$/.test(a))return 'right';
  if(/^@L[0-4]$/.test(a))return 'left';
  if(/^@(?:ppp|pp|p_dyn|mp|mf|f|ff|fff|sfz|fp)$/.test(a))return 'dynamic';
  if(/^@bar(?:thin|double|final|dashed)$/.test(a))return 'barline';
  if(/^@(?:up|down)$/.test(a))return 'stem';
  if(/^@tempo_/.test(a))return 'tempo';
  if(/^@[h]?C[IVXLCDM]+$/.test(a))return 'barre';
  if(/^@gr[1-6]_\d{1,2}$/.test(a))return 'grace';
  return null;
 };
 const marks=token.match(/@[A-Za-z0-9_]+/g)||[],base=token.replace(/@[A-Za-z0-9_]+/g,'');
 if(marks.includes(mark))return base+marks.filter(a=>a!==mark).join('');
 const g=group(mark);
 return base+marks.filter(a=>!g||group(a)!==g).join('')+mark;
}
function changeNoteDuration(token,d){
 const marks=(token.match(/@[A-Za-z0-9_]+/g)||[]).join('');
 const body=token.replace(/@[A-Za-z0-9_]+/g,'');
 const eq=body.indexOf('='),head=(eq<0?body:body.slice(0,eq)).replace(/:[\d.]+(?:\/[\d.]+)?$/,'');
 const label=eq<0?'':body.slice(eq).replace(/:[\d.]+(?:\/[\d.]+)?$/,'');
 return head+(d===1?'':':'+fmtDur(d))+label+marks;
}

function getFlatMeasureTokens(){
 const lines=ed.value.split('\n');
 const blocks=[];
 const flat=[];
 let inV2=false;
 for(let lineIdx=0;lineIdx<lines.length;lineIdx++){
  const line=lines[lineIdx];
  if(/^\s*v2\s*:/i.test(line))inV2=true;else if(/^\s*v1\s*:/i.test(line))inV2=false;
  if(inV2)continue;
  if(!/^\s*\[\d+(?:-\d+)?\]/.test(line))continue;
  const segs=line.split('|');
  const hasTrailingPipe=line.trimEnd().endsWith('|');
  const parsedSegs=segs.map((seg,segIdx)=>{
   if(segIdx===segs.length-1&&hasTrailingPipe&&seg.trim()==='')return null;
   const leadMatch=seg.match(/^(\s*(?:\[\d+(?:-\d+)?\]\s*)*)(.*)$/);
   const prefix=leadMatch?leadMatch[1].trimStart():'';
   const body=leadMatch?leadMatch[2]:seg;
   const parts=body.split(/\s+/).filter(Boolean).filter(p=>!MEASURE_TAG_RE.test(p));
   const blk={lineIdx,prefix,parts,hasPipe:segIdx<segs.length-1||hasTrailingPipe};
   parts.forEach((p,pi)=>flat.push({blk,pi,p}));
   return blk;
  }).filter(Boolean);
  blocks.push({lineIdx,parsedSegs});
 }
 return {lines,blocks,flat};
}

function adjustSelectedNote(delta){
 if(ed.readOnly||selectedEditorNoteIdx===null)return;
 const transpose=p=>{
  const tab=p.match(/^([1-6])\.(\d{1,2})$/);
  const midi=tab?STRINGS[+tab[1]-1].midi+ +tab[2]:parsePitchName(p);
  if(midi===null)return p;
  const next=selectedSource==='staff'
   ?clampMidiToBounds(stepToMidi8vb(stepIdx(midi+capoSemi)+delta)-capoSemi)
   :clampMidiToBounds(midi+delta);
  if(!tab)return midiToName(next);
  const tf=midiToTab(next,+tab[1],+tab[2]);
  return tf.str+'.'+tf.fret;
 };
 editSelectedPreviewToken(token=>{
  const m=token.match(/^(\([^)]*\)|[1-6]\.\d{1,2}|[A-G][#b]?-?\d)(.*)$/);
  if(!m)return token;
  const head=m[1].startsWith('(')?'('+m[1].slice(1,-1).split(',').map(transpose).join(',')+')':transpose(m[1]);
  const tail=m[2].replace(/=([A-G][#b]?-?\d)/,(_,p)=>'='+transpose(p));
  return head+tail;
 });
}

function applyEditorSelectionGlow(){
 editorStaff.querySelectorAll('[data-note-idx]').forEach(g=>{
  const idx=+g.getAttribute('data-note-idx');
  const isSel=selectedEditorNoteIdx!==null&&idx===selectedEditorNoteIdx;
  g.classList.toggle('ed-sel-tab',isSel&&selectedSource==='tab');
  g.classList.toggle('ed-sel-staff',isSel&&selectedSource==='staff');
  if(lastMovedNoteIdx!==null&&idx===lastMovedNoteIdx){
   g.classList.remove('ed-moved');
   void g.getBBox;
   requestAnimationFrame(()=>g.classList.add('ed-moved'));
  }
 });
 editorStaff.querySelectorAll('[data-edit-boundary]').forEach(el=>{
  el.classList.toggle('ed-sel-boundary',selectedPreviewBoundary!==null&&
   Math.abs(+el.getAttribute('data-edit-boundary')-selectedPreviewBoundary)<1e-4);
 });
 editorStaff.querySelectorAll('[data-edit-meter-index]').forEach(el=>{
  el.classList.toggle('ed-sel-meter',selectedPreviewMeterIdx!==null&&
   +el.getAttribute('data-edit-meter-index')===selectedPreviewMeterIdx);
 });
 lastMovedNoteIdx=null;
}

let paperLayout=null,paperViewportWidth=0;
function updatePaperViewport(w,h,initialH){
 paperLayout={w,h,initialH};
 const viewport=$('paperViewport'),width=viewport.clientWidth;
 if(!width)return;
 const zoom=(Number($('paperZoom').value)||100)/100,scale=width/w*zoom;
 viewport.style.maxHeight=Math.ceil(h*scale)+'px';
 const key=width+':'+w+':'+h+':'+initialH+':'+zoom;
 if(paperViewportWidth!==key){
  paperViewportWidth=key;
  viewport.style.height=Math.ceil(initialH*scale)+'px';
 }
}
function renderEditorStaff(txt){
 edStaffWrap.classList.toggle('hidden',!edFullStaff.checked);
 editorPreviewHitAreas=[];
 previewGhostLayer=null;
 if(!edFullStaff.checked)return;
 while(editorStaff.firstChild)editorStaff.removeChild(editorStaff.firstChild);
 let parsed;
 try{parsed=retuneSong(parse(typeof txt==='string'?txt:ed.value,{strictMeasures:false}))}
 catch(e){
  editorStaff.setAttribute('viewBox','0 0 560 80');
  mkEl('text',{x:16,y:42,class:'ink note'},editorStaff).textContent='Fix editor syntax to preview all edited notes.';
  return;
 }
 $('duetPreviewInfo').hidden=!(parsed.notes2||[]).length||parsed.polyphonic;
 const showStaff=previewMode==='staff'||previewMode==='both';
 const showTab=previewMode==='tab'||previewMode==='both';
 const showNames=showNoteNames.checked;
 const barLen=parsed.time[0]*4/parsed.time[1];
 const pageW=1294,mm=pageW/210;
 const margin=Math.round(engravingStyle.margin*mm),outer=engravingStyle.facing?Math.round(engravingStyle.outer*mm):margin;
 const startX=174,previewWidth=pageW-margin-outer-158;
 const edStaffTop=88,edStaffBottom=128;
 const edTabGap=showStaff&&showTab?48:0;
 const edTabStart=showStaff?(edStaffBottom+edTabGap+10):20;
 let pos=0;
 const items=parsed.notes.map((n,i)=>{const ev=Object.assign({},n,{s:n.at??pos,idx:i});pos=ev.s+n.d;return ev});
 SPELL=parsed.keyName?(parsed.key<0?'flat':'sharp'):'default';
 let pos2=0;
 const items2=(parsed.notes2||[]).map((n,i)=>{const ev=Object.assign({},n,{s:n.at??pos2,idx:-1-i,voice:2});pos2=ev.s+n.d;return ev});
 items.forEach((e,i)=>{e.voice=1;e.nextEv=items[i+1]||null});
 items2.forEach((e,i)=>{e.nextEv=items2[i+1]||null});
 [items,items2].forEach((L,i)=>{
  L.forEach(e=>{e._dir=stemDirection(e,parsed.polyphonic&&items2.length?(i===0?'up':'down'):null)});
  computeAccidentals(L,capoSemi,parsed.key||0,parsed.meters.length?parsed.meters:barLen);
  planBeams(L,beamUnitFor(parsed.time),parsed.meters);
 });
 const layout=makeScoreLayout(parsed.polyphonic?items.concat(items2):items,barLen,Math.max(pos,pos2),parsed.meters);
 const toRow=(row,x)=>startX-16+(x-row.x)*previewWidth/ROW_WIDTH;
 const labelRows=layout.rows.map(row=>{
  const events=row.bars.flatMap(m=>[...m.onsets.values()].flat());
  const plan=planNoteNameLabels(events,e=>toRow(row,e._engraveX),toRow(row,row.x),toRow(row,row.x+row.width),capoSemi);
  const lowest=Math.max(edStaffBottom,...events.filter(e=>!e.isRest).flatMap(e=>(e.chord||[e]).map(h=>edStaffBottom-stepIdx(h.midi+capoSemi)*STAFF_STEP+5)));
  return {plan,staffY:Math.max(edStaffBottom+24,lowest+24)};
 });
 const tagExtra=showStaff?Math.max(0,...layout.rows.flatMap(row=>row.bars.flatMap(m=>[...m.onsets.values()].flat().map(e=>(e._tagLane||0)*18)))):0;
 const nameExtra=showNames?Math.max(0,...labelRows.map(({plan,staffY})=>{
  const base=showTab?edTabStart+5*TAB_STEP+22:staffY;
  const normal=showTab?edTabStart+5*TAB_STEP+22:edStaffBottom+24;
  return base-normal+(plan.lanes-1)*NOTE_NAME_LANE_HEIGHT;
 })):0;
 const rowH=(showStaff?(showNames?186:168):0)+(showTab?78:0)+edTabGap+22+nameExtra+tagExtra+(showNames&&!showStaff&&showTab?20:0)+Math.round(engravingStyle.gap*mm);
 const tupGroups=planTuplets(items).concat(parsed.polyphonic?planTuplets(items2):[]);
 const MK=marksFromEvents(items.concat(items2),barLen,parsed.meters);
 if(selectedEditorNoteIdx!==null&&selectedEditorNoteIdx>=items.length){selectedEditorNoteIdx=null;selectedSource=null}
 const numRows=layout.rows.length;
 const w=pageW;
 const totalH=Math.round(w*297/210);
 const top=Math.round(engravingStyle.top*mm),bottom=Math.round(engravingStyle.bottom*mm);
 const pages=paginateScoreRows(layout.rows,totalH-top-bottom,rowH,engravingStyle.pages);
 paperPageCount=pages.length+(engravingStyle.titlePage?1:0);
 paperPage=Math.max(0,Math.min(paperPage,paperPageCount-1));
 $('paperPageLabel').textContent='Page '+(paperPage+1)+' of '+paperPageCount;
 $('prevPaperPage').disabled=paperPage===0;
 $('nextPaperPage').disabled=paperPage===paperPageCount-1;
 editorStaff.setAttribute('viewBox','0 0 '+w+' '+totalH);
 editorStaff.setAttribute('width',String(w));editorStaff.setAttribute('height',String(totalH));
 editorStaff.setAttribute('style','width:'+(Number($('paperZoom').value)||100)+'%;height:auto;max-width:none');
 if(engravingStyle.titlePage&&paperPage===0){
  mkEl('text',{x:w/2,y:totalH*.32,class:'paper-title'},editorStaff).textContent=parsed.title||'Classical guitar';
  if(engravingStyle.composer)mkEl('text',{x:w/2,y:totalH*.32+48,class:'paper-composer','text-anchor':'middle'},editorStaff).textContent=engravingStyle.composer;
  if(engravingStyle.copyright)mkEl('text',{x:w/2,y:totalH-bottom-30,class:'paper-composer','text-anchor':'middle'},editorStaff).textContent=engravingStyle.copyright;
  updatePaperViewport(w,totalH,Math.min(totalH,top+rowH+30));return;
 }
 const musicPage=paperPage-(engravingStyle.titlePage?1:0);
 const leftMargin=engravingStyle.facing&&paperPage%2===1?outer:margin;
 const rightMargin=engravingStyle.facing&&paperPage%2===1?margin:outer;
 mkEl('text',{x:w/2,y:Math.min(62,top-38),class:engravingStyle.running&&musicPage>0?'paper-running':'paper-title'},editorStaff).textContent=parsed.title||'Classical guitar';
 if(engravingStyle.composer&&(!engravingStyle.running||musicPage===0))mkEl('text',{x:w-rightMargin,y:Math.min(86,top-14),class:'paper-composer','text-anchor':'end'},editorStaff).textContent=engravingStyle.composer;
 mkEl('text',{x:w/2,y:totalH-30,class:'paper-folio'},editorStaff).textContent=String(paperPage+1);
 if(engravingStyle.copyright&&!engravingStyle.titlePage&&musicPage===pages.length-1)
  mkEl('text',{x:leftMargin,y:totalH-30,class:'paper-composer','text-anchor':'start'},editorStaff).textContent=engravingStyle.copyright;
 const pageRoot=editorStaff,pageRows=pages[musicPage];
 updatePaperViewport(w,totalH,top+rowH+30);
 for(let j=0;j<pageRows.length;j++){
  const r=pageRows[j];
  const rowRootY=top+j*rowH+tagExtra;
  const editorStaff=mkEl('g',{transform:`translate(${leftMargin} ${rowRootY})`},pageRoot);
  const row=layout.rows[r],oy=0,rStart=row.start,rEnd=row.end,mInRow=row.bars.length;
  const toRow=x=>startX-16+(x-row.x)*previewWidth/ROW_WIDTH;
  const rowBeatX=b=>toRow(layout.boundary(b));
  const rowEventX=e=>toRow(e._engraveX);
  const rowEndX=toRow(row.x+row.width);
  if(r===0){
   const tmEl=mkEl('text',{x:8,y:oy+edStaffTop-32,class:'tempo-mark'},editorStaff);
   tmEl.textContent=tempoMarkingText(parsed.bpm||bpm)+(capoSemi?` · C${capoSemi}`:'');
  }
  if(showStaff){
   [0,10,20,30,40].forEach(d=>mkEl('line',{x1:6,x2:rowEndX,y1:oy+edStaffTop+d,y2:oy+edStaffTop+d,class:'stf'},editorStaff));
   drawTrebleClef(editorStaff,oy+edStaffBottom);
   mkEl('text',{x:28,y:oy+157,class:'ink octave8'},editorStaff).textContent='8';
   const ksW=drawKeySig(editorStaff,50,oy+edStaffBottom,STAFF_STEP,parsed.key||0);
   if(ksW){
    const keyTarget=mkEl('rect',{x:47,y:oy+edStaffTop-6,width:ksW+8,height:55,fill:'transparent',class:'preview-key-hit','data-edit-key':'true'},editorStaff);
    keyTarget.setAttribute('aria-label','Select key signature');
   }
   if(r===0||row.bars[0].change){
    const meter=row.bars[0].time||parsed.time;
    mkEl('text',{x:56+ksW+14,y:oy+edStaffTop+17,class:'ink ts','data-edit-meter-index':row.bars[0].i},editorStaff).textContent=meter[0];
    mkEl('text',{x:56+ksW+14,y:oy+edStaffTop+37,class:'ink ts','data-edit-meter-index':row.bars[0].i},editorStaff).textContent=meter[1];
   }
  }
  if(showTab){
   STRINGS.forEach((st,i)=>{
    const y=oy+edTabStart+i*TAB_STEP;
    mkEl('line',{x1:6,x2:rowEndX,y1:y,y2:y,class:'stf'},editorStaff);
    mkEl('text',{x:62,y:y+4,class:'tab-lbl'},editorStaff).textContent=st.name;
   });
  }
  for(let m=0;m<mInRow;m++){
   const meter=row.bars[m],bx=rowBeatX(meter.start);
   const type=m>0?barlineAt(MK,meter.start,Math.max(pos,pos2)):null;
   if(showStaff&&m>0&&meter.change){
    [0,1].forEach(i=>{mkEl('text',{x:bx+15,y:oy+edStaffTop+17+i*20,class:'ink ts','data-edit-meter-index':meter.i},editorStaff).textContent=meter.time[i]});
   }
   if(showStaff){if(type)drawBarline(editorStaff,bx,oy+edStaffTop,oy+edStaffBottom,type);else mkEl('line',{x1:bx,x2:bx,y1:oy+edStaffTop,y2:oy+edStaffBottom,class:'stf'},editorStaff)}
   if(showTab){if(type)drawBarline(editorStaff,bx,oy+edTabStart,oy+edTabStart+5*TAB_STEP,type);else mkEl('line',{x1:bx,x2:bx,y1:oy+edTabStart,y2:oy+edTabStart+5*TAB_STEP,class:'stf'},editorStaff)}
   mkEl('text',{x:bx-10,y:oy+edStaffTop-5,class:'bar-num'},editorStaff).textContent=String(row.bars[m].i+1);
  }
  const endPos=rEnd;
  const endType=barlineAt(MK,endPos,Math.max(pos,pos2))||'thin';
  if(showStaff)drawBarline(editorStaff,rowEndX,oy+edStaffTop,oy+edStaffBottom,endType);
  if(showTab)drawBarline(editorStaff,rowEndX,oy+edTabStart,oy+edTabStart+5*TAB_STEP,endType);
  if(showStaff)drawStructure(editorStaff,MK,rowBeatX,oy+edStaffTop,oy+edStaffBottom,rStart,rEnd);
  row.bars.forEach(meter=>{
   const measureEnd=meter.start+meter.length;
   const x1=leftMargin+rowBeatX(meter.start),x2=leftMargin+rowBeatX(measureEnd);
   editorPreviewHitAreas.push({
    measureIndex:meter.i,start:meter.start,end:measureEnd,x1,x2,
    staffTop:rowRootY+edStaffTop,staffBottom:rowRootY+edStaffBottom,
    tabTop:rowRootY+edTabStart,tabBottom:rowRootY+edTabStart+5*TAB_STEP,
    showStaff,showTab,
    events:[...items,...(parsed.polyphonic?items2:[])].filter(ev=>ev.s>=meter.start-1e-6&&ev.s<measureEnd-1e-6)
     .map(ev=>({idx:ev.idx,voice:ev.voice,s:ev.s,d:ev.d,x:leftMargin+rowEventX(ev),isRest:ev.isRest,chord:ev.chord||[ev]}))
   });
  });
  const boundaryY=showStaff?oy+edStaffTop:oy+edTabStart;
  const boundaryBottom=showTab?oy+edTabStart+5*TAB_STEP:oy+edStaffBottom;
  [...row.bars.map(m=>m.start),endPos].forEach(beat=>{
   const x=beat===endPos?rowEndX:rowBeatX(beat);
   mkEl('rect',{x:x-7,y:boundaryY,width:14,height:boundaryBottom-boundaryY,fill:'transparent',class:'preview-boundary-hit','data-edit-boundary':beat},editorStaff);
  });
  const drawEv=(e,idxInAll,list)=>{
   if(e.s<rStart-1e-6||e.s>=rEnd-1e-6)return;
   const x=rowEventX(e),g=mkEl('g',e.voice===2&&!parsed.polyphonic?{}:{'data-note-idx':String(e.idx)},editorStaff);
   if(e.isRest){
    if(e.voice===2&&!parsed.polyphonic)return;
    if(showStaff)drawRestGlyph(mkEl('g',{transform:`translate(0 ${oy+68+(parsed.polyphonic?(e.voice===2?12:-12):0)})`},g),x,e.d,'var(--fg)');
    return;
   }
   const heads=(e.chord||[e]).map(h=>Object.assign({},h,{midi:h.midi+capoSemi}));
   const nextEv=list[idxInAll+1];
   const nextX=(nextEv&&nextEv.s<rEnd-1e-6)?rowEventX(nextEv):undefined;
   if(showStaff){
    render8vaStaffGroup(g,e,{
     x,
     staffTopY:oy+edStaffTop,
     staffBottomY:oy+edStaffBottom,
     stepY:STAFF_STEP,
     nextX,
     nextMidi:(nextEv&&!nextEv.isRest&&typeof nextX==='number')?nextEv.midi:undefined,
     spanEndX:hairpinEndX(list,idxInAll,rowEventX,q=>q.s<rEnd-1e-6),
     labelYOffset:24,
     showLabel:false,
     nameClass:'ed-staff-name',
     hitAttr:e.voice===2?undefined:'staff',
     capoOffset:capoSemi
    });
   }
   if(showTab){
    heads.forEach(h=>{
     const dispFret=Math.max(0,h.fret-capoSemi);
     const ty=oy+edTabStart+(h.str-1)*TAB_STEP;
     mkEl('rect',{x:x-8,y:ty-7,width:16,height:14,rx:3,class:'tab-bg','data-hit-layer':'tab'},g);
     const tn=mkEl('text',{x,y:ty+4,class:'tab-num','data-hit-layer':'tab'},g);
     tn.textContent=String(dispFret);
    });
    (e.grace||[]).forEach((gr,gi)=>{
     const ty=oy+edTabStart+(gr.str-1)*TAB_STEP;
     mkEl('text',{x:x-22-gi*11,y:ty+3.5,class:'tab-num grace-num'},g).textContent=String(Math.max(0,gr.fret-capoSemi));
    });
   }
  };
  items.forEach((e,i)=>drawEv(e,i,items));
  if(parsed.polyphonic)items2.forEach((e,i)=>drawEv(e,i,items2));
  if(showNames){
   const {plan,staffY}=labelRows[r];
   drawNoteNameLabels(editorStaff,plan,showTab?edTabStart+5*TAB_STEP+22:staffY,'',true);
  }
  if(showStaff)drawTupletBrackets(editorStaff,tupGroups.filter(gp=>gp.members[0].s>=rStart-1e-6&&gp.members[0].s<rEnd-1e-6),rowEventX,oy+edStaffTop,oy+edStaffBottom,STAFF_STEP,capoSemi);
 }
 previewGhostLayer=mkEl('g',{class:'preview-entry-ghost','pointer-events':'none'},editorStaff);
 renderPreviewEntryGhost();
 applyEditorSelectionGlow();
}

editorStaff.addEventListener('click',e=>{
 if(ed.readOnly||!clickEditToggle.checked)return;
 const point=editorPreviewPoint(e);
 if(pendingPreviewPlacement==='rest'){
  const area=point&&editorPreviewHitAreas.find(a=>previewAreaContainsPoint(a,point));
  if(area)insertAtPreviewPoint(area,point,'rest');
  else setPreviewEditStatus('Click inside a measure on the staff or TAB to place the selected item.');
  setPendingPreviewPlacement(null);
  return;
 }
 if(pendingPreviewPlacement==='note'){
  const area=point&&editorPreviewHitAreas.find(a=>previewAreaContainsPoint(a,point));
  if(!area){
   setPreviewEditStatus('Hover over an unfilled rest in the preview to place the selected note.');
   return;
  }
  const layer=area.showTab&&point.y>=area.tabTop-8?'tab':'staff';
  const noteEl=e.target.closest('[data-note-idx]');
  const clickedIdx=noteEl?+noteEl.getAttribute('data-note-idx'):null;
  const clickedEvent=clickedIdx===null?null:area.events.find(ev=>ev.idx===clickedIdx);
  if(clickedEvent&&!clickedEvent.isRest){
   if(e.shiftKey&&clickedEvent.voice===1)insertAtPreviewPoint(area,point,'chord',clickedIdx);
   else selectPreviewNote(clickedIdx,layer);
   return;
  }
  const target=previewPlacementTarget(area,point);
  if(!target){
   setPreviewEditStatus('Hover over an unfilled rest with enough room for the selected note.');
  }else if(!target.event.isRest){
   if(e.shiftKey)insertAtPreviewPoint(area,point,'chord',target.event.idx);
   else selectPreviewNote(target.event.idx,layer);
  }else if(target.canPlace){
   insertAtPreviewPoint(area,point,'note',target.event.idx);
  }else{
   setPreviewEditStatus('The selected note is longer than the remaining rest at this position.');
  }
  return;
 }
 const meterEl=e.target.closest('[data-edit-meter-index]');
 if(meterEl){
  selectedPreviewMeterIdx=+meterEl.getAttribute('data-edit-meter-index');
  selectedPreviewBoundary=null;selectedEditorNoteIdx=null;selectedSource=null;
  setEditorCursorToMeasure(selectedPreviewMeterIdx);
  syncMeterAtCursor();
  applyEditorSelectionGlow();
  return;
 }
 const keyEl=e.target.closest('[data-edit-key]');
 if(keyEl){
  $('keySel').focus();
  setPreviewEditStatus('Choose a key signature in the toolbox.');
  return;
 }
 const boundaryEl=e.target.closest('[data-edit-boundary]');
 if(boundaryEl){
  selectedPreviewBoundary=+boundaryEl.getAttribute('data-edit-boundary');
  selectedPreviewMeterIdx=null;selectedEditorNoteIdx=null;selectedSource=null;
  applyEditorSelectionGlow();
  setPreviewEditStatus('Measure boundary selected. Choose a barline, repeat, or ending symbol in the toolbox.');
  return;
 }
 const noteEl=e.target.closest('[data-note-idx]');
 if(noteEl){
  const idx=+noteEl.getAttribute('data-note-idx');
  const hitEl=e.target.closest('[data-hit-layer]');
  const layer=hitEl?hitEl.getAttribute('data-hit-layer'):null;
  selectPreviewNote(idx,(layer==='staff'||layer==='tab')?layer:(previewMode==='staff'?'staff':'tab'));
  return;
 }
 if(point){
  const area=editorPreviewHitAreas.find(a=>previewAreaContainsPoint(a,point));
  if(area){
   selectedPreviewMeterIdx=area.measureIndex;selectedPreviewBoundary=null;
   const layer=area.showTab&&point.y>=area.tabTop-8?'tab':'staff';
   const candidates=area.events.filter(ev=>ev.voice===1);
   const nearest=candidates.sort((a,b)=>Math.abs(a.x-point.x)-Math.abs(b.x-point.x))[0];
   if(nearest){
    selectedEditorNoteIdx=nearest.idx;selectedSource=layer;
    const source=selectedPreviewToken();
    if(source)ed.setSelectionRange(source.start,source.end);
    applyEditorSelectionGlow();
    setPreviewEditStatus('Note selected. Choose a marking or duration in the toolbox.');
   }else{
    selectedEditorNoteIdx=null;selectedSource=null;
    setEditorCursorToMeasure(area.measureIndex);
    applyEditorSelectionGlow();
   }
   return;
  }
 }
 selectedEditorNoteIdx=null;selectedSource=null;selectedPreviewMeterIdx=null;selectedPreviewBoundary=null;
 applyEditorSelectionGlow();
});

function editorPreviewPoint(e){
 const matrix=editorStaff.getScreenCTM();
 if(!matrix)return null;
 const p=editorStaff.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
 const local=p.matrixTransform(matrix.inverse());
 return {x:local.x,y:local.y};
}
function previewAreaContainsPoint(area,point){
 const top=area.showStaff?area.staffTop:area.tabTop;
 const bottom=area.showTab?area.tabBottom:area.staffBottom;
 return point.x>=area.x1-8&&point.x<=area.x2+8&&point.y>=top-8&&point.y<=bottom+8;
}
function setPreviewEditStatus(message){
 const status=$('previewEditStatus');
 if(status)status.textContent=message;
}
function setPendingPreviewPlacement(type){
 pendingPreviewPlacement=type;
 editorStaff.classList.toggle('placing-note',type==='note');
 editorStaff.classList.toggle('placing-rest',type==='rest');
 $('insertNote').classList.toggle('active-mode',type==='note');
 $('rest').classList.toggle('active-mode',type==='rest');
 $('insertNote').setAttribute('aria-pressed',type==='note'?'true':'false');
 $('rest').setAttribute('aria-pressed',type==='rest'?'true':'false');
 if(type)setPreviewEditStatus(type==='note'?'Note entry active: hover over a rest to preview placement; press Escape to stop.':
  'Rest selected: click a note in the preview to replace it.');
 renderPreviewEntryGhost();
}
function editorPreviewBeat(area,x){
 const onsets=area.events.filter(ev=>ev.voice===1);
 const nearest=onsets.reduce((best,ev)=>!best||Math.abs(ev.x-x)<Math.abs(best.x-x)?ev:best,null);
 if(nearest&&Math.abs(nearest.x-x)<=15)return nearest.s;
 const points=[
  {beat:area.start,x:area.x1,boundary:true},
  ...onsets.map(ev=>({beat:ev.s,x:ev.x,boundary:false})),
  {beat:area.end,x:area.x2,boundary:true}
 ].sort((a,b)=>a.beat-b.beat||Number(a.boundary)-Number(b.boundary));
 const unique=[];
 points.forEach(point=>{
  const last=unique.at(-1);
  if(last&&Math.abs(point.beat-last.beat)<1e-6){
   if(last.boundary&&!point.boundary)unique[unique.length-1]=point;
  }else unique.push(point);
 });
 if(unique.length<2)return area.start;
 for(let i=0;i<unique.length-1;i++){
  const a=unique[i],b=unique[i+1];
  if(x<=b.x||i===unique.length-2){
   const ratio=Math.max(0,Math.min(1,(x-a.x)/Math.max(1e-6,b.x-a.x)));
   return a.beat+(b.beat-a.beat)*ratio;
  }
 }
 return area.end;
}
function previewEntryToken(type,area,point,event){
 if(type==='rest')return null;
 const inTab=area.showTab&&point.y>=area.tabTop-8&&point.y<=area.tabBottom+8;
 if(inTab){
  const str=Math.round((point.y-area.tabTop)/TAB_STEP)+1;
  if(str<1||str>6)return null;
  const fret=Math.max(0,Math.min(20,Math.round(Number($('entryFret').value)||0)));
  return {token:str+'.'+fret,destination:'tab',midi:STRINGS[str-1].midi+fret,str,fret};
 }
 if(!area.showStaff)return null;
 const step=Math.round((area.staffBottom-point.y)/STAFF_STEP);
 const midi=stepToMidi8vb(step)-capoSemi;
 if(midi<MIDI_MIN||midi>MIDI_MAX)return null;
 return {token:midiToName(midi),destination:'staff',midi};
}
function snappedPreviewBeat(area,x){
 const duration=Math.max(1e-6,currentDur);
 const maxStep=Math.floor((area.end-area.start-duration+1e-6)/duration);
 const step=Math.max(0,Math.min(Math.max(0,maxStep),Math.round((editorPreviewBeat(area,x)-area.start)/duration)));
 return area.start+step*duration;
}
function previewEventAtBeat(area,beat){
 return area.events.filter(ev=>ev.voice===1).find(ev=>beat>=ev.s-1e-6&&beat<ev.s+ev.d-1e-6)||null;
}
function previewPlacementTarget(area,point){
 const beat=snappedPreviewBeat(area,point.x),event=previewEventAtBeat(area,beat);
 if(!event)return null;
 const entry=previewEntryToken('note',area,point,event);
 return {beat,event,entry,canPlace:event.isRest&&!!entry&&beat+currentDur<=event.s+event.d+1e-6};
}
function previewXAtBeat(area,beat){
 const events=area.events.filter(ev=>ev.voice===1).sort((a,b)=>a.s-b.s);
 const exact=events.find(ev=>Math.abs(ev.s-beat)<1e-6);
 if(exact)return exact.x;
 const before=events.filter(ev=>ev.s<beat).at(-1),after=events.find(ev=>ev.s>beat);
 const b0=before?before.s:area.start,x0=before?before.x:area.x1;
 const b1=after?after.s:area.end,x1=after?after.x:area.x2;
 return x0+(x1-x0)*(beat-b0)/Math.max(1e-6,b1-b0);
}
function renderPreviewEntryGhost(){
 if(!previewGhostLayer)return;
 while(previewGhostLayer.firstChild)previewGhostLayer.removeChild(previewGhostLayer.firstChild);
 if(pendingPreviewPlacement!=='note'||ed.readOnly||!clickEditToggle.checked||!previewPointerClient)return;
 const point=editorPreviewPoint(previewPointerClient);
 const area=point&&editorPreviewHitAreas.find(a=>previewAreaContainsPoint(a,point));
 if(!area)return;
 const target=previewPlacementTarget(area,point);
 if(!target||!target.canPlace)return;
 const {event,entry,beat}=target;
 const x=previewXAtBeat(area,beat);
 if(area.showStaff){
  const tab=entry.destination==='tab'?{str:entry.str,fret:entry.fret}:midiToTab(entry.midi);
  if(tab){
   const pitch=midiToName(entry.midi);
   const ghost={midi:entry.midi,str:tab.str,fret:tab.fret,d:currentDur,arts:[]};
   if(pitch.includes('#'))ghost.accShow='#';
   else if(pitch.includes('b'))ghost.accShow='b';
   render8vaStaffGroup(previewGhostLayer,ghost,{
    x,staffTopY:area.staffTop,staffBottomY:area.staffBottom,stepY:STAFF_STEP,
    labelYOffset:24,showLabel:false,nameClass:'preview-entry',capoOffset:capoSemi
   });
  }
 }
 if(area.showTab){
  const tab=entry.destination==='tab'?{str:entry.str,fret:entry.fret}:midiToTab(entry.midi);
  if(tab){
   const y=area.tabTop+(tab.str-1)*TAB_STEP;
   mkEl('rect',{x:x-9,y:y-8,width:18,height:16,rx:4,class:'tab-bg'},previewGhostLayer);
   mkEl('text',{x,y:y+4,class:'tab-num'},previewGhostLayer).textContent=String(Math.max(0,tab.fret-capoSemi));
  }
 }
}
function selectPreviewNote(idx,layer){
 selectedEditorNoteIdx=idx;selectedPreviewBoundary=null;selectedPreviewMeterIdx=null;
 selectedSource=layer;
 const source=selectedPreviewToken();
 if(source)ed.setSelectionRange(source.start,source.end);
 const marks=source?.token.match(/@[xy]off[pm]\d+/g)||[];
 $('placementX').value=String(placementOffset(marks.map(s=>s.slice(1)),'x'));
 $('placementY').value=String(placementOffset(marks.map(s=>s.slice(1)),'y'));
 applyEditorSelectionGlow();
 setPreviewEditStatus(pendingPreviewPlacement==='note'
  ?'Note selected. Shift-click at another pitch or string to add a chord tone, or click a rest to keep placing notes.'
  :'Note selected. Choose a marking or duration in the toolbox.');
 try{
  const parsed=parse(ed.value,{strictMeasures:false});
  const note=idx>=0?parsed.notes[idx]:parsed.notes2[-idx-1];
  if(note&&!note.isRest)pluckMidi(note.midi+capoSemi);
 }catch(e){}
}
editorStaff.addEventListener('pointermove',e=>{
 previewPointerClient={clientX:e.clientX,clientY:e.clientY};
 renderPreviewEntryGhost();
});
editorStaff.addEventListener('pointerleave',()=>{
 previewPointerClient=null;renderPreviewEntryGhost();
});
function appendPreviewChord(sourceToken,event,entry){
 const marks=sourceToken.match(/@[A-Za-z0-9_]+/g)||[];
 let body=sourceToken.replace(/@[A-Za-z0-9_]+/g,'');
 const labelAt=body.indexOf('='),label=labelAt<0?'':body.slice(labelAt);
 if(labelAt>=0)body=body.slice(0,labelAt);
 const duration=body.match(/:([\d.]+(?:\/[\d.]+)?)$/),dur=duration?duration[0]:'';
 if(duration)body=body.slice(0,-dur.length);
 const components=body.startsWith('(')?body.slice(1,-1).split(',').map(s=>s.trim()):[body];
 const heads=event.chord||[event];
 if(heads.some(h=>entry.midi===h.midi||entry.str&&entry.str===h.str))return null;
 if(heads.length>=6)return null;
 let component=entry.token;
 if(entry.destination==='staff'){
  const used=new Set(heads.map(h=>h.str));
  const candidates=[];
  for(let str=1;str<=6;str++){
   const fret=entry.midi-STRINGS[str-1].midi;
   if(!used.has(str)&&fret>=0&&fret<=20)candidates.push({str,fret});
  }
  candidates.sort((a,b)=>a.fret-b.fret||a.str-b.str);
  if(!candidates.length)return null;
  component=candidates[0].str+'.'+candidates[0].fret;
 }
 return '('+components.concat(component).join(',')+')'+dur+label+marks.join('');
}
function insertAtPreviewPoint(area,point,type,targetEventIdx=null){
 selectedPreviewMeterIdx=area.measureIndex;selectedPreviewBoundary=null;
 const parsed=parse(ed.value,{strictMeasures:false});
 const measureEvents=parsed.notes.map((ev,idx)=>Object.assign({},ev,{idx,voice:1}))
  .filter(ev=>ev.at>=area.start-1e-6&&ev.at<area.end-1e-6);
 if(!measureEvents.length){setPreviewEditStatus('This measure has no editable note position.');return}
 const beat=snappedPreviewBeat(area,point.x);
 const event=targetEventIdx===null
  ?measureEvents.find(ev=>beat>=ev.at-1e-6&&beat<ev.at+ev.d-1e-6)
  :measureEvents.find(ev=>ev.idx===targetEventIdx);
 if(!event){setPreviewEditStatus('Could not find a score position at that beat.');return}
 const source=sourceNoteLocations()[1][event.idx];
 if(!source){setPreviewEditStatus('Could not map this preview position to score text.');return}
 if(type==='rest'){
  if(event.isRest){setPreviewEditStatus('That position is already a rest.');return}
  const marks=source.token.match(/@[A-Za-z0-9_]+/g)||[];
  const replacement='r:'+fmtDur(event.d)+marks.join('');
  ed.setRangeText(replacement,source.start,source.end,'select');
  selectedEditorNoteIdx=event.idx;selectedSource='staff';
  validateEditorLive({syncDraftScore:false});
  setPreviewEditStatus('Rest inserted at the selected note position.');
  return;
 }
 const entry=previewEntryToken(type,area,point,event);
 if(!entry){setPreviewEditStatus('Click a valid staff pitch or TAB string inside the guitar range.');return}
 if(event.isRest){
  if(beat<event.at-1e-6||beat+currentDur>event.at+event.d+1e-6){
   setPreviewEditStatus('The selected note does not fit in the remaining rest at this position.');
   return;
  }
  const relative=beat-event.at;
  const before=relative,after=event.d-before-currentDur;
  const marks=source.token.match(/@[A-Za-z0-9_]+/g)||[];
  const note=entry.token+(currentDur===1?'':':'+fmtDur(currentDur))+marks.join('');
  const parts=[];
  if(before>1e-6)parts.push('r:'+fmtDur(before));
  parts.push(note);
  if(after>1e-6)parts.push('r:'+fmtDur(after));
  ed.setRangeText(parts.join(' '),source.start,source.end,'select');
  selectedEditorNoteIdx=event.idx+(before>1e-6?1:0);
  selectedSource=entry.destination;
  validateEditorLive({syncDraftScore:false});
  setPreviewEditStatus('Note placed. Hover over another rest to continue placing notes; press Escape to exit.');
  return;
 }
 if(type!=='chord'){
  setPreviewEditStatus('That beat already has a note. Click it to select it or Shift-click to add a chord tone.');
  return;
 }
 const replacement=appendPreviewChord(source.token,event,entry);
 if(!replacement){setPreviewEditStatus('Choose a different pitch or string with an available guitar string for the chord tone.');return}
 ed.setRangeText(replacement,source.start,source.end,'select');
 selectedEditorNoteIdx=event.idx;selectedSource=entry.destination;
 validateEditorLive({syncDraftScore:false});
 setPreviewEditStatus('Note added to the selected chord.');
}

document.addEventListener('keydown',e=>{
 if(ed.readOnly||!clickEditToggle.checked)return;
 if(e.key==='Escape'){
  if(pendingPreviewPlacement==='note'){
   e.preventDefault();setPendingPreviewPlacement(null);setPreviewEditStatus('Note placement stopped.');
   return;
  }
  if(selectedEditorNoteIdx!==null){
   e.preventDefault();selectedEditorNoteIdx=null;selectedSource=null;selectedPreviewMeterIdx=null;selectedPreviewBoundary=null;
   applyEditorSelectionGlow();
  }
  return;
 }
 const tag=(document.activeElement&&document.activeElement.tagName)||'';
 if(tag==='TEXTAREA'||tag==='INPUT'||tag==='SELECT')return;
 if(selectedEditorNoteIdx===null)return;
 if(e.key==='ArrowUp'){e.preventDefault();adjustSelectedNote(1)}
 else if(e.key==='ArrowDown'){e.preventDefault();adjustSelectedNote(-1)}
});

let edFormatTimer=0;
ed.addEventListener('input',()=>{
 if(ed.readOnly)return;
 captureEditHistory();
 selectedEditorNoteIdx=null;selectedSource=null;selectedPreviewMeterIdx=null;selectedPreviewBoundary=null;
 setPendingPreviewPlacement(null);applyEditorSelectionGlow();
 clearTimeout(edFormatTimer);
 edFormatTimer=setTimeout(()=>{
  validateEditorLive({syncDraftScore:false});
  syncMeterAtCursor();
 },120);
});
// A manual text selection takes precedence over a previous preview selection.
ed.addEventListener('pointerdown',()=>{
 if(selectedEditorNoteIdx!==null){
  selectedEditorNoteIdx=null;selectedSource=null;selectedPreviewMeterIdx=null;selectedPreviewBoundary=null;applyEditorSelectionGlow();
 }
});

/* =====================  PLAYBACK ENGINE: repeats, endings, jumps, fermata, rit./accel.  ===================== */
let SEG=[],PLAYTOTAL=0,HAS_V2=false,POLYPHONIC=false,KEYSIG=0;
function linkVoices(list){
 const last={};
 list.forEach(e=>{e.nextEv=null;const v=e.voice||1;if(last[v])last[v].nextEv=e;last[v]=e});
}
function marksFromEvents(list,bar,meters=[]){
 const M={bar,rs:[],re:[],v1:[],v2:[],barlines:[],segno:null,coda:null,dc:[],ds:[],fine:[],tocoda:[]};
 const ms=x=>meters.length?meterAtBeat(meters,x).start:Math.floor(x/bar+1e-6)*bar;
 const after=x=>{const m=meters.length?meterAtBeat(meters,x):null;return m?m.start+m.length:ms(x)+bar};
 list.forEach(e=>(e.arts||[]).forEach(a=>{
  if(BARLINE_ARTS[a])M.barlines.push({pos:after(e.s),type:BARLINE_ARTS[a]});
  else if(a==='rs')M.rs.push(ms(e.s));
  else if(a==='re')M.re.push(after(e.s));
  else if(a==='v1')M.v1.push(ms(e.s));
  else if(a==='v2')M.v2.push(ms(e.s));
  else if(a==='segno')M.segno=ms(e.s);
  else if(a==='coda')M.coda=ms(e.s);
  else if(a==='DC'||a==='dcfine')M.dc.push(after(e.s));
  else if(a==='DS'||a==='dscoda')M.ds.push(after(e.s));
  else if(a==='fine')M.fine.push(after(e.s));
  else if(a==='tocoda')M.tocoda.push(after(e.s));
 }));
 ['rs','re','v1','v2','dc','ds','fine','tocoda'].forEach(k=>M[k]=[...new Set(M[k].map(x=>Math.round(x*1e4)/1e4))].sort((a,b)=>a-b));
 return M;
}
function barlineAt(marks,pos,end){
 const near=p=>Math.abs(p-pos)<1e-4;
 const explicit=marks.barlines.find(b=>near(b.pos));
 if(explicit)return explicit.type;
 if(near(end)&&!marks.re.some(near))return 'final';
 return null;
}
function playRanges(M,end,bar,meters=[]){
 const has=(arr,x)=>arr.some(v=>Math.abs(v-x)<1e-4);
 const ranges=[];let pos=0,start=0,jumped=false,second=false,codaDone=false,guard=0;const used=new Set();
 const flush=to=>{if(to>start+1e-6)ranges.push([start,to])};
 while(pos<end-1e-6&&guard++<600){
  if(!jumped&&second&&has(M.v1,pos)){
   const nxt=M.v2.find(v=>v>pos+1e-6);
   if(nxt!==undefined){flush(pos);pos=nxt;start=pos;second=false;continue}
  }
  const meter=meters.length?meterAtBeat(meters,pos):null;
  const b=Math.min(end,meter?meter.start+meter.length:pos+bar);
  if(jumped&&has(M.fine,b)){flush(b);start=end;pos=end;break}
  if(jumped&&!codaDone&&M.coda!==null&&has(M.tocoda,b)){flush(b);pos=M.coda;start=pos;codaDone=true;continue}
  if(!jumped&&has(M.re,b)){
   if(!used.has(b)){
    used.add(b);flush(b);
    const rsList=M.rs.filter(v=>v<=pos+1e-6);
    pos=rsList.length?rsList[rsList.length-1]:0;start=pos;second=true;continue;
   }else second=false;
  }
  if(!jumped&&has(M.dc,b)){flush(b);jumped=true;pos=0;start=0;continue}
  if(!jumped&&M.segno!==null&&has(M.ds,b)){flush(b);jumped=true;pos=M.segno;start=pos;continue}
  pos=b;
 }
 flush(end);
 return ranges;
}
function buildPlayback(){
 const bar=BAR,all=EV;
 const M=marksFromEvents(all,bar,SCORE_METERS);
 const ranges=playRanges(M,END,bar,SCORE_METERS);
 PLAY_EV=[];SEG=[];let base=0;
 const rits=all.filter(e=>e.arts&&(e.arts.includes('rit')||e.arts.includes('accel'))).sort((a,b)=>a.s-b.s);
 const atempos=all.filter(e=>e.arts&&e.arts.includes('atempo')).map(e=>e.s);
 const tempoChanges=all.flatMap(e=>(e.arts||[]).flatMap(a=>{
  if(a==='atempo')return [{s:e.s,bpm:null}];
  if(!a.startsWith('tempo_'))return [];
  const word=TEMPO_WORDS.find(w=>w[0]===a.slice(6));
  return word?[{s:e.s,bpm:word[1]}]:[];
 })).sort((a,b)=>a.s-b.s);
 const tempoFactor=v=>{
  let f=1;
  for(const change of tempoChanges){
   if(change.s>v+1e-9)break;
   f=change.bpm?bpm/change.bpm:1;
  }
  for(const r of rits){
   if(r.s>v+1e-9)break;
   const stop=atempos.find(x=>x>r.s+1e-9);
   if(stop!==undefined&&v>=stop-1e-9)continue;
   const target=r.arts.includes('rit')?1.6:.72,prog=Math.min(1,(v-r.s)/(bar*2));
   f*=1+(target-1)*prog;
  }
  return f;
 };
 const lastSame={};
 ranges.forEach(([from,to])=>{
  const inR=all.filter(e=>e.s>=from-1e-6&&e.s<to-1e-6);
  const pts=new Set([from,to]);
  inR.forEach(e=>{pts.add(e.s);if(e.s+e.d<to-1e-6)pts.add(e.s+e.d)});
  const P=[...pts].sort((a,b)=>a-b);
  const mine=[];
  for(let i=0;i<P.length-1;i++){
   const b0=P[i],b1=P[i+1];if(b1-b0<1e-7)continue;
   const mid=(b0+b1)/2;
   let f=tempoFactor(mid);
   if(inR.some(e=>e.arts&&e.arts.includes('ferm')&&e.s<=mid&&mid<e.s+e.d))f*=2;
   const g={v0:b0,v1:b1,p0:base,p1:base+(b1-b0)*f};
   SEG.push(g);mine.push(g);base=g.p1;
  }
  const pAt=v=>{
   for(const g of mine)if(v<=g.v1+1e-9&&v>=g.v0-1e-9)return g.p0+(v-g.v0)/((g.v1-g.v0)||1)*(g.p1-g.p0);
   return mine.length?mine[mine.length-1].p1:0;
  };
  inR.slice().sort((a,b)=>a.s-b.s||(a.voice||1)-(b.voice||1)).forEach(e=>{
   const ps=pAt(e.s),pe=pAt(Math.min(e.s+e.d,to));
   const w=Object.assign({},e,{ref:e,vs:e.s,s:ps,pd:pe-ps,prev:lastSame[e.voice||1]||null});
   lastSame[e.voice||1]=w;
   if(!e.isRest)PLAY_EV.push(w);
  });
 });
 PLAYTOTAL=base;
 PLAY_EV.sort((a,b)=>a.s-b.s||(a.voice||1)-(b.voice||1));
 // dynamics + hairpins -> per-note volume multiplier
 let level=1;
 for(let i=0;i<PLAY_EV.length;i++){
  const w=PLAY_EV[i],arts=w.arts||[];
  if(w.hpTarget!==undefined)level=w.hpTarget;
  arts.forEach(a=>{if(DYN_MULT[a])level=DYN_MULT[a]});
  w.vm=(w.vmHair!==undefined)?w.vmHair:level;
  if(arts.includes('cresc')||arts.includes('dim')){
   const up=arts.includes('cresc'),tgtDefault=level*(up?1.5:.65);
   let endIdx=PLAY_EV.length-1,target=tgtDefault;
   for(let j=i+1;j<PLAY_EV.length;j++){
    const aj=PLAY_EV[j].arts||[];
    if(aj.includes('hend')){endIdx=j;target=tgtDefault;break}
    const dm=aj.find(x=>DYN_MULT[x]);
    if(dm){endIdx=j;target=DYN_MULT[dm];break}
    if(aj.includes('cresc')||aj.includes('dim')){endIdx=j;target=tgtDefault;break}
   }
   const t0=w.s,t1=PLAY_EV[endIdx].s,start=level;
   for(let k=i;k<=endIdx;k++)PLAY_EV[k].vmHair=start+(target-start)*((PLAY_EV[k].s-t0)/Math.max(1e-6,t1-t0));
   PLAY_EV[endIdx].hpTarget=target;
   w.vm=start;
  }
 }
}
function visualOf(tp){
 if(tp<=0||!SEG.length)return tp;
 for(let i=0;i<SEG.length;i++){const g=SEG[i];if(tp<g.p1-1e-9)return g.v0+(tp-g.p0)/((g.p1-g.p0)||1)*(g.v1-g.v0)}
 return END+(tp-PLAYTOTAL);
}
function playOf(v){
 if(v<=0||!SEG.length)return v;
 for(let i=0;i<SEG.length;i++){const g=SEG[i];if(v>=g.v0-1e-9&&v<g.v1-1e-9)return g.p0+(v-g.v0)/((g.v1-g.v0)||1)*(g.p1-g.p0)}
 return PLAYTOTAL+(v-END);
}

function loadSong(k){
 stop();cur=k;const S=getSong(k);
 $('scanDraftInfo').hidden=!String(k||'').startsWith('review_');
 playbackRow=0;paperPage=0;
 TS=S.time;BAR=TS[0]*4/TS[1];COUNT=BAR;$('ts').value=TS[0]+'/'+TS[1];
 SCORE_METERS=S.meters||[];
 if(S.bpm){bpm=S.bpm;updateTempoUI()}
 syncKeySel(S);KEYSIG=S.key||0;SPELL=S.keyName?(KEYSIG<0?'flat':'sharp'):'default';
 let s=0;EV=[];
 S.notes.forEach(n=>{const at=n.at??s;EV.push(Object.assign({},n,{s:at,voice:1}));s=at+n.d});
 const end1=s;let s2=0;const ev2=[];
 (S.notes2||[]).forEach(n=>{const at=n.at??s2;ev2.push(Object.assign({},n,{s:at,voice:2}));s2=at+n.d});
 EV=EV.concat(ev2);HAS_V2=ev2.length>0;POLYPHONIC=!!S.polyphonic;
 $('duetPlaybackInfo').hidden=!HAS_V2||POLYPHONIC;
 END=Math.max(end1,s2);
 linkVoices(EV);
 buildPlayback();
 buildScore();
 t=-COUNT;fired=-1;nextI=0;lastTick=-99;lastMetroBeat=-999;lastRenderFired=-2;lastRenderNextI=-2;lastRenderPlaying=false;
 $('draftBadge').classList.toggle('hidden',!(k==='draft'&&DRAFT));
 $('del').disabled=!!edMode||!(edKey&&LIB[edKey]);
 $('play').disabled=!k;$('restart').disabled=!k;
 setStatus(k?'Press Play for a count-in.':'Create a song to begin.');render();
}

function toTextRaw(k){
 if(!k)return '';
 if(k&&LIB[k])return formatMeasuresInText(LIB[k]);
 if(k&&k.startsWith('u:')&&USER[k.slice(2)])return formatMeasuresInText(USER[k.slice(2)].text);
 const S=getSong(k),b=S.time[0]*4/S.time[1];
 const bars=[];let curBar=[],curBeats=0;
 S.notes.forEach(n=>{
  const arts=(n.arts||[]).map(a=>'@'+a).join('');
  const tok=n.isRest?('r'+(n.d!==1?':'+fmtDur(n.d):'')+arts):`${n.str}.${n.fret}`+(n.d!==1?':'+fmtDur(n.d):'')+arts;
  if(curBeats+n.d>b+1e-6&&curBar.length){bars.push(curBar);curBar=[];curBeats=0}
  curBar.push(tok);curBeats+=n.d;
  if(Math.abs(curBeats-b)<=1e-6){bars.push(curBar);curBar=[];curBeats=0}
 });
 if(curBar.length)bars.push(curBar);
 return `title: ${S.title}\ntime: ${S.time[0]}/${S.time[1]}\ntempo: ${S.bpm||bpm}\n\n`+bars.map((tks,i)=>`[${i+1}] ${tks.join(' ')} |`).join('\n')+'\n';
}

function toText(k){return normalizeTextToApp(toTextRaw(k))}

function fillSongs(sel){
 const selEl=$('song');selEl.textContent='';
 const add=(v,label,parent=selEl)=>{const o=document.createElement('option');o.value=v;o.textContent=label;parent.appendChild(o)};
 const keys=Object.keys(LIB);
 keys.filter(k=>!k.startsWith('review_')).forEach(k=>{try{add(k,parse(LIB[k],{strictMeasures:false}).title)}catch(e){}});
 const drafts=keys.filter(k=>k.startsWith('review_'));
 if(drafts.length){
  const group=document.createElement('optgroup');group.label='Scan drafts · review required';selEl.appendChild(group);
  drafts.forEach(k=>{try{add(k,parse(LIB[k],{strictMeasures:false}).title,group)}catch(e){}});
 }
 Object.keys(USER).forEach(k=>{try{add('u:'+k,'★ '+USER[k].title)}catch(e){}});
 if(!selEl.options.length){add('','No saved songs');selEl.options[0].disabled=true}
 selEl.value=sel;if(sel==='draft')selEl.selectedIndex=-1;
}

function setEditorEditable(on){
 const wasReadOnly=ed.readOnly;
 ed.readOnly=!on;
 if(on&&wasReadOnly)resetEditHistory();
 if(!on)updateHistoryButtons();
 if(!on){
  clickEditToggle.checked=false;selectedEditorNoteIdx=null;selectedSource=null;edMode=null;
  selectedPreviewMeterIdx=null;selectedPreviewBoundary=null;setPendingPreviewPlacement(null);
 }
 clickEditToggle.disabled=!on;
 capoPick.disabled=!on;
 $('editHint').classList.toggle('hidden',!on);
 $('editSong').disabled=on||!edKey;$('newSong').disabled=on;$('doneEdit').classList.toggle('hidden',!on);
 $('del').disabled=on||!(edKey&&LIB[edKey]);
 $('editSong').classList.toggle('active-mode',edMode==='edit');
 $('newSong').classList.toggle('active-mode',edMode==='new');
 ['apply','save','dl','rest','ts','entryString','entryFret','insertNote','insertMeasure'].forEach(id=>$(id).disabled=!on);
 document.querySelectorAll('[data-dur]').forEach(b=>b.disabled=!on);
 document.querySelectorAll('[data-ins],.ins-sel,.tempo-word,#keySel,#addV2,#graceBtn').forEach(b=>b.disabled=!on);
 edTempo.disabled=!on;
 syncDisplayOptions();
}

function showEmptyLibrary(){
 edKey=null;edReturnKey=null;DRAFT=null;fillSongs(null);loadSong(null);
 ed.value='';edBase='';setEditorEditable(false);validateEditorLive({syncDraftScore:false});
 err.textContent='Create a new song to start editing.';
}
function beginNewSong(){
 edReturnKey=edKey;edKey=null;edMode='new';DRAFT=null;selectedEditorNoteIdx=null;selectedSource=null;
 selectedPreviewMeterIdx=null;selectedPreviewBoundary=null;setPendingPreviewPlacement(null);
 const [n,d]=$('ts').value.split('/').map(Number),beats=n*4/d;
 ed.value=setHeaderIn(`title: Untitled study\ntime: ${n}/${d}\ntempo: ${bpm}\n\n[1] r:${fmtDur(beats)} |\n`,'tuning',TUNING_ID==='standard'?null:TUNING_ID);
 setEditorEditable(true);clickEditToggle.checked=true;
 apply();edBase=ed.value;ed.focus();
 const restAt=ed.value.indexOf('r:',ed.value.indexOf('[1]'));
 if(restAt>=0)ed.setSelectionRange(restAt,restAt+('r:'+fmtDur(beats)).length);
}
// Insert at the score cursor. A selected rest can be filled by a shorter note.
function insertScoreToken(token,replaceRest=false){
 if(ed.readOnly)return;
 const preview=selectedPreviewToken();
 if(preview){
  const rest=preview.token.match(/^r(?::([\d.]+(?:\/[\d.]+)?))?(?:@[\w]+)*$/i);
  if(replaceRest&&rest){
   const remaining=parseDur(rest[1]||'1')-currentDur;
   if(remaining>=-1e-6){
    const tail=remaining>1e-6?' r'+(Math.abs(remaining-1)<1e-6?'':':'+fmtDur(remaining)):'';
    ed.setRangeText(token+tail,preview.start,preview.end,'select');
    ed.setSelectionRange(preview.start,preview.start+token.length);
    validateEditorLive({syncDraftScore:false});return;
   }
  }
  const suffix=ed.value[preview.end]&&!/\s/.test(ed.value[preview.end])?' ':'';
  ed.setRangeText(' '+token+suffix,preview.end,preview.end,'end');
  selectedEditorNoteIdx+=selectedEditorNoteIdx>=0?1:-1;
  ed.setSelectionRange(preview.end+1,preview.end+1+token.length);
  validateEditorLive({syncDraftScore:false});return;
 }
 let a=ed.selectionStart,b=ed.selectionEnd,txt=ed.value;
 let lineStart=txt.lastIndexOf('\n',a-1)+1,lineEnd=txt.indexOf('\n',a);
 if(lineEnd<0)lineEnd=txt.length;
 if(!/^\s*(?:\[\d|v[12]\s*:)/i.test(txt.slice(lineStart,lineEnd))){
  const lines=[...txt.matchAll(/^\s*\[\d+[^\n]*$/gm)];
  if(!lines.length){err.textContent='Add a measure before inserting notation.';return}
  const last=lines[lines.length-1];lineStart=last.index;lineEnd=last.index+last[0].length;a=b=lineEnd;
 }
 if(a===b){
  const trailing=txt.slice(lineStart,a).match(/\|\s*$/);
  if(trailing){a=b=lineStart+trailing.index;while(a>lineStart&&/\s/.test(txt[a-1]))a--;b=a}
  const left=txt.slice(lineStart,a).match(/[^\s|\[\]]+$/);
  const right=txt.slice(a,lineEnd).match(/^[^\s|\[\]]+/);
  if(left||right){a-=left?left[0].length:0;b+=(right?right[0].length:0)}
 }
 const selected=txt.slice(a,b);
 const rm=selected.match(/^r(?::([\d.]+(?:\/[\d.]+)?))?(?:@[\w]+)*$/i);
 if(replaceRest&&rm){
  const remaining=parseDur(rm[1]||'1')-currentDur;
  if(remaining>=-1e-6){
   const replacement=token+(remaining>1e-6?' r'+(Math.abs(remaining-1)<1e-6?'':':'+fmtDur(remaining)):'');
   ed.setRangeText(replacement,a,b,'end');ed.focus();validateEditorLive({syncDraftScore:false});return;
  }
 }
 // When the caret is on an existing token, insert after it.
 if(a!==b&&ed.selectionStart===ed.selectionEnd){a=b}
 const before=a>0&&!/[\s|]$/.test(txt.slice(0,a))?' ':'';
 const after=b<txt.length&&!/^\s/.test(txt.slice(b))?' ':'';
 ed.setRangeText(before+token+after,a,b,'end');ed.focus();validateEditorLive({syncDraftScore:false});
}

function persist(){}
function apply(){
 const formatted=formatMeasuresInText(ed.value);
 if(formatted!==ed.value)ed.value=formatted;
 err.style.color='#c0392b';
 err.textContent='';
 try{
  DRAFT=parse(ed.value,{strictMeasures:true});
 }catch(e){
  validateEditorLive({syncDraftScore:false});
  err.textContent=e.message;
  renderEditorStaff();
  return false;
 }
 fillSongs('draft');
 loadSong('draft');
 validateEditorLive({syncDraftScore:false});
 return true;
}

document.querySelectorAll('[data-dur]').forEach(btn=>{
 btn.onclick=()=>{
  if(ed.readOnly)return;
  setDuration(btn.getAttribute('data-dur'));
  if(clickEditToggle.checked){
   if(pendingPreviewPlacement==='note'){renderPreviewEntryGhost();return}
   if(pendingPreviewPlacement==='rest'){setPendingPreviewPlacement('note');return}
   const selected=selectedPreviewToken();
   if(selected&&!/^r(?:$|:|@)/i.test(selected.token)&&
      editSelectedPreviewToken(token=>changeNoteDuration(token,currentDur)))return;
   setPendingPreviewPlacement('note');
   return;
  }
  if(editSelectedPreviewToken(token=>changeNoteDuration(token,currentDur)))return;
  const a=ed.selectionStart,b=ed.selectionEnd,token=ed.value.slice(a,b);
  if(a!==b&&/^(?:r|[1-6]\.\d{1,2}|[A-G][#b]?-?\d)(?::[\d.]+(?:\/[\d.]+)?)?(?:@[\w]+)*$/i.test(token)){
   const next=token.replace(/^(r|[1-6]\.\d{1,2}|[A-G][#b]?-?\d)(?::[\d.]+(?:\/[\d.]+)?)?/i,
    (_,head)=>head+(currentDur===1?'':':'+fmtDur(currentDur)));
   ed.setRangeText(next,a,b,'select');validateEditorLive({syncDraftScore:false});
   return;
  }
 };
});
document.querySelectorAll('[data-preview-mode]').forEach(btn=>{
 btn.onclick=()=>{
  previewMode=btn.getAttribute('data-preview-mode');
  document.querySelectorAll('[data-preview-mode]').forEach(b=>b.classList.toggle('active',b===btn));
  renderEditorStaff();
 };
});
function selectEventAtPreviewBoundary(mark){
 if(selectedPreviewBoundary===null)return false;
 const parsed=parse(ed.value,{strictMeasures:false});
 const events=parsed.notes.map((note,idx)=>({note,idx,start:note.at??0,end:(note.at??0)+note.d}));
 if(!events.length)return false;
 const atStart=/^@(?:rs|v1|v2)$/.test(mark);
 let event=atStart
  ?events.find(ev=>ev.start>=selectedPreviewBoundary-1e-6)
  :events.filter(ev=>ev.end<=selectedPreviewBoundary+1e-6).at(-1);
 if(!event)event=events.reduce((a,b)=>Math.abs(b.start-selectedPreviewBoundary)<Math.abs(a.start-selectedPreviewBoundary)?b:a);
 selectedEditorNoteIdx=event.idx;selectedSource='staff';selectedPreviewBoundary=null;
 const source=selectedPreviewToken();
 if(source)ed.setSelectionRange(source.start,source.end);
 applyEditorSelectionGlow();
 setPreviewEditStatus('Measure boundary selected. Choose a barline, repeat, or ending symbol in the toolbox.');
 return !!source;
}
document.querySelectorAll('[data-ins]').forEach(btn=>{
 btn.onclick=()=>{
  if(ed.readOnly)return;
  const ins=btn.getAttribute('data-ins');
  if(selectedPreviewBoundary!==null&&!selectEventAtPreviewBoundary(ins)){
   setPreviewEditStatus('Select a note in the target measure before adding this symbol.');
   return;
  }
  if(editSelectedPreviewToken(token=>toggleNoteMark(token,ins))){
   setPreviewEditStatus('Marking updated on the selected note.');
   return;
  }
  const pos=ed.selectionEnd,head=ed.value.slice(0,pos);
  const matches=[...head.matchAll(/(?:^|[\s|])((?:[1-6]\.\d{1,2}|[A-G][#b]?-?\d|\([^)]*\))(?::[\d.]+(?:\/[\d.]+)?)?(?:@[\w]+)*)/g)];
  const last=matches[matches.length-1];
  if(!last||!/^\s*(?:\[\d|v[12]\s*:)/m.test(head)){err.textContent='Place the cursor on or after a note to add a marking.';return}
  const end=last.index+last[0].length;
  ed.setRangeText(ins,end,end,'end');
  validateEditorLive({syncDraftScore:false});
 };
});
$('insertNote').onclick=()=>{
 if(ed.readOnly)return;
 if(clickEditToggle.checked){
  setPendingPreviewPlacement(pendingPreviewPlacement==='note'?null:'note');
  return;
 }
 const fret=Math.max(0,Math.min(20,Math.round(Number($('entryFret').value)||0)));
 $('entryFret').value=String(fret);
 const token=$('entryString').value+'.'+fret+(currentDur===1?'':':'+fmtDur(currentDur));
 insertScoreToken(token,true);
};
$('insertMeasure').onclick=()=>{
 if(ed.readOnly)return;
 const [n,d]=$('ts').value.split('/').map(Number),beats=n*4/d;
 const count=Math.max(0,...[...ed.value.matchAll(/^\s*\[(\d+)/gm)].map(m=>+m[1]));
 const measure='['+(count+1)+'] r'+(beats===1?'':':'+fmtDur(beats))+' |\n';
 const split=ed.value.search(/^\s*v2\s*:/im);
 if(split<0)ed.value=ed.value.replace(/\s*$/,'\n')+measure;
 else ed.value=ed.value.slice(0,split).replace(/\s*$/,'\n')+measure+'v2:\n'+
  ed.value.slice(split).replace(/^\s*v2\s*:\s*/i,'').replace(/\s*$/,'\n')+measure;
 ed.focus();ed.setSelectionRange(ed.value.length,ed.value.length);validateEditorLive({syncDraftScore:false});
};

/* ---- barré fret selector + text/navigation selects ---- */
(function(){
 const fret=$('barreFret'),full=$('barFull'),half=$('barHalf');
 const upd=()=>{
  const r=fret.value;
  full.setAttribute('data-ins','@C'+r);half.setAttribute('data-ins','@hC'+r);
  full.title=full.title.replace(/fret [IVX]+/,'fret '+r).replace(/\(inserts [^)]*\)/,'(inserts @C'+r+')');
  half.title=half.title.replace(/fret [IVX]+/,'fret '+r).replace(/\(inserts [^)]*\)/,'(inserts @hC'+r+')');
  full.setAttribute('aria-label',full.title);half.setAttribute('aria-label',half.title);
  full.querySelector('.bar-roman').textContent=r;half.querySelector('.bar-roman2').textContent=r;
 };
 fret.addEventListener('change',upd);upd();
 document.querySelectorAll('.txt-sel').forEach(sel=>sel.addEventListener('change',()=>{
  const v=sel.value;sel.value='';
  if(!v||ed.readOnly)return;
  if(editSelectedPreviewToken(token=>toggleNoteMark(token,'@'+v)))return;
  ed.setRangeText('@'+v,ed.selectionStart,ed.selectionEnd,'end');
  validateEditorLive({syncDraftScore:false});
 }));
})();
$('play').onclick=()=>{if(playing){stop();setStatus('Paused.')}else start()};
function selectPlaybackRow(delta){
 const count=scoreLayout.rows.length;
 const row=Math.max(0,Math.min(count-1,playbackRow+delta));
 stop();seekScoreToBeat(scoreLayout.rows[row].start);setStatus('Row '+(row+1)+'. Press Play to start here.');
}
$('prevPlaybackRow').onclick=()=>selectPlaybackRow(-1);
$('nextPlaybackRow').onclick=()=>selectPlaybackRow(1);
$('prevPaperPage').onclick=()=>{paperPage--;renderEditorStaff();$('paperViewport').scrollTop=0};
$('nextPaperPage').onclick=()=>{paperPage++;renderEditorStaff();$('paperViewport').scrollTop=0};
$('paperZoom').onchange=()=>{
 renderEditorStaff();
 $('paperViewport').scrollTop=0;$('paperViewport').scrollLeft=0;
};
$('printScoreBtn').onclick=async()=>{
 if(document.fonts?.ready)await document.fonts.ready;
 const savedPage=paperPage,viewport=$('paperViewport'),savedScroll=viewport.scrollTop;
 const pages=document.createElement('div');pages.id='printScore';
 try{
  renderEditorStaff();
  const count=paperPageCount;
  for(let p=0;p<count;p++){
   paperPage=p;renderEditorStaff();
   const page=editorStaff.cloneNode(true);page.removeAttribute('style');
   pages.appendChild(page);
  }
 }finally{
  paperPage=savedPage;renderEditorStaff();viewport.scrollTop=savedScroll;
 }
 document.body.appendChild(pages);document.body.classList.add('printing-score');
 const cleanup=()=>{pages.remove();document.body.classList.remove('printing-score');window.removeEventListener('afterprint',cleanup)};
 window.addEventListener('afterprint',cleanup);
 try{window.print()}catch(e){cleanup();throw e}
};
if(typeof ResizeObserver!=='undefined'){
 new ResizeObserver(()=>{
  if(paperLayout)updatePaperViewport(paperLayout.w,paperLayout.h,paperLayout.initialH);
 }).observe($('paperViewport'));
}
$('restart').onclick=()=>{const was=playing;stop();playbackRow=0;t=-COUNT;fired=-1;nextI=0;lastTick=-99;lastMetroBeat=-999;render();if(was)start()};
$('bpm').oninput=e=>{bpm=+e.target.value;updateTempoUI();syncDisplayOptions()};
edTempo.oninput=e=>{bpm=+e.target.value;updateTempoUI();syncDisplayOptions()};
edTempo.onchange=()=>{if(ed.readOnly)return;ed.value=setHeaderIn(ed.value,'tempo',String(bpm));validateEditorLive({syncDraftScore:false})};
staff8vbToggle.onchange=syncDisplayOptions;tabStaff.onchange=syncDisplayOptions;showNoteNames.onchange=syncDisplayOptions;edFullStaff.onchange=()=>validateEditorLive({syncDraftScore:false});pageStaffMode.onchange=render;
$('playAnimation').onchange=e=>{pageStaffMode.checked=e.target.value==='head';render()};
clickEditToggle.onchange=()=>{
 if(!clickEditToggle.checked){
  selectedEditorNoteIdx=null;selectedSource=null;selectedPreviewMeterIdx=null;selectedPreviewBoundary=null;
  setPendingPreviewPlacement(null);
 }
 syncDisplayOptions();
};
capoPick.onchange=()=>{capoSemi=+(capoPick.value||0);buildScore();renderEditorStaff()};
$('song').onchange=e=>{const k=e.target.value;if(!k)return;edKey=k;loadSong(k);ed.value=toText(k);edBase=ed.value;selectedEditorNoteIdx=null;selectedSource=null;setEditorEditable(false);validateEditorLive({syncDraftScore:false})};
$('newSong').onclick=beginNewSong;
$('editSong').onclick=()=>{edReturnKey=edKey;edMode='edit';ed.value=formatMeasuresInText(ed.value);setEditorEditable(true);clickEditToggle.checked=true;ed.focus();validateEditorLive({syncDraftScore:false})};
$('doneEdit').onclick=()=>{
 const k=edKey||edReturnKey;DRAFT=null;
 if(!k||!LIB[k]){showEmptyLibrary();return}
 edKey=k;fillSongs(k);loadSong(k);ed.value=toText(k);selectedEditorNoteIdx=null;selectedSource=null;setEditorEditable(false);validateEditorLive({syncDraftScore:false});
};
$('apply').onclick=()=>{if(!ed.readOnly)apply()};
$('rest').onclick=()=>{
 if(ed.readOnly)return;
 if(clickEditToggle.checked){
  setPendingPreviewPlacement(pendingPreviewPlacement==='rest'?null:'rest');
  return;
 }
 const d=currentDur;insertScoreToken('r'+(d===1?'':':'+fmtDur(d)),true)
};
// Locate measures in the source without changing the text or the cursor.
function textMeasureLocations(text){
 const result={1:[],2:[]};let voice=1,block=null,offset=0;
 const finish=()=>{if(block){result[voice].push(block);block=null}};
 for(const raw of String(text).split('\n')){
  if(!raw.trim()||raw.trimStart().startsWith('#')){offset+=raw.length+1;continue}
  const vm=raw.match(/^\s*v([12])\s*:\s*/i);let start=0;
  if(vm){finish();voice=+vm[1];start=vm[0].length}
  const body=raw.slice(start);
  if(!/^\s*(title|time|tempo|key|tuning|voices)\s*:/i.test(body)){
   for(const m of body.matchAll(/\S+/g)){
    const tok=m[0],at=offset+start+m.index;
    if(tok==='|'){finish();continue}
    if(MEASURE_TAG_RE.test(tok)){
     finish();block={start:at,insert:at+tok.length,end:at+tok.length,marker:null};continue;
    }
    if(!block)block={start:at,insert:at,end:at,marker:null};
    const marker=tok.match(/^\{\d+\/\d+\}$/);
    if(marker)block.marker={start:at,end:at+tok.length,value:tok.slice(1,-1)};
    block.end=at+tok.length;
   }
  }
  offset+=raw.length+1;
 }
 finish();return result;
}
function setEditorCursorToMeasure(index){
 const locations=textMeasureLocations(ed.value),target=locations[1][index]||locations[2][index];
 if(target)ed.setSelectionRange(target.start,target.start);
}
function meterCursor(){
 const locations=textMeasureLocations(ed.value),cursor=ed.selectionStart||0;
 let voice=1;
 for(const m of ed.value.matchAll(/^\s*v([12])\s*:/gim))if(m.index<=cursor)voice=+m[1];
 const blocks=locations[voice],index=Math.max(0,blocks.findLastIndex(b=>b.start<=cursor));
 const initial=(ed.value.match(/^\s*time\s*:\s*(\d+\/\d+)/im)||[])[1]||'4/4';
 let value=initial;
 for(let i=0;i<=index&&i<locations[1].length;i++)if(locations[1][i].marker)value=locations[1][i].marker.value;
 return {locations,index,value,voice};
}
function syncMeterAtCursor(){
 const value=meterCursor().value;
 if([...$('ts').options].some(o=>o.value===value))$('ts').value=value;
}
$('ts').onchange=e=>{
 if(ed.readOnly)return;
 const value=e.target.value,{locations,index,voice}=meterCursor(),block=locations[1][index];
 if(!block)return;
 let text=ed.value;
 if(index===0){
  if(block.marker)text=text.slice(0,block.marker.start)+text.slice(block.marker.end).replace(/^ /,'');
  text=setHeaderIn(text,'time',value);
 }else if(block.marker){
  text=text.slice(0,block.marker.start)+'{'+value+'}'+text.slice(block.marker.end);
 }else if(block.insert===block.start){
  text=text.slice(0,block.start)+'{'+value+'} '+text.slice(block.start);
 }else{
  text=text.slice(0,block.insert)+' {'+value+'}'+text.slice(block.insert);
 }
 ed.value=text;
 const newLocations=textMeasureLocations(text),target=newLocations[voice][index]||newLocations[1][index];
 ed.focus();if(target)ed.setSelectionRange(target.start,target.start);
 if(validateEditorLive({syncDraftScore:false}))apply();
 const finalLocations=textMeasureLocations(ed.value),updated=finalLocations[voice][index]||finalLocations[1][index];
 if(updated)ed.setSelectionRange(updated.start,updated.start);
 syncMeterAtCursor();
 setPreviewEditStatus(selectedPreviewMeterIdx===null?'Time signature updated.':
  'Time signature updated for measure '+(selectedPreviewMeterIdx+1)+'.');
};
['click','keyup','select'].forEach(event=>ed.addEventListener(event,syncMeterAtCursor));

/* ---- time signature toggle buttons (the hidden <select id="ts"> stays the source of truth) ---- */
(function(){
 const sel=$('ts'),btns=[...document.querySelectorAll('.ts-btn')];
 const desc=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value');
 const sync=()=>btns.forEach(b=>{const on=b.dataset.ts===sel.value;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on?'true':'false')});
 Object.defineProperty(sel,'value',{get(){return desc.get.call(this)},set(v){desc.set.call(this,v);sync()},configurable:true});
 const dd=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'disabled');
 Object.defineProperty(sel,'disabled',{get(){return dd.get.call(this)},set(v){dd.set.call(this,v);btns.forEach(b=>b.disabled=!!v)},configurable:true});
 btns.forEach(b=>b.addEventListener('click',()=>{if(b.disabled)return;sel.value=b.dataset.ts;sel.dispatchEvent(new Event('change',{bubbles:true}))}));
 sync();
})();
$('save').onclick=async()=>{
 if(ed.readOnly||!apply())return;
 const title=(prompt('Song title:',DRAFT.title||'My piece')||'').trim();if(!title)return;
 const text=formatMeasuresInText(ed.value.replace(/^title\s*:.*$/mi,'title: '+title));
 let id=edMode==='edit'&&edKey&&LIB[edKey]?edKey:(title.toLowerCase().replace(/[^\w]+/g,'_').slice(0,30)||'piece');
 if(edMode!=='edit'){const base=id;let suffix=2;while(LIB[id])id=base+'_'+suffix++}
 try{await libraryStore.write(id,text)}catch(e){err.textContent=e.message;return}
 LIB[id]=text;edKey=id;ed.value=text;edBase=text;fillSongs(edKey);loadSong(edKey);DRAFT=null;selectedEditorNoteIdx=null;selectedSource=null;setEditorEditable(false);validateEditorLive({syncDraftScore:false})};
$('del').onclick=async()=>{if(!edKey||!LIB[edKey])return;
 if(!confirm('Delete this library file?'))return;
 try{await libraryStore.remove(edKey)}catch(e){err.textContent=e.message;return}
 delete LIB[edKey];const first=Object.keys(LIB)[0];
 if(!first){showEmptyLibrary();return}
 edKey=first;fillSongs(first);loadSong(first);ed.value=toText(first);selectedEditorNoteIdx=null;selectedSource=null;setEditorEditable(false);validateEditorLive({syncDraftScore:false})};
$('dl').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([ed.value],{type:'text/plain'}));a.download='guitar_piece.txt';a.click()};
$('open').onclick=()=>$('file').click();
$('file').onchange=e=>{const f=e.target.files[0];if(!f)return;f.text().then(x=>{ed.value=normalizeTextToApp(formatMeasuresInText(x));edMode='new';selectedEditorNoteIdx=null;selectedSource=null;setEditorEditable(true);apply()});e.target.value=''};

const topCard=$('topCard'),floatTop=$('floatTop');
function syncStuck(){topCard.classList.toggle('stuck',floatTop.checked&&window.scrollY>2)}
floatTop.onchange=()=>{topCard.classList.toggle('floating',floatTop.checked);syncStuck()};
window.addEventListener('scroll',syncStuck,{passive:true});

syncRestButtonIcon();
const firstKey=Object.keys(LIB)[0];
/* ====== tools area: collapsible sections, string tuning, key, tempo words, second voice, grace notes, panes ====== */
function syncKeySel(S){
 const el=$('keySel');if(!el)return;
 let v='';
 if(S&&S.keyName){
  const o=[...el.options].find(x=>x.value&&x.value.toLowerCase()===String(S.keyName).trim().toLowerCase());
  v=o?o.value:(([...el.options].find(x=>x.value&&parseKeySig(x.value)===S.key))||{}).value||'';
 }
 el.value=v;
}
function refreshTuningUI(){
 ['strTuningTop','strTuning'].forEach(id=>{const el=$(id);if(el)el.value=TUNING_ID});
 const T=TUNINGS[TUNING_ID];
 $('tuneSub').textContent=(TUNING_ID==='standard'?'Standard tuning (E2–E6)':T.label.replace(/ \(.*/,'')+' tuning ('+T.midi.slice().reverse().map(m=>midiToName(m)).join(' ')+')')+'.';
}
function setStringTuning(id){
 if(!TUNINGS[id]){refreshTuningUI();return}
 if(id===TUNING_ID){refreshTuningUI();return}
 const from=textTuningOf(ed.value);
 stop();
 TUNING_ID=id;applyTuningToStrings(id);
 if(ed.value.trim()){
  let text=convertTextTuning(ed.value,from,id);
  text=setHeaderIn(text,'tuning',id==='standard'?null:id);
  ed.value=text;
  if(ed.readOnly)edBase=ed.value;
 }
 if(cur==='draft'){try{DRAFT=parse(ed.value,{strictMeasures:false})}catch(e){}}
 selectedEditorNoteIdx=null;selectedSource=null;
 loadSong(cur);
 refreshTuningUI();
 renderEditorStaff();
 if(!ed.readOnly)validateEditorLive({syncDraftScore:false});
}
(function(){
 ['strTuningTop','strTuning'].forEach(id=>{
  const el=$(id);
  Object.keys(TUNINGS).forEach(k=>{const o=document.createElement('option');o.value=k;o.textContent=TUNINGS[k].label;el.appendChild(o)});
  el.value=TUNING_ID;
  el.onchange=()=>setStringTuning(el.value);
 });
 $('toolsCollapse').onclick=()=>document.querySelectorAll('#tools .tool-sec').forEach(d=>{d.open=false});
 $('toolsExpand').onclick=()=>document.querySelectorAll('#tools .tool-sec').forEach(d=>{d.open=true});
 $('showEditorText').onchange=e=>$('edBox').classList.toggle('hidden',!e.target.checked);
 $('keySel').onchange=e=>{
  if(ed.readOnly)return;
  ed.value=formatMeasuresInText(setHeaderIn(ed.value,'key',e.target.value||null));
  apply();
  setPreviewEditStatus('Key signature updated.');
 };
 document.querySelectorAll('.tempo-word').forEach(b=>{
  b.onclick=()=>{
   if(ed.readOnly)return;
   const w=b.getAttribute('data-tempo');
   if(editSelectedPreviewToken(token=>toggleNoteMark(token,'@tempo_'+w)))return;
   bpm=parseTempo(w);updateTempoUI();
   ed.value=setHeaderIn(ed.value,'tempo',w);
   validateEditorLive({syncDraftScore:false});
  };
 });
 $('addV2').onclick=()=>{
  if(ed.readOnly)return;
  if(/^\s*v2\s*:/im.test(ed.value)){ed.focus();ed.setSelectionRange(ed.value.length,ed.value.length);return}
  const [n,d]=$('ts').value.split('/').map(Number),beats=n*4/d;
  const nm=Math.max(1,(ed.value.match(/^\s*\[\d+/gm)||[]).length);
  let add='\nv2:\n';
  for(let i=1;i<=nm;i++)add+=`[${i}] r:${fmtDur(beats)} |\n`;
  ed.value=ed.value.replace(/\s*$/,'\n')+add;
  validateEditorLive({syncDraftScore:false});
  ed.focus();
 };
 $('graceBtn').onclick=()=>{
  if(ed.readOnly)return;
  const v=prompt('Grace note before the note at the cursor.\nType string.fret (for example 2.1 = 2nd string, fret 1):','2.1');
  const m=v&&v.trim().match(/^([1-6])\.(\d{1,2})$/);
  if(!m)return;
  if(editSelectedPreviewToken(token=>toggleNoteMark(token,'@gr'+m[1]+'_'+m[2])))return;
  ed.setRangeText('@gr'+m[1]+'_'+m[2],ed.selectionStart,ed.selectionEnd,'end');
  validateEditorLive({syncDraftScore:false});
 };
 refreshTuningUI();
})();

window.replaceGuitarLibrary=scores=>{
 const keepDraft=edMode==='new'&&ed.value!==edBase;
 Object.keys(LIB).forEach(k=>delete LIB[k]);Object.assign(LIB,scores);
 const first=Object.keys(LIB)[0];
 if(keepDraft){fillSongs('draft');return}
 if(!first){showEmptyLibrary();beginNewSong();return}
 DRAFT=null;edKey=first;fillSongs(first);loadSong(first);ed.value=toText(first);
 edBase=ed.value;setEditorEditable(false);validateEditorLive({syncDraftScore:false});
};
// Page settings and project files are independent of the library text files.
const layoutFields={margin:'layoutMargin',top:'layoutTop',bottom:'layoutBottom',gap:'layoutGap',
 justify:'layoutJustify',breaks:'layoutBreaks',pages:'layoutPages',composer:'layoutComposer',
 titlePage:'layoutTitlePage',running:'layoutRunning',facing:'layoutFacing',outer:'layoutOuter',copyright:'layoutCopyright'};
const layoutBooleans=new Set(['justify','titlePage','running','facing']);
function cleanLayout(raw={}){
 const result={...DEFAULT_LAYOUT},limits={margin:[5,35],outer:[5,35],top:[12,45],bottom:[5,35],gap:[0,25]};
 Object.entries(limits).forEach(([k,[lo,hi]])=>{
  if(raw[k]!==undefined&&Number.isFinite(Number(raw[k])))result[k]=Math.max(lo,Math.min(hi,Number(raw[k])));
 });
 layoutBooleans.forEach(k=>{result[k]=raw[k]===true});
 ['breaks','pages'].forEach(k=>{result[k]=layoutMeasures(raw[k]).join(', ')});
 result.composer=String(raw.composer||'').slice(0,120);
 result.copyright=String(raw.copyright||'').slice(0,200);
 return result;
}
function syncLayoutFields(){
 Object.entries(layoutFields).forEach(([k,id])=>{
  if(layoutBooleans.has(k))$(id).checked=engravingStyle[k];else $(id).value=String(engravingStyle[k]);
 });
}
function refreshLayout(){
 paperPage=0;
 if(playing)stop();
 if(EV.length){buildScore();playbackRow=Math.min(playbackRow,scoreLayout.rows.length-1)}
 renderEditorStaff();queueDraftRecovery();
}
Object.entries(layoutFields).forEach(([k,id])=>{
 $(id).onchange=()=>{
  const raw={...engravingStyle,[k]:layoutBooleans.has(k)?$(id).checked:$(id).value};
  engravingStyle=cleanLayout(raw);syncLayoutFields();refreshLayout();
 };
});
$('layoutReset').onclick=()=>{engravingStyle={...DEFAULT_LAYOUT};syncLayoutFields();refreshLayout()};
syncLayoutFields();
function downloadWorkspaceFile(name,content,type){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function workspaceFilename(){
 return ((ed.value.match(/^\s*title\s*:\s*(.+)$/im)||[])[1]||'guitar-score').trim().replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,80)||'guitar-score';
}
function openWorkspaceScore(text,layout){
 if(typeof text!=='string'||!text.trim())throw Error('The project contains no score text.');
 if(!ed.readOnly&&ed.value!==edBase&&!confirm('Replace the current editor draft? Save it first if you need to keep it.'))return false;
 edReturnKey=edKey;edKey=null;edMode='new';DRAFT=null;selectedEditorNoteIdx=null;selectedSource=null;
 selectedPreviewMeterIdx=null;selectedPreviewBoundary=null;setPendingPreviewPlacement(null);
 ed.value=text;engravingStyle=cleanLayout(layout);syncLayoutFields();
 setEditorEditable(true);resetEditHistory();clickEditToggle.checked=true;
 validateEditorLive({syncDraftScore:false});apply();return true;
}
function transposeScoreRange(text,start,end,amount){
 const tuning=TUNINGS[textTuningOf(text)]||TUNINGS.standard,locations=sourceNoteLocations(text);
 const tokens=[...locations[1],...locations[2]].filter(t=>start===end||t.end>start&&t.start<end).sort((a,b)=>b.start-a.start);
 let result=text,count=0;
 for(const loc of tokens){
  const m=loc.token.match(/^(\([^)]*\)|[1-6]\.\d{1,2}|[A-G][#b]?-?\d)(.*)$/);
  if(!m)continue;
  const used=new Set();
  const shift=p=>{
   const tab=p.match(/^([1-6])\.(\d{1,2})$/);
   const midi=tab?tuning.midi[+tab[1]-1]+ +tab[2]:parsePitchName(p);
   if(midi===null)return p;
   const target=midi+amount;
   if(target<MIDI_MIN||target>MIDI_MAX)throw Error('Transposition exceeds the guitar range.');
   if(!tab)return midiToName(target);
   const options=tuning.midi.map((open,i)=>({str:i+1,fret:target-open}))
    .filter(h=>h.fret>=0&&h.fret<=20&&!used.has(h.str))
    .sort((a,b)=>(a.str===+tab[1]?0:1)-(b.str===+tab[1]?0:1)||a.fret-b.fret);
   if(!options.length)throw Error('No playable string assignment for this transposition.');
   used.add(options[0].str);return options[0].str+'.'+options[0].fret;
  };
  const head=m[1].startsWith('(')?'('+m[1].slice(1,-1).split(',').map(p=>shift(p.trim())).join(',')+')':shift(m[1]);
  const tail=m[2].replace(/=([A-G][#b]?-?\d)/,(_,p)=>'='+shift(p));
  result=result.slice(0,loc.start)+head+tail+result.slice(loc.end);count++;
 }
 return {text:result,count};
}
$('transposeEdit').onclick=()=>{
 if(ed.readOnly){$('projectStatus').textContent='Enable song editing first.';return}
 const amount=Number($('transposeAmount').value);
 if(!Number.isInteger(amount)||Math.abs(amount)>24||!amount){$('projectStatus').textContent='Enter a nonzero number of semitones from -24 to 24.';return}
 try{
  const r=transposeScoreRange(ed.value,ed.selectionStart,ed.selectionEnd,amount);
  if(!r.count)throw Error('Select score notes or leave the selection empty for the whole score.');
  ed.value=r.text;selectedEditorNoteIdx=null;selectedSource=null;validateEditorLive({syncDraftScore:false});
  $('projectStatus').textContent='Transposed '+r.count+' note events.';
 }catch(err){$('projectStatus').textContent=err.message}
};
$('undoEdit').onclick=()=>restoreEditHistory(-1);
$('redoEdit').onclick=()=>restoreEditHistory(1);
function setSelectedPlacement(reset=false){
 if(ed.readOnly||selectedEditorNoteIdx===null){$('projectStatus').textContent='Select a note in the preview while editing.';return}
 const clamp=v=>Math.max(-30,Math.min(30,Math.round(Number(v)||0)));
 const x=reset?0:clamp($('placementX').value),y=reset?0:clamp($('placementY').value);
 const tag=(axis,n)=>n?'@'+axis+'off'+(n<0?'m':'p')+Math.abs(n):'';
 editSelectedPreviewToken(token=>token.replace(/@[xy]off[pm]\d+/g,'')+tag('x',x)+tag('y',y));
 $('placementX').value=String(x);$('placementY').value=String(y);
 $('projectStatus').textContent='Note placement updated.';
}
$('applyPlacement').onclick=()=>setSelectedPlacement();
$('resetPlacement').onclick=()=>setSelectedPlacement(true);
document.addEventListener('keydown',e=>{
 if(ed.readOnly||!(e.ctrlKey||e.metaKey)||e.altKey)return;
 const key=String(e.key).toLowerCase();
 if(key==='z'||key==='y'){
  const tag=e.target?.tagName;
  if(tag==='INPUT'||tag==='SELECT')return;
  e.preventDefault();restoreEditHistory(key==='y'||e.shiftKey?1:-1);
 }
});
$('projectSave').onclick=()=>{
 downloadWorkspaceFile(workspaceFilename()+'.guitarproj',JSON.stringify(projectSnapshot(),null,2),'application/json');
 $('projectStatus').textContent='Project downloaded.';
};
$('projectOpen').onclick=()=>$('projectFile').click();
$('styleSave').onclick=()=>{
 const {composer,copyright,breaks,pages,...style}=engravingStyle;
 downloadWorkspaceFile('guitar-layout.guitarstyle',JSON.stringify({version:1,style},null,2),'application/json');
};
$('styleOpen').onclick=()=>$('styleFile').click();
$('styleFile').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  const p=JSON.parse(await f.text());if(p.version!==1||!p.style)throw Error('Unsupported layout template.');
  engravingStyle=cleanLayout({...engravingStyle,...p.style,composer:engravingStyle.composer,
   copyright:engravingStyle.copyright,breaks:engravingStyle.breaks,pages:engravingStyle.pages});
  syncLayoutFields();refreshLayout();$('projectStatus').textContent='Layout template applied.';
 }catch(err){$('projectStatus').textContent=err.message}
};
$('projectFile').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  const p=JSON.parse(await f.text());if(p.version!==1)throw Error('Unsupported project version.');
  if(openWorkspaceScore(p.score,p.layout))$('projectStatus').textContent='Project opened as a new draft.';
 }catch(err){$('projectStatus').textContent=err.message}
};
$('recoverDraft').onclick=async()=>{
 try{
  const p=await recoveryStore('read');
  if(!p)throw Error('No recovered draft is available.');
  if(openWorkspaceScore(p.score,p.layout))$('projectStatus').textContent='Draft recovered.';
 }catch(err){$('projectStatus').textContent=err.message}
};
$('xmlExport').onclick=()=>{
 try{
  const parsed=parse(ed.value,{strictMeasures:true});parsed.composer=engravingStyle.composer;
  const model=window.GuitarScoreModel.fromParsed(parsed);
  downloadWorkspaceFile(workspaceFilename()+'.musicxml',window.GuitarMusicXML.exportScore(model),'application/vnd.recordare.musicxml+xml');
  $('projectStatus').textContent='MusicXML downloaded.';
 }catch(err){$('projectStatus').textContent=err.message}
};
$('xmlImport').onclick=()=>$('xmlFile').click();
$('xmlFile').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  const xml=await f.text();
  if(typeof DOMParser!=='undefined'&&new DOMParser().parseFromString(xml,'application/xml').querySelector('parsererror'))throw Error('Invalid XML file.');
  const result=window.GuitarMusicXML.convert(xml,{pitchMode:'auto'});
  if(openWorkspaceScore(result.text,{composer:result.composer}))$('projectStatus').textContent='Imported '+result.measures+' measures. '+(result.warnings.length?'Review: '+result.warnings.join('; '):'Check the imported notation.');
 }catch(err){$('projectStatus').textContent=err.message}
};
function scorePreflight(text){
 const issues=analyzeScoreDiagnostics(text).map(i=>'Measure '+(i.measure||'?')+' · '+i.message);
 let s;
 try{s=parse(text,{strictMeasures:true})}catch(err){issues.push(err.message);return issues}
 const tuning=TUNINGS[s.tuning]||TUNINGS.standard,events=[...s.notes,...(s.polyphonic?s.notes2:[])],byBeat=new Map();
 const measureAt=at=>(s.meters.findLast(m=>at>=m.start-1e-6)?.i??0)+1;
 events.filter(e=>!e.isRest).forEach(e=>{
  const m=measureAt(e.at),heads=e.chord||[e],used=new Set();
  heads.forEach(h=>{
   if(h.midi<MIDI_MIN||h.midi>MIDI_MAX)issues.push('Measure '+m+' · Pitch outside the guitar range.');
   if(used.has(h.str))issues.push('Measure '+m+' · Two chord notes use string '+h.str+'.');
   used.add(h.str);
   if(h.fret<0||h.fret>20||tuning.midi[h.str-1]+h.fret!==h.midi)
    issues.push('Measure '+m+' · String/fret and pitch disagree.');
   const key=Math.round(e.at*1e5)+':'+h.str;
   if(byBeat.has(key)&&byBeat.get(key)!==e)issues.push('Measure '+m+' · Simultaneous voices share string '+h.str+'.');
   byBeat.set(key,e);
  });
 });
 return [...new Set(issues)];
}
$('scorePreflight').onclick=()=>{
 const issues=scorePreflight(ed.value);
 $('projectStatus').textContent=issues.length?'Score check:\n'+issues.join('\n'):'Score check passed. Review the printed layout before publishing.';
};
function loadExportFonts(){
 return new Promise((resolve,reject)=>{
  if(window.GuitarOfflineFonts){resolve(window.GuitarOfflineFonts);return}
  const script=document.createElement('script');script.src='js/offline-font-data.js';
  script.onload=()=>{const fonts=window.GuitarOfflineFonts;script.remove();delete window.GuitarOfflineFonts;fonts?resolve(fonts):reject(Error('Font data unavailable.'))};
  script.onerror=()=>{script.remove();reject(Error('Font data unavailable.'))};document.head.appendChild(script);
 });
}
async function exportCurrentSvg(){
 if(document.fonts?.ready)await document.fonts.ready;
 renderEditorStaff();
 const fonts=await loadExportFonts(),page=editorStaff.cloneNode(true);
 const originals=[editorStaff,...editorStaff.querySelectorAll('*')],copies=[page,...page.querySelectorAll('*')];
 const props=['display','visibility','fill','fill-opacity','stroke','stroke-width','stroke-linecap','stroke-linejoin',
  'stroke-dasharray','opacity','font-family','font-size','font-weight','font-style','text-anchor','dominant-baseline'];
 originals.forEach((el,i)=>{
  const style=getComputedStyle(el),copy=copies[i];
  props.forEach(p=>{
   let value=style.getPropertyValue(p);
   if(p==='font-family')value=value.replace(/Local (Leland|Academico)/g,'$1');
   if(value)copy.style.setProperty(p,value);
  });
 });
 page.setAttribute('xmlns',NS);page.setAttribute('width','210mm');page.setAttribute('height','297mm');
 page.style.setProperty('width','210mm');page.style.setProperty('height','297mm');
 const sheet=document.createElementNS(NS,'style');
 sheet.textContent=fonts.map(f=>'@font-face{font-family:"'+f.family+'";font-style:'+f.style+';font-weight:'+f.weight+
  ';src:url(data:font/otf;base64,'+f.data+') format("opentype")}').join('\n');
 page.insertBefore(sheet,page.firstChild);
 return new XMLSerializer().serializeToString(page);
}
$('svgExport').onclick=async()=>{
 try{
  const svg=await exportCurrentSvg();
  downloadWorkspaceFile(workspaceFilename()+'-page-'+(paperPage+1)+'.svg',svg,'image/svg+xml');
  $('projectStatus').textContent='SVG page downloaded with embedded fonts.';
 }catch(err){$('projectStatus').textContent=err.message}
};
if(firstKey){
 fillSongs(firstKey);loadSong(firstKey);ed.value=toText(firstKey);edBase=ed.value;
 setEditorEditable(false);validateEditorLive({syncDraftScore:false});
}else{
 showEmptyLibrary();beginNewSong();
}
