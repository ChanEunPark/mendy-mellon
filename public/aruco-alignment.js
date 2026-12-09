// Local camera-to-projector alignment. Coordinates use the full, uncropped camera.
(()=>{
 const role=new URLSearchParams(location.search).get('mode');
 if(!['camera','projector'].includes(role)||!window.BroadcastChannel)return;
 const bus=new BroadcastChannel('mendy-aruco-outline');
 if(role==='projector'){
  const out=document.createElement('canvas');out.setAttribute('aria-label','ArUco orange outline');
  out.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;z-index:10000;pointer-events:none;display:none';document.body.append(out);
  let packet=null,at=0;bus.onmessage=({data})=>{packet=data;at=Date.now();paint(false);bus.postMessage({kind:'ack',token:data.token});};
  function paint(schedule=true){
   const show=packet&&packet.kind!=='stop'&&Date.now()-at<1800;
   out.style.display=show?'block':'none';
   if(show){
    if(out.width!==innerWidth||out.height!==innerHeight){out.width=innerWidth;out.height=innerHeight;}
    const c=out.getContext('2d'),w=out.width,h=out.height;c.fillStyle='black';c.fillRect(0,0,w,h);
    if(packet.kind==='probe'&&packet.point){c.fillStyle='#ffffff';c.beginPath();c.arc(packet.point[0]*w,packet.point[1]*h,18,0,Math.PI*2);c.fill();}
    if(packet.kind==='outline'&&packet.points){c.strokeStyle='#ff7900';c.lineWidth=5;c.lineJoin='miter';c.beginPath();packet.points.forEach(([x,y],i)=>i?c.lineTo(x*w,y*h):c.moveTo(x*w,y*h));c.closePath();c.stroke();}
   }if(schedule)requestAnimationFrame(()=>paint());
  }paint();return;
 }
 window.arucoHandPoint=point=>{
  try{const saved=JSON.parse(localStorage.getItem('mendy-aruco-camera-board'));if(!saved)return null;
   if(Math.abs(saved.aspect-video.videoWidth/video.videoHeight)>.01)return null;
   const q=fitPlane(saved.points,[[0,0],[1,0],[1,1],[0,1]]);if(!q)return null;
   const p=mapPlane(q,point);return [p[0]*786,p[1]*1200];
  }catch{return null;}
 };
 let active=false;
 function install(){
  const station=document.querySelector('.station');if(!station||document.querySelector('#aruco-outline'))return;
  const button=document.createElement('button');button.id='aruco-outline';button.className='action';button.textContent='ArUco orange outline';button.onclick=start;
  document.querySelector('#calibrate').after(button);
 }
 new MutationObserver(install).observe(document.querySelector('#app'),{childList:true,subtree:true});install();
 async function start(){
  if(active)return;
  if(!stream||video.readyState<2){toast('Start the camera first.');return;}
  active=true;
  const dialog=document.createElement('dialog');dialog.style.cssText='width:min(1000px,94vw);max-height:95vh;overflow:auto';
  dialog.innerHTML='<h2>ArUco · Orange outline</h2><p role="status">Finding four corner tags…</p><canvas aria-label="Detected ArUco board" style="width:100%;height:auto"></canvas><p>Keep camera and projector fixed. The orange outline follows the four inner tag corners.</p><label style="display:block;margin:12px 0">Top edge fine adjustment <input data-top type="range" min="-0.06" max="0.06" step="0.001" value="0" style="width:250px"> <output data-top-value>0</output></label><button type="button" data-demo>Use this area for demo</button> <button type="button" data-align>Align and project orange outline</button> <button type="button" data-close>Close / stop projection</button>';
  document.body.append(dialog);dialog.showModal();
  const preview=dialog.querySelector('canvas'),c=preview.getContext('2d',{willReadFrequently:true}),status=dialog.querySelector('[role=status]'),align=dialog.querySelector('[data-align]');
  preview.width=Math.min(1920,video.videoWidth);preview.height=Math.round(preview.width*video.videoHeight/video.videoWidth);
  let topOffset=0;const topControl=dialog.querySelector('[data-top]');topControl.oninput=()=>{topOffset=Number(topControl.value);dialog.querySelector('[data-top-value]').textContent=topOffset.toFixed(3);};
  const detector=new AR.Detector({dictionaryName:'ARUCO_4X4_1000',maxHammingDistance:1});
  const tracked=new Map();
  function detect(image,now){
   const found=detector.detect(image);
   if(found.length<4){
    CV.adaptiveThreshold(detector.grey,detector.thres,5,7);
    const contours=CV.findContours(detector.thres,detector.binary);
    const candidates=detector.notTooNear(detector.clockwiseCorners(detector.findCandidates(contours,image.width*.01,.04,8)),8);
    found.push(...detector.findMarkers(detector.grey,candidates,60));
   }
   for(const marker of found)tracked.set(marker.id,{marker,at:now});
   for(const [id,item] of tracked)if(now-item.at>700)tracked.delete(id);
   return [...tracked.values()].map(item=>item.marker);
  }
  let points=null,transform=null,demoApplied=false,calibrating=false,closed=false,lastDetect=0,alignmentError='',currentPacket={kind:'probe',point:null},ack=null;
  const receiver=({data})=>{if(data.kind==='ack')ack=data.token;};bus.addEventListener('message',receiver);
  function send(data){currentPacket={...data,token:crypto.randomUUID()};bus.postMessage(currentPacket);}
  const heartbeat=setInterval(()=>bus.postMessage(currentPacket),400);
  function frame(){c.drawImage(video,0,0,preview.width,preview.height);return c.getImageData(0,0,preview.width,preview.height);}
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function board(markers){
   if(markers.length!==4||new Set(markers.map(m=>m.id)).size!==4)return null;
   const centers=markers.map(m=>({m,x:m.corners.reduce((v,p)=>v+p.x,0)/4,y:m.corners.reduce((v,p)=>v+p.y,0)/4}));
   centers.sort((a,b)=>a.y-b.y);const top=centers.slice(0,2).sort((a,b)=>a.x-b.x),bottom=centers.slice(2).sort((a,b)=>b.x-a.x),ordered=[...top,...bottom];
   const cx=centers.reduce((v,p)=>v+p.x,0)/4,cy=centers.reduce((v,p)=>v+p.y,0)/4;
   const corners=ordered.map(({m})=>m.corners.reduce((best,p)=>Math.hypot(p.x-cx,p.y-cy)<Math.hypot(best.x-cx,best.y-cy)?p:best));
   const turns=corners.map((p,i)=>{const q=corners[(i+1)%4],r=corners[(i+2)%4];return(q.x-p.x)*(r.y-q.y)-(q.y-p.y)*(r.x-q.x);});
   if(!turns.every(t=>t>100))return null;
   return corners.map(p=>[p.x/preview.width,p.y/preview.height]);
  }
  function greenSpot(before,after){
   // Difference removes static green surfaces and existing projector content.
   const w=preview.width,h=preview.height,mask=new Uint8Array(w*h),a=after.data,b=before.data;
   for(let j=0;j<w*h;j++){
    const i=j*4,chroma=(a[i+1]-(a[i]+a[i+2])/2)-(b[i+1]-(b[i]+b[i+2])/2);
    const brightness=(a[i]+a[i+1]+a[i+2]-b[i]-b[i+1]-b[i+2])/3;
    if(a[i+1]>90&&(chroma>35||brightness>35))mask[j]=1;
   }
   let best=null;
   for(let j=0;j<mask.length;j++)if(mask[j]){
    const queue=[j];mask[j]=0;let sx=0,sy=0,minX=w,maxX=0,minY=h,maxY=0,gain=0;
    for(let k=0;k<queue.length;k++){
     const n=queue[k],x=n%w,y=Math.floor(n/w),i=n*4;sx+=x;sy+=y;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);gain+=(a[i]+a[i+1]+a[i+2]-b[i]-b[i+1]-b[i+2])/3;
     for(const next of [x>0?n-1:-1,x<w-1?n+1:-1,n-w,n+w])if(next>=0&&next<mask.length&&mask[next]){mask[next]=0;queue.push(next);}
    }
    const count=queue.length,bw=maxX-minX+1,bh=maxY-minY+1,ratio=bw/bh,fill=count/(bw*bh);
    if(count<30||count>3000||ratio<.5||ratio>2||fill<.4)continue;
    const score=gain/count*fill;
    if(!best||score>best.score)best={score,point:[sx/count/w,sy/count/h]};
   }
   return best?.point||null;
  }
  align.onclick=async()=>{
   if(calibrating)return;
   demoApplied=false;calibrating=true;transform=null;alignmentError='';align.disabled=true;
   try{
    const targets=[[.25,.25],[.75,.25],[.75,.75],[.25,.75],[.5,.5]],measured=[];
    for(let i=0;i<targets.length;i++){
     status.textContent=`Aligning projector: ${i+1} / 5. Keep the board clear.`;
     send({kind:'probe',point:null});await pause(450);const before=frame();
     send({kind:'probe',point:targets[i]});const token=currentPacket.token;await pause(1800);
     if(closed)return;
     if(ack!==token)throw Error('Reload the projector tab, then try again.');
     const spot=greenSpot(before,frame());if(!spot)throw Error('Green alignment point is outside the camera view or too dim. Adjust projector and try again.');measured.push(spot);
    }
    const q=fitPlane(measured.slice(0,4),targets.slice(0,4));if(!q)throw Error('Alignment points are too close. Try again.');
    const check=mapPlane(q,measured[4]);if(Math.hypot(check[0]-.5,check[1]-.5)>.025)throw Error('Center check missed. Keep everything still and try again.');
    transform=q;status.textContent='Aligned. Orange outline is projecting between the four tags.';
   }catch(error){alignmentError=error.message;status.textContent=alignmentError;}
   finally{calibrating=false;align.disabled=false;}
  };
  function paint(now){
   if(closed)return;
   if(!stream||video.readyState<2){points=null;send({kind:'stop'});status.textContent='Camera stopped. Close and start the camera again.';requestAnimationFrame(paint);return;}
   if(now-lastDetect>160&&!calibrating){
    lastDetect=now;const image=frame(),markers=detect(image,now);points=board(markers);
    for(const marker of markers){c.strokeStyle='#27bd72';c.lineWidth=2;c.beginPath();marker.corners.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.stroke();c.fillStyle='#27bd72';c.font='22px sans-serif';c.fillText(String(marker.id),marker.corners[0].x,marker.corners[0].y-8);}
    if(!transform)status.textContent=alignmentError||`ArUco tags detected: ${markers.length} / 4${markers.length?' · IDs '+markers.map(m=>m.id).join(', '):''}.`;
    if(points){
     c.strokeStyle='#ff7900';c.lineWidth=4;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x*preview.width,y*preview.height):c.moveTo(x*preview.width,y*preview.height));c.closePath();c.stroke();
     if(transform&&!demoApplied){const mapped=points.map((p,i)=>mapPlane(transform,[p[0],p[1]+(i<2?topOffset:0)]));if(mapped.every(p=>p.every(Number.isFinite))){send({kind:'outline',points:mapped});status.textContent='Aligned · 4 tags tracked · orange outline projecting.';}}
    }else if(transform&&!demoApplied){send({kind:'probe',point:null});status.textContent='Four tags required. Projection hidden until all four return.';}
   }
   requestAnimationFrame(paint);
  }
  dialog.querySelector('[data-demo]').onclick=async()=>{
   if(!transform||!points){status.textContent='Align projector and show all four tags first.';return;}
   const corrected=points.map((p,i)=>[p[0],p[1]+(i<2?topOffset:0)]);
   const corners=corrected.map(p=>mapPlane(transform,p));
   try{
    const response=await fetch('/calibration',{method:'POST',body:JSON.stringify({x:0,y:0,scale:1,corners})});
    if(!response.ok)throw Error();
    localStorage.setItem('mendy-aruco-camera-board',JSON.stringify({points:corrected,aspect:video.videoWidth/video.videoHeight}));
    demoApplied=true;send({kind:'stop'});status.textContent='Demo fitted inside the tag area. Use the phone to continue.';
   }catch{status.textContent='Could not save demo area. Try again.';}
  };
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.onclose=()=>{closed=true;active=false;clearInterval(heartbeat);bus.removeEventListener('message',receiver);bus.postMessage({kind:'stop'});dialog.remove();};
  requestAnimationFrame(paint);
 }
})();
