import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
const root=path.resolve(import.meta.dirname,'public');
const port=Number(process.env.PORT)||4173;
const publicUrl=process.env.RENDER_EXTERNAL_URL||process.env.PUBLIC_URL;
let state={},frame=null,frameAt=0,reference=null; const clients=new Set();let frameSequence=0;const frameWaiters=new Set();
function shapeSelection(state){return JSON.stringify([state.strokes,state.paths,state.areaPreset,state.damageSelection,state.exampleArea,state.damageMarginPx]);}
http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');
if(u.pathname==='/health'){res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({status:'ok'}));return;}
if(u.pathname==='/info'){res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({phoneUrls:publicUrl?[publicUrl]:Object.values(os.networkInterfaces()).flat().filter(n=>n.family==='IPv4'&&!n.internal).map(n=>'http://'+n.address+':'+port)}));return;}
if(u.pathname==='/reference'&&req.method==='GET'){if(!reference){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'}).end(reference);return;}
if(u.pathname==='/events'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});res.write(`data: ${JSON.stringify(state)}\n\n`);clients.add(res);const heartbeat=setInterval(()=>res.write(': keep-alive\n\n'),20000);req.on('close',()=>{clearInterval(heartbeat);clients.delete(res);});return;}
if(req.method==='POST'&&['/state','/frame','/reference','/calibration','/shape'].includes(u.pathname)){let chunks=[],size=0;for await(const c of req){size+=c.length;if(size>3e6){res.writeHead(413).end();return;}chunks.push(c);}const b=Buffer.concat(chunks);if(u.pathname==='/calibration'){
 const cal=JSON.parse(b);
 if(!state.paths||!Array.isArray(cal.corners)||cal.corners.length!==4||!cal.corners.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))){res.writeHead(400).end();return;}
 state={...state,cal:{x:0,y:0,scale:1,corners:cal.corners}};
 for(const c of clients)c.write(`data: ${JSON.stringify(state)}\n\n`);
}else if(u.pathname==='/shape'){
 const shape=JSON.parse(b);
 if(!state.areaSet||state.step<3||state.step>6||shape.selection!==shapeSelection(state)){res.writeHead(409).end();return;}
 if(![shape.edges,shape.target].every(v=>Array.isArray(v)&&v.length===4&&v.every(Number.isFinite)&&v[0]>=0&&v[1]<=786&&v[0]<v[1]&&v[2]>=0&&v[3]<=1200&&v[2]<v[3])){res.writeHead(400).end();return;}
 state={...state,savedShape:{edges:shape.edges,target:shape.target}};
 for(const c of clients)c.write(`data: ${JSON.stringify(state)}\n\n`);
}else if(u.pathname==='/state'){const incoming=JSON.parse(b); if(state.cal&&incoming.role!=='projector')incoming.cal=state.cal;incoming.savedShape=incoming.areaSet&&shapeSelection(incoming)===shapeSelection(state)?state.savedShape||null:null;state=incoming;for(const c of clients)c.write(`data: ${JSON.stringify(state)}\n\n`);}else if(u.pathname==='/reference'){reference=b;}else{frame=b;frameAt=Date.now();frameSequence++;for(const wake of [...frameWaiters])wake();}res.writeHead(204).end();return;}
if(u.pathname==='/frame'){
 const send=()=>{if(!frame||Date.now()-frameAt>3000){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store','X-Frame-Sequence':String(frameSequence),'X-Frame-Age':String(Date.now()-frameAt)}).end(frame);};
 if(u.searchParams.has('after')&&Number(u.searchParams.get('after'))>=frameSequence){
  let timer;const wake=()=>{clearTimeout(timer);frameWaiters.delete(wake);if(!res.destroyed)send();};
  frameWaiters.add(wake);timer=setTimeout(()=>{frameWaiters.delete(wake);if(!res.destroyed)res.writeHead(204,{'Cache-Control':'no-store'}).end();},1000);
  res.on('close',()=>{clearTimeout(timer);frameWaiters.delete(wake);});return;
 }
 send();return;
}
let file=path.resolve(root,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}let data=await readFile(file);res.writeHead(200,{'Content-Type':({'html':'text/html','js':'text/javascript','css':'text/css','svg':'image/svg+xml','gif':'image/gif','png':'image/png'})[file.split('.').pop()]||'application/octet-stream'}).end(data);
}catch{res.writeHead(404).end('Not found');}}).listen(port,'0.0.0.0',()=>console.log('Mendy: '+(publicUrl||'http://localhost:'+port)));
