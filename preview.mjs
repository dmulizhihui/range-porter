import http from 'node:http';
import {readFile} from 'node:fs/promises';
const types={html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',json:'application/json',svg:'image/svg+xml',png:'image/png',txt:'text/plain',woff2:'font/woff2'};
const port=Number(process.env.PORT||52148);
const server=http.createServer(async(req,res)=>{
 const p=req.url.split('?')[0].replace(/^\/$/,'/index.html');
 const ext=p.split('.').pop();
 if(!/^\/[a-z0-9/_-]+\.[a-z0-9]+$/i.test(p)||!Object.hasOwn(types,ext)||!['HEAD','GET'].includes(req.method))return res.writeHead(404).end();
 try{
  const data=await readFile(new URL('./dist'+p,import.meta.url));
  res.writeHead(200,{'Content-Type':types[ext],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(req.method==='HEAD'?undefined:data);
 }catch{res.writeHead(404).end()}
});
server.listen(port,'127.0.0.1',()=>console.log('Listening at http://127.0.0.1:'+port+'/'));
