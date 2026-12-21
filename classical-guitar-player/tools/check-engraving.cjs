// Run the actual application against a lightweight DOM and animation clock.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const library=Object.fromEntries(fs.readdirSync(path.join(root,'library')).filter(n=>n.endsWith('.txt'))
 .map(n=>[n.slice(0,-4),fs.readFileSync(path.join(root,'library',n),'utf8')]));
if(process.argv.includes('--review')){
 const dir=path.join(root,'library/review');
 for(const n of fs.readdirSync(dir).filter(n=>n.endsWith('.txt')))library[n.slice(0,-4)]=fs.readFileSync(path.join(dir,n),'utf8');
}
class Element{
 constructor(tag='g'){this.tagName=tag.toUpperCase();this.attrs={};this.children=[];this.style={};this.value='';this.title='';this.checked=false;this.options=this.children;
  const classes=new Set();this.classList={add:(...v)=>v.forEach(x=>classes.add(x)),remove:(...v)=>v.forEach(x=>classes.delete(x)),
   toggle:(x,force)=>{const on=force===undefined?!classes.has(x):force;on?classes.add(x):classes.delete(x);return on},
   contains:x=>classes.has(x)};this.classes=classes;
 }
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='class'){this.classes.clear();String(v).split(/\s+/).forEach(x=>this.classes.add(x))}}
 getAttribute(k){return this.attrs[k]??null}
 appendChild(e){this.children.push(e);e.parent=this;return e}
 removeChild(e){this.children.splice(this.children.indexOf(e),1)}
 get firstChild(){return this.children[0]||null}
 querySelectorAll(sel){const cs=sel.split(',').map(s=>s.trim().replace(/^\./,''));const out=[];
  const visit=e=>{if(cs.some(c=>e.classes.has(c)))out.push(e);e.children.forEach(visit)};
  this.children.forEach(visit);return out;
 }
 querySelector(sel){return this.querySelectorAll(sel)[0]||new Element()}
 addEventListener(){} setPointerCapture(){} focus(){} setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b}
 setRangeText(t,a,b,mode){this.value=this.value.slice(0,a)+t+this.value.slice(b);this.selectionStart=mode==='select'?a:a+t.length;this.selectionEnd=a+t.length}
 getBoundingClientRect(){return {width:1120}}
}
const ids=new Map();
for(const m of html.matchAll(/<([\w-]+)\b[^>]*\bid="([^"]+)"[^>]*>/g)){
 const e=new Element(m[1]);e.checked=/\bchecked\b/.test(m[0]);e.value=(m[0].match(/\bvalue="([^"]*)"/)||[])[1]||'';ids.set(m[2],e);
}
const document={getElementById:id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id)},
 createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),querySelectorAll:()=>[],addEventListener(){},body:new Element('body')};
let clock=0,raf=null;
const window={GUITAR_LIBRARY:library,addEventListener(){},removeEventListener(){}};
class HTMLSelectElement{
 get value(){return this._value||''}set value(v){this._value=String(v)}
 get disabled(){return !!this._disabled}set disabled(v){this._disabled=!!v}
}
const ctx=vm.createContext({window,document,HTMLSelectElement,console,performance:{now:()=>clock},requestAnimationFrame:f=>{raf=f},
 setTimeout:()=>0,clearTimeout(){},Math,Map,Set});
