// Use the bundled fonts in both hosted and double-clicked (file:) installations.
(function(){
  const optionsToggle=document.getElementById('playbackOptionsToggle');
  const options=document.getElementById('playbackOptions');
  optionsToggle.addEventListener('click',function(){
    options.hidden=!options.hidden;
    optionsToggle.setAttribute('aria-expanded',String(!options.hidden));
    optionsToggle.textContent=options.hidden?'Settings ▾':'Settings ▴';
  });
  let generation=0, offline=false;
  function applyFont(){
    const id=++generation;
    document.body.dataset.engravingFont='leland';
    document.body.classList.remove('music-font-ready');
    const family=(offline?'Local ':'')+'Leland';
    const notes=family;
    if(!document.fonts || !document.fonts.load) return;
    const families=Array.from(new Set([family,notes]));
    Promise.all(families.map(function(name){return document.fonts.load('40px "'+name+'"')})).then(function(loaded){
      if(id!==generation || loaded.some(function(list){return !list.length})) return;
      document.body.style.setProperty('--music-font','"'+family+'"');
      document.body.style.setProperty('--note-font','"'+notes+'"');
      document.body.classList.add('music-font-ready');
    }).catch(function(){ /* Keep vector notation visible. */ });
  }
  if(location.protocol==='file:' && typeof FontFace!=='undefined'){
    const script=document.createElement('script');
    script.src='js/offline-font-data.js';
    script.onload=function(){
      const data=window.GuitarOfflineFonts;
      if(!data){applyFont();return}
      const faces=data.map(function(entry){
        const bytes=Uint8Array.from(atob(entry.data),function(c){return c.charCodeAt(0)});
        const face=new FontFace('Local '+entry.family,bytes.buffer,{style:entry.style,weight:entry.weight});
        document.fonts.add(face);
        return face.load().then(function(){return true},function(){return false});
      });
      delete window.GuitarOfflineFonts;
      Promise.all(faces).then(function(results){
        offline=results.every(Boolean);
        if(offline) document.body.style.setProperty('--score-text-font','"Local Academico"');
        applyFont();
      });
    };
    script.onerror=applyFont;
    document.head.appendChild(script);
  }else applyFont();
})();
