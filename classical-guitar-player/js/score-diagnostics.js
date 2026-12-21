// Locations are offsets into the textarea, so each diagnostic can select its source.
function analyzeScoreDiagnostics(text){
 const issues=[],states={1:{next:1,index:0,meter:null,meters:[],block:null},2:{next:1,index:0,block:null}};
 let voice=1,time=[4,4],offset=0,hasNotes=false;
 const add=(severity,message,loc,block=null)=>issues.push({
  severity,message,start:loc.start,end:Math.max(loc.start+1,loc.end),
  line:loc.line,column:loc.column,voice:block?.voice||voice,measure:block?.label||null,beat:loc.beat??null
 });
 const active=()=>voice===1?(states[1].meter||time):(states[1].meters[states[2].index]||time);
 const expected=t=>t[0]*4/t[1];
 const number=n=>Number(n.toFixed(5)).toString();
 const finish=()=>{
  const state=states[voice],b=state.block;if(!b)return;
  if(!b.count&&b.tag)add('warning','Empty measure. Add notes or a rest, or remove the measure label.',b.loc,b);
  if(b.count&&!b.invalid&&Math.abs(b.beats-expected(b.time))>1e-4){
   const diff=expected(b.time)-b.beats;
   add('warning','Has '+number(b.beats)+' beats; '+b.time.join('/')+' requires '+number(expected(b.time))+
    '. '+(diff>0?'Add '+number(diff)+' beats or lengthen a note/rest.':'Remove '+number(-diff)+' beats or shorten a note/rest.'),
    {...b.loc,end:b.end},b);
  }
  if(b.count){if(voice===1)state.meters.push(b.time);state.index++}
  state.block=null;
 };
 const ensure=loc=>{
  const s=states[voice];
  if(!s.block)s.block={label:String(s.next++),voice,time:active(),loc,end:loc.end,beats:0,count:0,invalid:false,tag:false};
  return s.block;
 };
 const pitch=p=>parsePitchName(p)!==null;
 const tab=p=>/^[1-6]\.\d{1,2}$/.test(p);
 const knownArt=a=>SPECIAL_ARTS.has(a)||Object.hasOwn(ARTIFACT_LABELS,a)||
  (a.startsWith('tempo_')&&TEMPO_WORDS.some(w=>w[0]===a.slice(6)))||
  /^gr[1-6]_\d{1,2}$/.test(a)||/^[xy]off[pm]\d+$/.test(a)||/^[h]?C[IVXLCDM]+$/.test(a);
 for(const [li,raw] of String(text||'').split('\n').entries()){
  const locAt=(start,end)=>({start:offset+start,end:offset+end,line:li+1,column:start+1});
  const trimmed=raw.trim();
  if(trimmed&&!trimmed.startsWith('#')){
   let start=0,body=raw;
   const vm=raw.match(/^\s*v([12])\s*:\s*/i);
   if(vm){finish();voice=+vm[1];start=vm[0].length;body=raw.slice(start)}
   const header=body.match(/^\s*(title|time|tempo|key|tuning|voices)\s*:\s*(.*?)\s*$/i);
   if(header){
    const key=header[1].toLowerCase(),v=header[2],loc=locAt(start+body.search(/\S/),raw.length);
    try{
     if(!v)throw Error('Provide a value for '+key+'.');
     if(key==='time'){
      const m=v.match(/^(\d+)\s*\/\s*(\d+)$/);
      if(!m||+m[1]<1||![1,2,4,8,16].includes(+m[2]))throw Error('Use a time signature such as 4/4 or 6/8.');
      time=[+m[1],+m[2]];
     }else if(key==='tempo')parseTempo(v);
     else if(key==='key'&&parseKeySig(v)===null)throw Error('Use a key such as C, Bb or F#m.');
     else if(key==='tuning'&&!tuningIdFrom(v))throw Error('Unknown tuning: '+v+'.');
     else if(key==='voices'&&v.toLowerCase()!=='polyphonic')throw Error('Use voices: polyphonic.');
    }catch(e){add('error',e.message,loc)}
   }else{
    for(const m of body.matchAll(/\S+/g)){
     const tok=m[0],loc=locAt(start+m.index,start+m.index+tok.length);
     if(tok==='|'){finish();continue}
     const tag=tok.match(MEASURE_TAG_RE);
     if(tag){
      finish();states[voice].next=+tag[1];
      const b=ensure(loc);b.label=tag[2]?tag[1]+'–'+tag[2]:tag[1];b.tag=true;continue;
     }
     const meter=tok.match(/^\{(\d+)\/(\d+)\}$/);
     if(meter){
      const b=ensure(loc),t=[+meter[1],+meter[2]];b.end=loc.end;
      if(voice!==1||b.count||t[0]<1||![1,2,4,8,16].includes(t[1]))
       add('error','Place a valid meter such as {3/4} at the start of a voice 1 measure.',loc,b);
      else{states[1].meter=t;b.time=t}
      continue;
     }
     const b=ensure(loc);b.end=loc.end;
     if(!b.invalid)loc.beat=Number((b.beats+1).toFixed(5));
     const arts=[...tok.matchAll(/@([A-Za-z0-9_]+)/g)].map(x=>x[1]);
     let core=tok.replace(/@([A-Za-z0-9_]+)/g,'');
     const eq=core.indexOf('=');if(eq>=0)core=core.slice(0,eq);
     const colon=core.indexOf(':');let d=1,valid=true;
     if(colon>=0){
      const dur=core.slice(colon+1);core=core.slice(0,colon);
      if(!/^\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?$/.test(dur)||!Number.isFinite(d=parseDur(dur))||d<=0){
       add('error','Invalid duration in "'+tok+'". Use a positive number or fraction, such as :0.5 or :1/3.',loc,b);valid=false;
      }
     }
     const chord=core.match(/^\(([^)]+)\)$/);
     if(chord){
      const parts=chord[1].split(',').map(p=>p.trim());
      if(!parts.length||parts.some(p=>!pitch(p)&&!tab(p))){
       add('error','Invalid chord note in "'+tok+'". Use pitches or string.fret entries, e.g. (E2,G3):2.',loc,b);valid=false;
      }
     }else if(!/^r$/i.test(core)&&!pitch(core)&&!tab(core)){
      const message=core.startsWith('[')?'Invalid measure label "'+tok+'". Use [12] followed by notes.':
       'Cannot read "'+tok+'". Use a pitch (E2), TAB (6.0), rest (r), or chord (E2,G3).';
      add('error',message,loc,b);valid=false;
     }
     if(core.includes('@')||tok.endsWith('@')){
      add('error','Incomplete marking. Put a name after @, such as @i or @stacc.',loc,b);valid=false;
     }
     for(const a of arts)if(!knownArt(a))add('warning','Unknown marking @'+a+'. Check its spelling or remove it.',loc,b);
     b.count++;b.invalid ||= !valid;if(valid){b.beats+=d;hasNotes=true}
    }
   }
  }
  offset+=raw.length+1;
 }
 finish();
 // Voice switches finish their previous block, so no pending block remains in the other voice.
 if(!hasNotes&&!issues.some(i=>i.severity==='error')){
  issues.push({severity:'error',message:'Add at least one note or rest.',start:0,end:1,line:1,column:1,voice:1,measure:null});
 }
 return issues;
}