const run=s=>vm.runInContext(s,ctx);
run(fs.readFileSync(path.join(root,'js/glyph-paths.js'),'utf8'));
run(fs.readFileSync(path.join(root,'js/score-diagnostics.js'),'utf8'));
run(fs.readFileSync(path.join(root,'js/app.js'),'utf8').replace('loadNylonSamples();',''));
// Verify that diagnostics identify independent errors and their source locations.
const diagnosticText='time: 4/4\n[1] E2:2 |\n[2] H3:1 E3:0 |\nv2:\n[2] r:5 |';
const diagnosticIssues=run('analyzeScoreDiagnostics('+JSON.stringify(diagnosticText)+')');
assert(diagnosticIssues.some(i=>i.measure==='1'&&i.line===2&&i.message.includes('2 beats')));
assert(diagnosticIssues.filter(i=>i.measure==='2'&&i.line===3&&i.severity==='error').length===2);
assert(diagnosticIssues.some(i=>i.voice===2&&i.measure==='2'&&i.message.includes('Remove 1 beats')));
assert(diagnosticIssues.every(i=>i.end>i.start&&i.start>=0));
assert.equal(run("analyzeScoreDiagnostics('time: 6/8\\n[1] E2:1.5 r:1.5 |').length"),0);
const mixed='title: Mixed meter\ntime: 4/4\n[1] E2:4@bardouble |\n[2] {3/4} A2:3 |\n[3] B2:3 |\n[4] {6/8} C3:1.5 D3:1.5 |\nv2:\n[1] E3:4 |\n[2] E3:3 |\n[3] E3:3 |\n[4] E3:3 |';
run('LIB.mixedMeter='+JSON.stringify(mixed)+'; loadSong("mixedMeter")');
assert.equal(run('analyzeScoreDiagnostics(LIB.mixedMeter).length'),0);
assert.equal(run('JSON.stringify(SCORE_METERS.map(m=>[m.start,m.length]))'),'[[0,4],[4,3],[7,3],[10,3]]');
assert.equal(run('scoreLayout.measures.length'),4);
assert.equal(run('END'),13);
assert.equal(run('EV.filter(e=>e.voice===1).at(-1).s'),11.5);
assert.equal(run('SCORE_METERS[3].time.join("/")'),'6/8');
assert.equal(run('parse(LIB.mixedMeter,{strictMeasures:true}).notes2.at(-1).at'),10);
assert.throws(()=>run('parse("time: 4/4\\n[1] E2:4 |\\n[2] {3/4} E2:4 |",{strictMeasures:true})'),/Measure 2/);
run('renderEditorStaff(LIB.mixedMeter); seekScoreToBeat(7)');
assert.equal(run('playbackRow'),0);
assert.equal(run('formatMeasuresInText(LIB.mixedMeter)'),mixed);
run('ed.readOnly=false; ed.value="time: 4/4\\n[1] E2:4 |\\n[2] A2:3 |\\n[3] B2:3 |"; ed.selectionStart=ed.value.indexOf("A2"); $("ts").onchange({target:{value:"3/4"}})');
assert(run('ed.value.includes("[2] {3/4}")'));
assert.equal(run('parse(ed.value,{strictMeasures:true}).meters[2].time.join("/")'),'3/4');
assert.equal(run('meterCursor().index'),1);
run('ed.value=LIB.mixedMeter; selectedEditorNoteIdx=1; editSelectedPreviewToken(t=>toggleNoteMark(t,"@i"))');
assert(run('ed.value.includes("[2] {3/4} A2:3@i")'));
run('editSelectedPreviewToken(t=>toggleNoteMark(t,"@m"))');
assert(run('ed.value.includes("A2:3@m")&&!ed.value.includes("A2:3@i")'));
run('editSelectedPreviewToken(t=>toggleNoteMark(t,"@m"))');
assert(run('ed.value.includes("A2:3 |")'));
run('selectedEditorNoteIdx=-2; editSelectedPreviewToken(t=>changeNoteDuration(t,2))');
assert(run('ed.value.includes("[2] E3:2 |")'));
run('selectedEditorNoteIdx=null;');
assert.equal(run('toggleNoteMark("E2@tempo_Adagio","@tempo_Allegro")'),'E2@tempo_Allegro');
run('LIB.tempoTest="time: 4/4\\ntempo: 120\\n[1] E2@tempo_Andante A2 B2@tempo_Allegro C3 |"; loadSong("tempoTest")');
assert(Math.abs(run('PLAYTOTAL')-(2*120/84+2*120/132))<1e-6);
delete library.tempoTest;
run('ed.value="";');
run('loadSong("parkening-vol1-duet-01")');
for(const name of Object.keys(library)){
 run('loadSong('+JSON.stringify(name)+')');
 run('paperPage=0; renderEditorStaff(LIB['+JSON.stringify(name)+'])');
 const result=run(`({
  rows:scoreLayout.rows.map(r=>({start:r.start,end:r.end,width:r.bars.reduce((s,b)=>s+b.width,0)})),
  notes:EV.filter(e=>e.voice!==2).map(e=>({x:e._engraveX,bar:meterAtBeat(SCORE_METERS,e.s).i,rest:!!e.isRest})),
  bounds:scoreLayout.measures.map(b=>[b.x,b.x+b.width]),
  teacher:EV.filter(e=>e.voice===2).length,
  studentPlayed:PLAY_EV.filter(e=>e.voice===1).length,
  teacherPlayed:PLAY_EV.filter(e=>e.voice===2).length
 })`);
 assert(result.rows.every(r=>r.width>0&&r.width<=848+1e-5),name+' row width');
 const beams=run(`[...new Set(EV.filter(e=>e.voice!==2&&e._bm).map(e=>e._bm.grp))].map(g=>g.stems.map(s=>({
  x:s.x,head:s.headY,tip:Number(s.line.getAttribute('y2'))
 })))`);
 for(const group of beams){
  const a=group[0],b=group[group.length-1],sign=Math.sign(a.head-a.tip);
  for(const s of group){
   assert((s.head-s.tip)*sign>=29.9,name+' short or reversed beamed stem');
   const line=a.tip+(b.tip-a.tip)*(s.x-a.x)/(b.x-a.x);
   assert(Math.abs(s.tip-line)<1e-5,name+' disconnected beam');
  }
 }
 for(const n of result.notes){const [a,b]=result.bounds[n.bar];assert(n.x>a&&n.x<b,name+' note outside measure')}
 if(result.teacher){assert(result.teacherPlayed>0&&result.studentPlayed>0,name+' duet audio');}
 const score=document.getElementById('score'),preview=document.getElementById('editorStaff');
 function checkStems(rootEl){
  for(const stem of rootEl.querySelectorAll('.stem')){
   const x=+stem.attrs.x1,y=+stem.attrs.y1;
   if(x!==+stem.attrs.x2)continue; // grace-note slash
   const attached=stem.parent.children.filter(e=>e.classes.has('engraved-head')).some(e=>{
    const m=/translate\(([-\d.]+) ([-\d.]+)\)/.exec(e.attrs.transform||'');
    return m&&Math.abs(+m[1]-x)<=8&&Math.abs(+m[2]-y)<=6;
   });
   assert(attached,name+' detached stem');
  }
 }
 checkStems(score);
 let previewHeads=0;
 const pages=run('paperPageCount');
 for(let p=0;p<pages;p++){
  run('paperPage='+p+'; renderEditorStaff(LIB['+JSON.stringify(name)+'])');
  checkStems(preview);previewHeads+=preview.querySelectorAll('.engraved-head').length;
 }
 assert.equal(previewHeads,score.querySelectorAll('.engraved-head').length,name+' preview/playback heads');
 console.log('OK',name,result.rows.length+' rows');
}
// Advance the real animation frame across a row boundary without audio output.
run("loadSong('parkening-vol1-duet-01'); playEventHeads=()=>{}; audio=()=>{}; start()");
const rowStates=new Set();
for(let i=0;i<2000&&run('playing');i++){
 clock+=100;const f=raf;raf=null;if(f)f(clock);
 rowStates.add(run('playbackRow'));
}
assert.equal(run('playing'),false,'playback ends');
assert.equal(rowStates.size,run('scoreLayout.rows.length'),'all rows played');
assert.equal(run('nextI'),run('PLAY_EV.length'),'all notes scheduled');
assert.equal(run('flagCount(.5)'),1);
assert.equal(run('flagCount(.375)'),2);
assert.equal(run('flagCount(2/3)'),0);
run('start()');assert(run('t<0 && playbackRow===0'),'replay starts with count-in');
run('stop()');
run('pageStaffMode.checked=false; seekScoreToBeat(scoreLayout.rows[1].start); render()');
assert.equal(run('playbackRow'),1,'manual row navigation');
assert(run("gm.getAttribute('transform').startsWith('translate(')"),'scrolling score transform');
run('pageStaffMode.checked=true; render()');
assert(run("phLine.getAttribute('x1')!==null"),'moving playhead');
run(`LIB.repeatTest='title: Repeat test\\ntime: 4/4\\n[1] 1.0:4@rs |\\n[2] 1.1:4@re |\\n[3] 1.3:4 |';
 loadSong('repeatTest')`);
