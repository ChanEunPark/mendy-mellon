import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
const root=path.resolve(import.meta.dirname,'public');
let state={},frame=null,frameAt=0,reference=null; const clients=new Set();
http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');
if(u.pathname==='/info'){res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({phoneUrls:Object.values(os.networkInterfaces()).flat().filter(n=>n.family==='IPv4'&&!n.internal).map(n=>'http://'+n.address+':4173')}));return;}
if(u.pathname==='/reference'&&req.method==='GET'){if(!reference){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'}).end(reference);return;}
if(u.pathname==='/events'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});res.write(`data: ${JSON.stringify(state)}\n\n`);clients.add(res);req.on('close',()=>clients.delete(res));return;}
if(req.method==='POST'&&['/state','/frame','/reference'].includes(u.pathname)){let chunks=[],size=0;for await(const c of req){size+=c.length;if(size>3e6){res.writeHead(413).end();return;}chunks.push(c);}const b=Buffer.concat(chunks);if(u.pathname==='/state'){const incoming=JSON.parse(b); if(state.cal&&incoming.role!=='projector')incoming.cal=state.cal;state=incoming;for(const c of clients)c.write(`data: ${JSON.stringify(state)}\n\n`);}else if(u.pathname==='/reference'){reference=b;}else{frame=b;frameAt=Date.now();}res.writeHead(204).end();return;}
if(u.pathname==='/frame'){if(!frame||Date.now()-frameAt>3000){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store'}).end(frame);return;}
let file=path.resolve(root,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}let data=await readFile(file);res.writeHead(200,{'Content-Type':({'html':'text/html','js':'text/javascript','css':'text/css','svg':'image/svg+xml','gif':'image/gif','png':'image/png'})[file.split('.').pop()]||'application/octet-stream'}).end(data);
}catch{res.writeHead(404).end('Not found');}}).listen(4173,'0.0.0.0',()=>console.log('Mendy: http://localhost:4173'));
