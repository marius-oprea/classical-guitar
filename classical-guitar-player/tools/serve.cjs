const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const root=path.resolve(__dirname,'..'),library=path.join(root,'library'),port=Number(process.env.PORT)||8765;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.txt':'text/plain','.otf':'font/otf','.woff2':'font/woff2','.woff':'font/woff','.json':'application/json','.svg':'image/svg+xml'};
const valid=name=>typeof name==='string'&&/^[a-zA-Z0-9_-]+\.txt$/.test(name);
const scorePath=name=>path.join(library,...(name.startsWith('review_')?['review',name]:[name]));
http.createServer(async(req,res)=>{
 const send=(status,body,type='text/plain')=>{res.writeHead(status,{'Content-Type':type+'; charset=utf-8','X-Content-Type-Options':'nosniff'});res.end(body)};
 if(req.headers.host!=='127.0.0.1:'+port&&req.headers.host!=='localhost:'+port)return send(403,'Invalid host');
 try{
  const url=new URL(req.url,'http://127.0.0.1:'+port);
  if(url.pathname==='/api/library'){
   await fs.mkdir(library,{recursive:true});
   if(req.method==='GET'){
    const names=(await fs.readdir(library)).filter(n=>/\.txt$/i.test(n)).sort();
    const reviews=await fs.readdir(path.join(library,'review')).catch(()=>[]);
    names.push(...reviews.filter(n=>/^review_.*\.txt$/i.test(n)).sort());
    return send(200,JSON.stringify(await Promise.all(names.map(async name=>({name,text:await fs.readFile(scorePath(name),'utf8')})))),'application/json');
   }
   if(!['POST','DELETE'].includes(req.method))return send(405,'Method not allowed');
   if(req.headers.origin!=='http://'+req.headers.host||!req.headers['content-type']?.startsWith('application/json'))return send(403,'Invalid origin');
   let body='';for await(const chunk of req){body+=chunk;if(body.length>2000000)return send(413,'Too large')}
   const {name,text}=JSON.parse(body);if(!valid(name))return send(400,'Invalid filename');
   const dest=scorePath(name);
   if(req.method==='DELETE')await fs.unlink(dest);
   else{if(typeof text!=='string')return send(400,'Invalid text');await fs.writeFile(dest,text,'utf8')}
   return send(200,'OK');
  }
  if(req.method!=='GET')return send(405,'Method not allowed');
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+path.sep))return send(403,'Forbidden');
  const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(data);
 }catch(e){send(e.code==='ENOENT'?404:400,'Unable to process request')}
}).listen(port,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+port;console.log('Guitar library: '+url);
 if(process.platform==='win32'&&!process.env.NO_OPEN)require('node:child_process').execFile('cmd.exe',['/c','start','',url]);
});
