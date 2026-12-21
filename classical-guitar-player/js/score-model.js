// A measure-based interchange model. Pitches are sounding MIDI numbers;
// written guitar pitches are one octave higher.
(function(root){
 function fromParsed(score){
  const copyHead=h=>({midi:h.midi,writtenMidi:h.midi+12,str:h.str,fret:h.fret,name:h.name});
  const voices=[score.notes,...(score.notes2?.length?[score.notes2]:[])];
  const measures=(score.meters||[]).map(m=>({
   number:m.i+1,start:m.start,length:m.length,time:[...m.time],
   voices:voices.map(list=>list.filter(e=>e.at>=m.start-1e-6&&e.at<m.start+m.length-1e-6).map(e=>({
    offset:e.at-m.start,duration:e.d,rest:!!e.isRest,
    heads:e.isRest?[]:(e.chord||[e]).map(copyHead),
    marks:[...(e.arts||[])],label:e.l||'',
    grace:(e.grace||[]).map(copyHead)
   })))
  }));
  return {version:1,title:score.title,composer:score.composer||'',tempo:score.bpm||0,
   key:score.key||0,keyName:score.keyName||'',tuning:score.tuning||'standard',
   polyphonic:!!score.polyphonic,measures};
 }
 function toParsed(model){
  const voices=[[],[]],meters=model.measures.map((m,i)=>{
   m.voices.forEach((list,vi)=>list.forEach(e=>{
    const heads=e.heads.map(h=>({midi:h.midi,str:h.str,fret:h.fret,name:h.name}));
    const head=heads[0]||{};
    const n={...head,at:m.start+e.offset,d:e.duration,isRest:e.rest,arts:[...e.marks],l:e.label};
    if(heads.length>1)n.chord=heads;
    if(e.grace?.length)n.grace=e.grace.map(h=>({...h}));
    voices[vi].push(n);
   }));
   return {i,start:m.start,length:m.length,time:[...m.time]};
  });
  return {title:model.title,composer:model.composer,bpm:model.tempo,key:model.key,keyName:model.keyName,
   tuning:model.tuning,polyphonic:model.polyphonic,meters,notes:voices[0],notes2:voices[1]};
 }
 const api={fromParsed,toParsed};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.GuitarScoreModel=api;
})(typeof window!=='undefined'?window:globalThis);