function showScoreDiagnostics(issues){
 const summary=$('diagnosticSummary'),list=$('diagnosticList');
 list.textContent='';
 const errors=issues.filter(i=>i.severity==='error').length,warnings=issues.length-errors;
 summary.textContent=issues.length?errors+' error'+(errors===1?'':'s')+' · '+warnings+' warning'+(warnings===1?'':'s')+' — select an issue to locate it in the score.':'No score issues detected.';
 summary.className='diagnostic-summary '+(errors?'has-errors':warnings?'has-warnings':'is-valid');
 list.hidden=!issues.length;
 for(const issue of issues){
  const li=document.createElement('li'),button=document.createElement('button');
  button.type='button';button.className='diagnostic-item '+issue.severity;
  const place=(issue.measure?'Measure '+issue.measure+' · voice '+issue.voice+(issue.beat!==null&&issue.beat!==undefined?' · beat '+issue.beat:'')+' · ':'')+'line '+issue.line+', column '+issue.column;
  button.textContent=(issue.severity==='error'?'Error':'Warning')+' — '+place+' · '+issue.message;
  button.addEventListener('click',()=>{
   ed.focus();
   ed.setSelectionRange(Math.min(issue.start,ed.value.length),Math.min(issue.end,ed.value.length));
   const lineHeight=parseFloat(getComputedStyle(ed).lineHeight)||20;
   ed.scrollTop=Math.max(0,(issue.line-3)*lineHeight);
  });
  li.appendChild(button);list.appendChild(li);
 }
}