assert(run('PLAYTOTAL>END'),'repeat is included in playback');
run("loadSong('p1_prelude_c_arp')");
const eighthGaps=run('EV.slice(0,8).slice(1).map((e,i)=>e._engraveX-EV[i]._engraveX)');
assert(Math.max(...eighthGaps)<40,'arpeggio eighths should remain compact');
assert(Math.max(...eighthGaps)-Math.min(...eighthGaps)<1e-5,'arpeggio eighths should be evenly spaced');
// Simultaneous notes share a label; nearby onsets occupy separate lanes.
const namePlan=run(`planNoteNameLabels([
 {s:0,l:'E2',idx:0},{s:0,l:'B3',idx:1},{s:0,l:'E2',idx:2},
 {s:0.5,l:'F#3',idx:3},{s:1,l:'G3',idx:4},{s:2,isRest:true,l:'A3'}
 ],e=>20+e.s*15,0,100)`);
assert.equal(namePlan.labels.length,3,'one label per onset, excluding rests');
assert.equal(namePlan.labels[0].text,'E2 / B3','simultaneous notes are deduplicated');
assert(namePlan.lanes>1,'crowded labels use additional lanes');
for(let i=0;i<namePlan.labels.length;i++)for(let j=i+1;j<namePlan.labels.length;j++){
 const a=namePlan.labels[i],b=namePlan.labels[j];
 if(a.lane===b.lane)assert(Math.abs(a.x-b.x)>=Math.max(9,a.text.length*4.6+3)+Math.max(9,b.text.length*4.6+3)+4-1e-6,'labels overlap');
}
const chordPlan=run(`planNoteNameLabels([{s:0,l:'E2/G3/B3/D4/F#4/A4'}],()=>50,0,100)`);
assert(chordPlan.labels.length>1,'long chord names wrap');
run('$("paperZoom").value="150"; renderEditorStaff(LIB.p1_prelude_c_arp)');
assert(run('editorStaff.getAttribute("style").includes("width:150%")'));
run('$("paperZoom").value="100"; renderEditorStaff(LIB.p1_prelude_c_arp)');
assert(run('editorStaff.getAttribute("style").includes("width:100%")'));
console.log('OK continuous playback, duet audio, replay and preview zoom');
// MusicXML round trips preserve sounding pitches, rhythm, tuning and meter.
const xmlApi=require('../js/musicxml.js');
const xmlFixture='title: Round trip\ntime: 4/4\nkey: Em\ntuning: dropD\ntempo: 84\nvoices: polyphonic\n'+
 '[1] (6.0,4.2,3.0):2 E4:2 |\n[2] {3/4} G3:1 A3:2 |\nv2:\n[1] E3:4 |\n[2] D3:3 |';
