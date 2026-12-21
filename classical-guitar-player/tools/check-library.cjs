// Exercise the same parser used by the app without starting a browser.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const prefix=app.slice(0,app.indexOf('const ARTIFACT_LABELS='));
const parser=app.slice(app.indexOf('function parseTempo('),app.indexOf('function retuneSong('));
const ctx=vm.createContext({window:{}});
vm.runInContext(prefix+parser,ctx);
const parse=vm.runInContext('parse',ctx);
let failed=0;
for(const name of fs.readdirSync(path.join(root,'library')).filter(n=>/\.txt$/i.test(n)).sort()){
 try{
  const score=parse(fs.readFileSync(path.join(root,'library',name),'utf8'));
  console.log('OK',name,score.notes.length,'events');
 }catch(e){
  if(!name.startsWith('parkening-vol1-')){
   try{parse(fs.readFileSync(path.join(root,'library',name),'utf8'),{strictMeasures:false});
    console.warn('WARN',name,'legacy measure lengths:',e.message);continue;
   }catch{}
  }
  failed++;console.error('FAIL',name,e.message)
 }
}
try{if(parse('title: Sharp test\ntime: 4/4\nkey: G\nF#4:4 |').notes[0].midi!==66)throw Error('wrong pitch')}
catch(e){failed++;console.error('FAIL sharp test',e.message)}
process.exitCode=failed?1:0;
