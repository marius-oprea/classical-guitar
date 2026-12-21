const fs=require('node:fs');
const {convert}=require('../js/musicxml.js');
const [input,output,...args]=process.argv.slice(2);
if(!input||!output){console.error('Usage: node tools/import-musicxml.cjs input.xml output.txt [title]');process.exitCode=1}
else try{
 const r=convert(fs.readFileSync(input,'utf8'),{title:args.join(' ')||'Imported guitar score',source:input,draft:true});
 fs.writeFileSync(output,r.text);console.log(r.measures+' measures, '+r.voices+' voices');r.warnings.forEach(w=>console.warn(w));
}catch(e){console.error(e.message);process.exitCode=1}
