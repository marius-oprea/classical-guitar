const fs=require('node:fs'),path=require('node:path');
const {convert}=require('./import-musicxml.cjs');
const names={
 '019':'Fundamentals of music notation',
 '020':'Notation examples','021':'Rhythm studies','023':'Open bass strings and Studies 1–3',
 '024':'Duets One and Two','025':'Open treble strings and Studies 4–6','026':'Studies 7–9 and Duet Three',
 '029':'First-string studies 10–12','030':'Duets Four and Five','031':'Second-string studies and Waltz in A Minor',
 '032':'Air, Study 15 and Duet Six','033':'Duet Seven','034':'Study 16, Spanish Melody and Prelude in C Major',
 '035':'Rhythm and two-voice examples','036':'Study in Two Voices and Au Clair de la Lune',
 '038':'Duet Eight','039':'Prelude in G Major','041':'6/8 examples and Study 17','042':'Duet Nine',
 '043':'March and Study 20','044':'Melancolia and pickup example','045':'Duet Ten - Fugue',
 '046':'Toccata, Minuet and C Major Scale','047':'Study 21, Fandango and Natural Scale',
 '048':'Variation on a Spanish Theme','051':'Two-note examples, Spanish Dance and Kings of Orient',
 '053':'Duet Eleven - Old French Air','054':'Prelude in A Minor and Chromatic Scale',
 '056':'Theme from Symphony No. 9 and English Folk Song','057':'Repeat marking examples',
 '058':'Allegro - Mauro Giuliani','059':'Ode to Joy and Spanish Waltz','060':'Andantino and Study 23',
 '061':'Duet Twelve - In the Hall of the Mountain King','062':'Hymn and Estudio','063':'Tarantella and Study 24',
 '064':'Duet Thirteen - Bourree','065':'Intermezzo and Prelude in C Major','066':'Greensleeves',
 '067':'Scale examples','068':'Chord examples','069':'American Folk Song - transpositions',
 '071':'Chromatic Study','072':'Studies 25 and 26','073':'Duet Fourteen - Bourree',
 '074':'Duet Fourteen - Bourree continuation','075':'Bar and half-bar examples','076':'Prelude in D Major',
 '077':'All Through the Night','079':'Moderato and English Dance','080':'Rondo - Rameau',
 '081':'Andante and Etude','082':'Etude - Carcassi','083':"Packington's Pound",
 '084':'Fur Elise and Scottish Folk Song','085':'Minuet in G and Lullaby','086':'Waltz in E Minor',
 '087':'Simple Gifts and Minuet','088':"Kemp's Jig",'089':'Italian Dance','090':'Bourree and Theme',
 '091':'Spanish Folk Song','092':'Catalonian Song','093':'Malaguena','094':'Malaguena continuation',
 '095':"Jesu, Joy of Man's Desiring"
};
const out=path.resolve(__dirname,'../library/review'),input=path.join(out,'source');
const report=[];
for(const f of fs.readdirSync(input).filter(x=>x.endsWith('.xml')).sort()){
 const m=f.match(/^(\d{3})(?:\.mvt(\d+))?\.xml$/);if(!m||!names[m[1]])continue;
 const xml=fs.readFileSync(path.join(input,f),'utf8'),page=+m[1]-1;
 const id='review_v1_p'+String(page).padStart(3,'0')+(m[2]?'_part'+m[2]:'');
 const title='Vol. 1 p. '+page+' - '+names[m[1]]+(m[2]?' (recognition segment '+m[2]+')':'');
 const parts=[...xml.matchAll(/<part\s+id="[^"]+"[\s\S]*?<\/part>/g)];
 const segments=parts.length>2?parts.map((p,i)=>({
  id:id+'_staff'+(i+1),title:title+' (recognition staff '+(i+1)+')',
  xml:xml.replace(/<part\s+id="[^"]+"[\s\S]*?<\/part>/g,()=>'' ).replace('</score-partwise>',p[0]+'</score-partwise>')
 })):[{id,title,xml}];
 for(const seg of segments)try{
  const r=convert(seg.xml,{title:seg.title,source:'Parkening Vol. 1, printed page '+page+'; OCR '+f,draft:true});
  const warning='# Recognition issues: '+(r.warnings.length?r.warnings.join('; '):'No duration warnings. Pitches and markings still need checking.')+'\n';
  fs.writeFileSync(path.join(out,seg.id+'.txt'),warning+r.text);
  report.push({id:seg.id,page,measures:r.measures,voices:r.voices,warnings:r.warnings.length});
 }catch(e){report.push({id:seg.id,page,skipped:e.message})}
}
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(report,null,2)+'\n');
console.log('Drafts',report.filter(r=>!r.skipped).length,'skipped',report.filter(r=>r.skipped).length);
console.log(report.filter(r=>r.skipped));
