// Fit a planar transform from four measured point pairs in normalized coordinates.
const unitCorners=[[0,0],[1,0],[1,1],[0,1]];
function fitPlane(source,target){
 const rows=[];
 source.forEach(([x,y],i)=>{
  const [u,v]=target[i];
  rows.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]);
 });
 for(let col=0;col<8;col++){
  let pivot=col;
  for(let i=col+1;i<8;i++)if(Math.abs(rows[i][col])>Math.abs(rows[pivot][col]))pivot=i;
  [rows[col],rows[pivot]]=[rows[pivot],rows[col]];
  const d=rows[col][col];
  if(Math.abs(d)<1e-9)return null;
  for(let k=col;k<=8;k++)rows[col][k]/=d;
  for(let i=0;i<8;i++){
   if(i===col)continue;
   const factor=rows[i][col];
   for(let k=col;k<=8;k++)rows[i][k]-=factor*rows[col][k];
  }
 }
 return rows.map(row=>row[8]);
}
function mapPlane(q,[x,y]){
 const d=q[6]*x+q[7]*y+1;
 return [(q[0]*x+q[1]*y+q[2])/d,(q[3]*x+q[4]*y+q[5])/d];
}
function calibrationCorners(measured,targets,check){
 // Reject crossed or nearly collinear clicks and poles within the camera frame.
 const turns=measured.map(([x,y],i)=>{
  const [a,b]=measured[(i+1)%4],[c,d]=measured[(i+2)%4];
  return (a-x)*(d-b)-(b-y)*(c-a);
 });
 if(!turns.every(t=>t>.007)&&!turns.every(t=>t<-.007))return null;
 const forward=fitPlane(measured,targets),inverse=fitPlane(targets,measured);
 if(!forward||!inverse||unitCorners.some(([x,y])=>1+forward[6]*x+forward[7]*y<.01))return null;
 const [x,y]=mapPlane(inverse,[.5,.5]);
 if(Math.hypot((x-check[0])*393,(y-check[1])*600)>5)return null;
 return unitCorners.map(p=>mapPlane(forward,p));
}
const calibrationBus=['projector','camera'].includes(new URLSearchParams(location.search).get('mode'))&&
 typeof BroadcastChannel!=='undefined'?new BroadcastChannel('mendy-projector-alignment'):null;
let calibrationLight=null;
function installProjectorCalibration(){
 if(!calibrationBus)return;
 calibrationBus.onmessage=({data})=>{
  if(data.kind==='end'){calibrationLight=null;return;}
  if(data.kind!=='point'||!document.fullscreenElement||s.step<4||!s.areaSet)return;
  calibrationLight={...data,at:Date.now()};
  calibrationBus.postMessage({kind:'ready',token:data.token});
 };
}
function drawCalibrationLight(){
 const light=calibrationLight;
 if(!light||Date.now()-light.at>2500||!document.fullscreenElement||s.step<4||!s.areaSet)return false;
 canvas.style.transform='none';
 ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);
 const px=light.point[0]*canvas.width,py=light.point[1]*canvas.height;
 ctx.fillStyle='#fff';
 ctx.fillRect(px-10,py-2,20,4);ctx.fillRect(px-2,py-14,4,28);
 return true;
}
function openCalibration(){
 if(!stream||video.readyState<2){toast('Start the camera on the laptop first.');return;}
 if(!calibrationBus){toast('Open the station and projector in Chrome on the same laptop.');return;}
 const dialog=document.createElement('dialog');
 dialog.innerHTML='<h2>Align projector</h2><p>Keep the board flat and the camera fixed. On the phone, go to Thread. Open the projector view in full screen using ⛶.</p><label>Spacing <select><option value=".2">Wide</option><option value=".1">Narrow</option></select></label><p role="status"></p><canvas width="786" height="1200" aria-label="Camera view for clicking the projected cross"></canvas><button type="button">Close</button>';
 dialog.querySelector('canvas').style.cssText='display:block;width:auto;max-width:80vw;height:auto;max-height:55vh;cursor:crosshair;margin:8px auto;touch-action:none';
 dialog.style.cssText='max-width:min(460px,92vw);max-height:95vh;overflow:auto';
 document.body.append(dialog);dialog.showModal();
 const preview=dialog.querySelector('canvas'),c=preview.getContext('2d');
 const status=dialog.querySelector('[role=status]'),spacing=dialog.querySelector('select');
 let points=[],measured=[],token='',ready=false,shown=0,active=true;
 function signal(){if(active)calibrationBus.postMessage({kind:'point',point:points[measured.length],token});}
 function next(){
  ready=false;token=crypto.randomUUID();
  status.textContent='Open the projector view in full screen on this laptop, then go to Thread on the phone…';
  signal();
 }
 function reset(){
  const d=Number(spacing.value);
  points=unitCorners.map(([x,y])=>[.5+(2*x-1)*d,.5+(2*y-1)*d]);
  points.push([.5,.5]);measured=[];next();
 }
 function acknowledge({data}){
  if(!active||data.kind!=='ready'||data.token!==token||ready)return;
  ready=true;shown=performance.now();
  status.textContent=measured.length===4?'Check 5 of 5: click the center cross to verify alignment.':'Point '+(measured.length+1)+' of 4: click the center of the white cross. If offscreen, choose Narrow.';
 }
 function paint(){
  if(!dialog.open)return;
  if(video.readyState>=2&&video.videoWidth){
   const scale=Math.max(preview.width/video.videoWidth,preview.height/video.videoHeight);
   const w=video.videoWidth*scale,h=video.videoHeight*scale;
   c.drawImage(video,(preview.width-w)/2,(preview.height-h)/2,w,h);
  }
  requestAnimationFrame(paint);
 }
 calibrationBus.addEventListener('message',acknowledge);
 const heartbeat=setInterval(signal,500);
 function end(){active=false;calibrationBus.postMessage({kind:'end'});}
 dialog.onclose=()=>{end();clearInterval(heartbeat);calibrationBus.removeEventListener('message',acknowledge);dialog.remove();};
 dialog.querySelector('button').onclick=()=>dialog.close();
 spacing.onchange=()=>{active=true;reset();};
 preview.onclick=async e=>{
  if(!active||!ready||performance.now()-shown<350||video.readyState<2)return;
  const r=preview.getBoundingClientRect();
  const point=[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];
  if(measured.length<4){measured.push(point);next();return;}
  end();spacing.disabled=true;
  const corners=calibrationCorners(measured,points.slice(0,4),point);
  if(!corners){status.textContent='Center check missed. Close and try again on a flat board. Previous alignment kept.';return;}
  try{
   const response=await fetch('/calibration',{method:'POST',body:JSON.stringify({x:0,y:0,scale:1,corners})});
   if(!response.ok)throw Error();
   status.textContent='Alignment saved. Close and check the patch on the garment.';
  }catch{status.textContent='Could not save alignment. Close and try again.';}
 };
 reset();paint();
}