const original=run('parse('+JSON.stringify(xmlFixture)+')');
const xml=xmlApi.exportScore(original),imported=xmlApi.convert(xml,{pitchMode:'auto'});
const modelApi=require('../js/score-model.js'),model=modelApi.fromParsed(original);
assert.equal(model.measures.length,2,'structured score measures');
assert.equal(model.measures[0].voices[0][0].heads[0].writtenMidi,model.measures[0].voices[0][0].heads[0].midi+12);
assert.equal(xmlApi.exportScore(model),xml,'structured model exports consistently');
const round=run('parse('+JSON.stringify(imported.text)+')');
const musical=s=>JSON.stringify([s.time,s.key,s.tuning,s.polyphonic,s.meters.map(m=>m.time),
 ...[s.notes,s.notes2].map(v=>v.map(e=>[e.at,e.d,e.isRest?[]:(e.chord||[e]).map(h=>h.midi)]))]);
assert.equal(musical(round),musical(original),'MusicXML musical round trip');
assert.equal(round.keyName,'Em');
assert.equal(run("paginateScoreRows([{bars:[{i:0}]},{bars:[{i:4}]},{bars:[{i:8}]}],1000,100,'5').length"),2);
const transposed=run("transposeScoreRange('time: 4/4\\n[1] E3:4 |',0,0,2)");
assert(transposed.text.includes('F#3:4'),'transpose whole score');
console.log('OK MusicXML round trip, pagination and transpose');
