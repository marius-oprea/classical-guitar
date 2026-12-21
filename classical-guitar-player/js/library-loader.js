(function(){
 const setup=document.getElementById('librarySetup'),message=document.getElementById('libraryMessage');
 let directory=null,reviewDirectory=null,started=false;
 function loadApp(entries){
  const scores=Object.fromEntries(entries.map(e=>[e.name.replace(/\.txt$/i,''),e.text]));
  if(started){
   if(window.replaceGuitarLibrary)window.replaceGuitarLibrary(scores);
   else Object.assign(window.GUITAR_LIBRARY,scores);
   return;
  }
  started=true;
  window.GUITAR_LIBRARY=scores;
  const app=document.createElement('script');app.src='js/app.js';
  app.onload=()=>{const fonts=document.createElement('script');fonts.src='js/font-loader.js';document.body.appendChild(fonts)};
  document.body.appendChild(app);
 }
 async function request(method,name,text){
  const r=await fetch('/api/library',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify({name,text})});
  if(!r.ok)throw Error(await r.text());
 }
 window.libraryStore={
  async write(key,text){
   const name=key+'.txt';
   if(location.protocol!=='file:')return request('POST',name,text);
   if(!directory)throw Error('Choose a writable library folder using a supported browser.');
   const folder=key.startsWith('review_')?(reviewDirectory||await directory.getDirectoryHandle('review',{create:true})):directory;
   const f=await folder.getFileHandle(name,{create:true}),w=await f.createWritable();await w.write(text);await w.close();
  },
  async remove(key){
   if(location.protocol!=='file:')return request('DELETE',key+'.txt');
   if(!directory)throw Error('This folder was opened read-only.');
   const folder=key.startsWith('review_')?reviewDirectory:directory;
   if(!folder)throw Error('The review folder is unavailable.');
   await folder.removeEntry(key+'.txt');
  }
 };
 document.getElementById('chooseLibrary').onclick=async()=>{
  try{
   if(window.showDirectoryPicker){
    directory=await window.showDirectoryPicker({mode:'readwrite'});
    const entries=[];
    for await(const [name,h] of directory.entries())if(h.kind==='file'&&/\.txt$/i.test(name))entries.push({name,text:await (await h.getFile()).text()});
    reviewDirectory=null;
    try{
     reviewDirectory=await directory.getDirectoryHandle('review');
     for await(const [name,h] of reviewDirectory.entries())if(h.kind==='file'&&/^review_.*\.txt$/i.test(name))
      entries.push({name,text:await (await h.getFile()).text()});
    }catch(e){if(e.name!=='NotFoundError')throw e}
    setup.hidden=true;
    loadApp(entries.sort((a,b)=>a.name.localeCompare(b.name)));
   }else document.getElementById('libraryFiles').click();
  }catch(e){if(e.name!=='AbortError')message.textContent=e.message}
 };
 document.getElementById('libraryFiles').onchange=async e=>{
  const entries=await Promise.all([...e.target.files].filter(f=>/\.txt$/i.test(f.name)&&
   (f.webkitRelativePath.split('/').length<=2||/\/review\/review_[^/]+\.txt$/i.test('/'+f.webkitRelativePath)))
   .map(async f=>({name:f.name,text:await f.text()})));
  setup.hidden=true;
  loadApp(entries);
 };
 if(location.protocol==='file:'){
  setup.hidden=false;
  message.textContent='You can create and download scores now. Choose a library folder to load or save files.';
  loadApp([]);return;
 }
 fetch('/api/library').then(r=>{if(!r.ok)throw Error('Start the local library server.');return r.json()})
  .then(loadApp).catch(e=>{setup.hidden=false;message.textContent=e.message;loadApp([])});
})();
