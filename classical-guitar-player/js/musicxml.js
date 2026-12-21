// Convert a guitar MusicXML file to the app's editable text notation.
// Input pitches are written guitar pitches, sounding one octave lower.
(function(root){
function decode(s){return s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,v)=>
 v[0]==='#'?String.fromCodePoint(v[1].toLowerCase()==='x'?parseInt(v.slice(2),16):+v.slice(1)):
 ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[v]||_))}
function xmlTree(xml){
 const root={name:'root',children:[],text:'',attrs:{}},stack=[root];
 for(const token of xml.match(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<![^>]*>|<[^>]+>|[^<]+/g)||[]){
  if(token.startsWith('<!')||token.startsWith('<?'))continue;
  if(token.startsWith('</')){if(stack.length<2)throw Error('Unbalanced XML');stack.pop();continue}
  if(token[0]==='<'){
   const m=token.match(/^<([^\s/>]+)/);if(!m)continue;
   const attrs={};for(const a of token.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g))attrs[a[1]]=decode(a[2]);
   const node={name:m[1],attrs,children:[],text:''};stack.at(-1).children.push(node);
   if(!token.endsWith('/>'))stack.push(node);
  }else stack.at(-1).text+=decode(token);
 }
 return root;
}
const all=(n,k)=>n?.children.filter(c=>c.name===k)||[];
const one=(n,k)=>all(n,k)[0];
const val=(n,k,def='')=>one(n,k)?.text.trim()||def;
const num=(n,k,def=0)=>Number(val(n,k,def));
function duration(d){
 if(Math.abs(d-1)<1e-6)return '';
 for(let den=1;den<=96;den++){const n=Math.round(d*den);if(Math.abs(n/den-d)<1e-6)return ':'+n+(den===1?'':'/'+den)}
 return ':'+Number(d.toFixed(6));
}
const major=['Cb','Gb','Db','Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#'];
const minor=['Abm','Ebm','Bbm','Fm','Cm','Gm','Dm','Am','Em','Bm','F#m','C#m','G#m','D#m','A#m'];
function convert(xml,{title='',source='',draft=false,tempo=76,pitchMode='written'}={}){
 if(/<!ENTITY\s/i.test(xml))throw Error('XML entities are not supported');
 const root=one(xmlTree(xml),'score-partwise');if(!root)throw Error('Expected score-partwise MusicXML');
 if(!title)title=val(one(root,'work'),'work-title')||val(root,'movement-title')||'Imported guitar score';
 title=String(title).replace(/[\r\n]/g,' ').trim();
 const misc=one(one(root,'identification'),'miscellaneous');
 const field=name=>all(misc,'miscellaneous-field').find(n=>n.attrs.name===name)?.text.trim()||'';
 const appTuning=field('guitar-app-tuning'),appVoices=field('guitar-app-voices');
 const tempoMatch=xml.match(/<sound\b[^>]*\btempo=["']([\d.]+)["']/i);
 if(tempoMatch&&+tempoMatch[1]>0)tempo=Math.round(+tempoMatch[1]);
 const parts=all(root,'part');if(!parts.length||parts.length>2)throw Error('Only one or two guitar parts are supported');
 const warnings=[];let time=null,key=null;
 const partMeasures=parts.map(p=>all(p,'measure'));
 const measureData=[],measureTimes=[];
 for(let pi=0;pi<parts.length;pi++){
  let divisions=1,currentTime=null,octaveShift=pitchMode==='written'?-1:0;
  partMeasures[pi].forEach((m,mi)=>{
   let cursor=0,last=null,pending=[];const events=[];
   for(const n of m.children){
    if(n.name==='attributes'){
     if(one(n,'divisions'))divisions=num(n,'divisions',1);
     if(pitchMode==='auto'){
      const tr=one(n,'transpose'),clef=one(n,'clef');
      if(tr)octaveShift=num(tr,'octave-change',0);
      else if(clef&&one(clef,'clef-octave-change'))octaveShift=num(clef,'clef-octave-change',0);
     }
     const t=one(n,'time');if(t){
      currentTime=[num(t,'beats',4),num(t,'beat-type',4)].join('/');
      if(!time)time=currentTime;
     }
     const k=one(n,'key');if(k){const f=num(k,'fifths');const next=(val(k,'mode')==='minor'?minor:major)[f+7];
      if(!next)throw Error('Unsupported key signature');
      if(key&&key!==next){if(!draft)throw Error('Changing key signatures require manual review');warnings.push('Key signature changes require review')}else key=next}
     continue;
    }
    if(n.name==='backup'||n.name==='forward'){cursor+=(n.name==='backup'?-1:1)*num(n,'duration')/divisions;continue}
    if(n.name==='direction'){
     const dt=one(n,'direction-type'),dyn=one(dt,'dynamics');
     if(dyn){const code=dyn.children[0]?.name;if(code)pending.push(code==='p'?'p_dyn':code)}
     continue;
    }
    if(n.name==='barline'){
     const repeat=one(n,'repeat'),style=val(n,'bar-style');
     const mark=repeat?(repeat.attrs.direction==='forward'?'rs':'re'):
      ({'light-heavy':'barfinal','light-light':'bardouble','dashed':'bardashed'}[style]);
     if(mark){if(n.attrs.location==='left')pending.push(mark);else if(events.length)events[events.length-1].arts.push(mark)}
     continue;
    }
    if(n.name!=='note')continue;
    if(one(n,'grace')){
     const tech=one(one(n,'notations'),'technical'),str=Number(val(tech,'string')),fret=Number(val(tech,'fret',NaN));
     if(str>=1&&str<=6&&Number.isInteger(fret)&&fret>=0&&fret<=20)pending.push('gr'+str+'_'+fret);
     else warnings.push('Grace notes without string and fret need review');
     continue;
    }
    const d=num(n,'duration')/divisions;if(!(d>0)){warnings.push('Note without duration');continue}
    const v=pi+':'+val(n,'voice','1');
    const rest=!!one(n,'rest'),pitch=one(n,'pitch');let p=null;
    if(pitch){
     const step=val(pitch,'step'),alter=num(pitch,'alter'),oct=num(pitch,'octave')+octaveShift;
     if(!/^[A-G]$/.test(step)||Math.abs(alter)>1||oct<0||oct>8)throw Error('Unsupported pitch');
     p=step+(alter===1?'#':alter===-1?'b':'')+oct;
    }else if(!rest)throw Error('Unpitched note');
    const arts=pending.splice(0);
    const stem=val(n,'stem');if(stem==='up'||stem==='down')arts.push(stem);
    const beam=all(n,'beam').find(b=>b.attrs.number==='1')?.text.trim();
    if(beam)arts.push(({begin:'bb',continue:'bc',end:'be'}[beam]||''));
    if(all(n,'tie').some(t=>t.attrs.type==='start'))arts.push('tie');
    const not=one(n,'notations');
    if(all(not,'slur').some(t=>t.attrs.type==='start'))arts.push('slur');
    if(one(not,'fermata'))arts.push('ferm');
    if(one(not,'arpeggiate'))arts.push('arp');
    const art=one(not,'articulations');
    for(const [tag,code] of [['staccato','stacc'],['staccatissimo','stacc'],['accent','acc'],['tenuto','ten'],['strong-accent','marc']])
     if(one(art,tag))arts.push(code);
    const tech=one(not,'technical'),pluck=val(tech,'pluck'),finger=val(tech,'fingering');
    const harmonic=one(tech,'harmonic');
    if(harmonic)arts.push(one(harmonic,'artificial')?'ah':'nh');
    const string=Number(val(tech,'string')),fret=Number(val(tech,'fret',NaN));
    const tab=string>=1&&string<=6&&Number.isInteger(fret)&&fret>=0&&fret<=20?string+'.'+fret:null;
    if(/^[pima]$/.test(pluck))arts.push(pluck);if(/^[0-4]$/.test(finger))arts.push('L'+finger);
    if(one(n,'chord')){
     if(!last||last.v!==v||!p||last.rest)throw Error('Invalid chord');
     last.pitches.push(p);last.tabs.push(tab);continue;
    }
    last={v,part:pi,start:cursor,d,rest,pitches:p?[p]:[],tabs:p?[tab]:[],arts:arts.filter(Boolean)};
    events.push(last);cursor+=d;
   }
   const meter=currentTime||time||'4/4';
   if(measureTimes[mi]&&measureTimes[mi]!==meter)throw Error('Parts have different time signatures at measure '+(mi+1));
   measureTimes[mi]=meter;
   if(!measureData[mi])measureData[mi]=[];
   measureData[mi].push(...events);
  });
 }
 let voiceCount=0;
 const pitchValue=p=>{const m=/^([A-G])([#b]?)(\d)$/.exec(p||'');return m?(+m[3]+1)*12+({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[m[1]])+(m[2]==='#'?1:m[2]==='b'?-1:0):0};
 for(const events of measureData){
  if(!events)continue;
  const groups=new Map();
  for(const e of events){if(!groups.has(e.v))groups.set(e.v,[]);groups.get(e.v).push(e)}
  let gs=[...groups.values()];
  if(gs.length>2){
   if(!draft)throw Error('More than two voices require manual review');
   warnings.push('Some extra voices were omitted; consult source XML');
   gs.sort((a,b)=>b.filter(e=>!e.rest).length-a.filter(e=>!e.rest).length);gs=gs.slice(0,2);
  }
  const average=g=>{const ps=g.flatMap(e=>e.pitches).map(pitchValue);return ps.length?ps.reduce((a,b)=>a+b,0)/ps.length:-1};
  gs.sort((a,b)=>a[0].part!==b[0].part?a[0].part-b[0].part:
   draft?average(b)-average(a):a[0].v.localeCompare(b[0].v,undefined,{numeric:true}));
  gs.forEach((g,i)=>g.forEach(e=>{e.slot=i}));voiceCount=Math.max(voiceCount,gs.length);
 }
 if(voiceCount===2&&!measureData.some(es=>es?.some(e=>e.slot===1&&!e.rest)))voiceCount=1;
 if(!voiceCount)throw Error('No notes found');
 if(!time){time='4/4';warnings.push('Time signature assumed 4/4')}
 const bars=[],barTimes=[],eps=1e-5;
 for(let mi=0;mi<measureData.length;mi++){
  const meter=measureTimes[mi]||time,[tn,td]=meter.split('/').map(Number),bar=tn*4/td;
  if(!(bar>0)||![1,2,4,8,16].includes(td))throw Error('Unsupported meter');
  const events=measureData[mi]||[],end=Math.max(0,...events.map(e=>e.start+e.d));
  const n=Math.max(1,Math.ceil((end-eps)/bar));
  if(Math.abs(end-bar)>eps)warnings.push('Measure '+(mi+1)+' has '+Number(end.toFixed(3))+' beats');
  for(let j=0;j<n;j++){
   const row=[];
   for(let vi=0;vi<voiceCount;vi++){
    const es=events.filter(e=>e.slot===vi&&e.start<(j+1)*bar-eps&&e.start+e.d>j*bar+eps)
     .sort((a,b)=>a.start-b.start);
    let pos=0;const tokens=[];
    for(const e of es){
     const start=Math.max(0,e.start-j*bar),stop=Math.min(bar,e.start+e.d-j*bar);
     if(start<pos-eps)throw Error('Overlapping notes in one voice at measure '+(mi+1));
     if(start>pos+eps)tokens.push('r'+duration(start-pos));
     const arts=e.arts.slice();
     if(e.start+e.d>(j+1)*bar+eps&&!e.rest)arts.push('tie');
     if(e.start<j*bar-eps){for(const a of ['bb','bc','be','slur']){const k=arts.indexOf(a);if(k>=0)arts.splice(k,1)}}
     const useTabs=!draft&&appTuning&&e.tabs.length&&e.tabs.every(Boolean);
     const len=duration(stop-start);
     const pitch=e.rest?'r'+len:useTabs?(e.tabs.length===1?e.tabs[0]+len+'='+e.pitches[0]:'('+e.tabs.join(',')+')'+len):
      (e.pitches.length===1?e.pitches[0]:'('+e.pitches.join(',')+')')+len;
     tokens.push(pitch+[...new Set(arts)].map(a=>'@'+a).join(''));pos=stop;
    }
    if(pos<bar-eps)tokens.push('r'+duration(bar-pos));
    row[vi]=tokens.join(' ');
   }
   bars.push(row);barTimes.push(meter);
  }
 }
 const poly=voiceCount===2&&parts.length===1&&appVoices!=='accompaniment';
 const header=[...(draft?['# Unverified optical recognition. Check pitches, rhythm and barlines against the scan.']:[]),
  ...(source?['# Source: '+source]:[]),'title: '+(draft?'[Scan draft] ':'')+title,'time: '+time,
  ...(key?['key: '+key]:[]),...(appTuning&&/^[a-zA-Z]+$/.test(appTuning)?['tuning: '+appTuning]:[]),
  'tempo: '+tempo,...(poly?['voices: polyphonic']:[])];
 const body=vi=>bars.map((r,i)=>'['+(i+1)+'] '+(vi===0&&i>0&&barTimes[i]!==barTimes[i-1]?'{'+barTimes[i]+'} ':'')+r[vi]+' |').join('\n');
 const text=header.join('\n')+'\n\n'+body(0)+(voiceCount===2?'\nv2:\n'+body(1):'')+'\n';
 const composer=all(one(root,'identification'),'creator').find(n=>n.attrs.type==='composer')?.text.trim()||'';
 return {text,warnings:[...new Set(warnings)],measures:bars.length,voices:voiceCount,composer};
}
// Export the app's sounding pitches as written guitar pitches, with the
// octave transposition recorded explicitly for other notation programs.
function exportScore(score){
 if(score.version===1&&score.measures){
  const modelApi=typeof module!=='undefined'&&module.exports?require('./score-model.js'):root.GuitarScoreModel;
  score=modelApi.toParsed(score);
 }
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const divisions=960,ticks=d=>Math.round(d*divisions);
 const pitch=(h,name)=>{
  const m=/^([A-G])([#b]?)(-?\d)$/.exec(name||'');
  const names=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
  const fallback=names[((h.midi%12)+12)%12],n=m||[null,fallback[0],fallback[1]||'',Math.floor(h.midi/12)-1];
  return '<pitch><step>'+n[1]+'</step><alter>'+({ '#':1,b:-1 }[n[2]]||0)+'</alter><octave>'+(+n[3]+1)+'</octave></pitch>';
 };
 const types=[[4,'whole'],[2,'half'],[1,'quarter'],[.5,'eighth'],[.25,'16th'],[.125,'32nd'],[.0625,'64th']];
 const note=(e,voice,head,index,stopTie=false,stopSlur=false)=>{
  const d=e.d,base=types.find(([v])=>Math.abs(v-d)<1e-5||Math.abs(v*1.5-d)<1e-5||Math.abs(v*2/3-d)<1e-5);
  const dot=base&&Math.abs(base[0]*1.5-d)<1e-5?'<dot/>':'';
  const triplet=base&&Math.abs(base[0]*2/3-d)<1e-5?'<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes><normal-type>'+base[1]+'</normal-type></time-modification>':'';
  const arts=e.arts||[],notations=[];
  if(stopTie)notations.push('<tied type="stop"/>');
  if(arts.includes('tie'))notations.push('<tied type="start"/>');
  if(arts.includes('ferm'))notations.push('<fermata/>');
  if(arts.includes('arp'))notations.push('<arpeggiate/>');
  if(stopSlur)notations.push('<slur type="stop" number="1"/>');
  if(arts.some(a=>['h','p_slur','slur'].includes(a)))notations.push('<slur type="start" number="1"/>');
  const articulations=[['acc','accent'],['stacc','staccato'],['ten','tenuto'],['marc','strong-accent']].filter(([a])=>arts.includes(a)).map(([,t])=>'<'+t+'/>').join('');
  if(articulations)notations.push('<articulations>'+articulations+'</articulations>');
  const tech=arts.filter(a=>/^[pima]$/.test(a)).map(a=>'<pluck>'+a+'</pluck>')
   .concat(arts.filter(a=>/^L[0-4]$/.test(a)).map(a=>'<fingering>'+a[1]+'</fingering>'));
  if(arts.includes('nh')||arts.includes('ah'))tech.push('<harmonic><'+(arts.includes('ah')?'artificial':'natural')+'/></harmonic>');
  if(head)tech.push('<string>'+head.str+'</string>','<fret>'+head.fret+'</fret>');
  if(tech.length)notations.push('<technical>'+tech.join('')+'</technical>');
  const content=e.isRest?'<rest/>':(index?'<chord/>':'')+pitch(head,head.name||(!e.chord?e.l:''));
  return '<note>'+content+'<duration>'+ticks(d)+'</duration>'+(stopTie?'<tie type="stop"/>':'')+(!e.isRest&&arts.includes('tie')?'<tie type="start"/>':'')+
   '<voice>'+voice+'</voice>'+(base?'<type>'+base[1]+'</type>'+dot+triplet:'')+
   (arts.includes('up')||arts.includes('down')?'<stem>'+(arts.includes('up')?'up':'down')+'</stem>':'')+
   (arts.includes('bb')||arts.includes('bc')||arts.includes('be')?'<beam number="1">'+(arts.includes('bb')?'begin':arts.includes('be')?'end':'continue')+'</beam>':'')+
   (notations.length?'<notations>'+notations.join('')+'</notations>':'')+'</note>';
 };
 const voices=[score.notes,...(score.notes2?.length?[score.notes2]:[])];
 const meters=score.meters||[],key=score.key||0;
 let body='';
 meters.forEach((m,i)=>{
  const prev=meters[i-1],change=!prev||String(prev.time)!==String(m.time);
  const marks=score.notes.filter(e=>e.at>=m.start-1e-6&&e.at<m.start+m.length-1e-6).flatMap(e=>e.arts||[]);
  body+='<measure number="'+(i+1)+'">';
  if(!i||change)body+='<attributes>'+(!i?'<divisions>'+divisions+'</divisions><key><fifths>'+key+'</fifths><mode>'+(/m(?:in|inor)?$/.test(score.keyName||'')?'minor':'major')+'</mode></key>':'')+
   '<time><beats>'+m.time[0]+'</beats><beat-type>'+m.time[1]+'</beat-type></time>'+
   (!i?'<clef><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef><transpose><diatonic>0</diatonic><chromatic>0</chromatic><octave-change>-1</octave-change></transpose>':'')+'</attributes>';
  if(!i&&score.bpm)body+='<direction><sound tempo="'+score.bpm+'"/></direction>';
  if(marks.includes('rs'))body+='<barline location="left"><repeat direction="forward"/></barline>';
  voices.forEach((v,vi)=>{
   if(vi)body+='<backup><duration>'+ticks(m.length)+'</duration></backup>';
   v.filter(e=>e.at>=m.start-1e-6&&e.at<m.start+m.length-1e-6).forEach(e=>{
    const previous=v[v.indexOf(e)-1],tied=previous?.arts?.includes('tie')&&Math.abs(previous.at+previous.d-e.at)<1e-5;
    const slur=!!previous?.arts?.some(a=>['h','p_slur','slur'].includes(a));
    const dyn=(e.arts||[]).find(a=>['ppp','pp','p_dyn','mp','mf','f','ff','fff','sfz','fp'].includes(a));
    if(dyn)body+='<direction><direction-type><dynamics><'+(dyn==='p_dyn'?'p':dyn)+'/></dynamics></direction-type></direction>';
    (e.grace||[]).forEach(h=>{
     body+='<note><grace slash="yes"/>'+pitch(h,h.name)+'<voice>'+(vi+1)+'</voice><type>eighth</type>'+
      '<notations><technical><string>'+h.str+'</string><fret>'+h.fret+'</fret></technical></notations></note>';
    });
    if(e.isRest)body+=note(e,vi+1,null,0);
    else (e.chord||[e]).forEach((h,j)=>{body+=note(e,vi+1,h,j,!!(tied&&(previous.chord||[previous]).some(p=>p.midi===h.midi)),slur&&j===0)});
   });
  });
  if(marks.includes('re'))body+='<barline location="right"><repeat direction="backward"/></barline>';
  else {
   const style=marks.includes('barfinal')?'light-heavy':marks.includes('bardouble')?'light-light':marks.includes('bardashed')?'dashed':'';
   if(style)body+='<barline location="right"><bar-style>'+style+'</bar-style></barline>';
  }
  body+='</measure>';
 });
 const metadata='<identification>'+(score.composer?'<creator type="composer">'+esc(score.composer)+'</creator>':'')+
  '<miscellaneous><miscellaneous-field name="guitar-app-tuning">'+esc(score.tuning||'standard')+'</miscellaneous-field>'+
  '<miscellaneous-field name="guitar-app-voices">'+(score.polyphonic?'polyphonic':'accompaniment')+'</miscellaneous-field></miscellaneous></identification>';
 return '<?xml version="1.0" encoding="utf-8"?>\n<score-partwise version="4.0"><work><work-title>'+esc(score.title)+'</work-title></work>'+metadata+
  '<part-list><score-part id="P1"><part-name>Classical guitar</part-name><score-instrument id="I1"><instrument-name>Classical guitar</instrument-name></score-instrument></score-part></part-list><part id="P1">'+body+'</part></score-partwise>';
}
const api={convert,exportScore};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.GuitarMusicXML=api;
})(typeof window!=='undefined'?window:globalThis);
