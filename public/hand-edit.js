// Temporary, laptop-local editing session shared by the camera and projector tabs.
const handEditMode=new URLSearchParams(location.search).get('mode');
const handBus=['camera','projector'].includes(handEditMode)&&typeof BroadcastChannel!=='undefined'
 ?new BroadcastChannel('mendy-hand-edit-v1'):null;
let handPreview=null,handSession=null;
const handMask=document.createElement('canvas');
handMask.width=786;handMask.height=1200;
const handPaint=handMask.getContext('2d');

function shapeSelection(state){return JSON.stringify([state.strokes,state.paths,state.areaPreset,state.damageSelection,state.exampleArea,state.damageMarginPx]);}
function patchHandles(mask){
 const {width:w,height:h}=mask,data=mask.data;
 let left=w,right=-1,top=h,bottom=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(data[4*(w*y+x)+3]<128)continue;
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 if(right-left<10||bottom-top<10)return null;
 return {edges:[left,right+1,top,bottom+1]};
}
function reshapePreview(p){
 const [left,right,top,bottom]=p.edges;
 const [x1,x2,y1,y2]=p.target;
 handPaint.clearRect(0,0,786,1200);
 handPaint.drawImage(maskCanvas,left,top,right-left,bottom-top,x1,y1,x2-x1,y2-y1);
 p.positions=[[x1,y1],[x2,y1],[x1,y2],[x2,y2]];
}
function moveHand(p,point,pinched,now=performance.now()){
 if(!point){p.hover=-1;p.drag=null;p.armed=null;return;}
 const distances=p.positions.map(([x,y])=>Math.hypot(point[0]-x,point[1]-y));
 const nearest=distances.indexOf(Math.min(...distances));
 p.hover=distances[nearest]<=38?nearest:-1;
 if(!pinched){
  p.drag=null;
  if(p.hover>=0)p.armed={i:p.hover,at:now};
  return;
 }
 if(!p.drag){
  // Require a fresh open-hand hover before each grab.
  const armed=p.armed;
  if(!armed||now-armed.at>450||distances[armed.i]>85)return;
  p.drag={i:armed.i,start:point.slice(),filtered:point.slice(),bounds:p.target.slice()};
  p.armed=null;
 }
 const drag=p.drag;
 const xEdge=drag.i%2,yEdge=drag.i<2?2:3;
 const limits=xEdge===0?[0,p.target[1]-10]:[p.target[0]+10,786];
 const vertical=yEdge===2?[0,p.target[3]-10]:[p.target[2]+10,1200];
 let changed=false;
 for(const [axis,edge,[low,high]] of [[0,xEdge,limits],[1,yEdge,vertical]]){
  drag.filtered[axis]+=(point[axis]-drag.filtered[axis])*0.5;
  const desired=drag.bounds[edge]+0.8*(drag.filtered[axis]-drag.start[axis]);
  const next=Math.min(high,Math.max(low,desired));
  if(Math.abs(next-p.target[edge])<4)continue;
  p.target[edge]=next;changed=true;
 }
 if(changed)reshapePreview(p);
}
function showHandHandles(c,p){
 for(let i=0;i<4;i++){
  const [x,y]=p.positions[i];
  c.beginPath();c.arc(x,y,8,0,2*Math.PI);c.fillStyle=p.drag?.i===i?'#60ffad':p.hover===i?'#ff693f':'white';c.fill();
  if(p.drag?.i===i){c.beginPath();c.arc(x,y,15,0,2*Math.PI);c.lineWidth=3;c.strokeStyle='#60ffad';c.stroke();c.beginPath();c.arc(x,y,8,0,2*Math.PI);}
  c.lineWidth=2;c.strokeStyle='#503323';c.stroke();
 }
}
function currentHandPreview(){
 if(!handPreview)return null;
 if(Date.now()-handPreview.at>4500||s.step<4||s.step>6||!s.areaSet){handPreview=null;return null;}
 return handPreview;
}
if(handBus&&handEditMode==='projector')handBus.onmessage=({data:m})=>{
 if(!document.fullscreenElement)return;
 if(m.kind==='stop'){if(handPreview?.id===m.id)handPreview=null;return;}
 if(m.kind!=='hand'||s.step<4||s.step>6||!s.areaSet)return;
 const selection=shapeSelection(s);
 if(handPreview?.id!==m.id||handPreview.selection!==selection){
  updateDrawingMask();const geometry=patchHandles(maskContext.getImageData(0,0,786,1200));
  if(!geometry)return;
  handPreview={...geometry,id:m.id,selection,target:(s.savedShape?.target||geometry.edges).slice(),armed:null,drag:null,hover:-1};
  reshapePreview(handPreview);
 }
 handPreview.at=Date.now();moveHand(handPreview,m.point,m.pinch);
 handBus.postMessage({kind:'seen',id:m.id,shape:{selection,edges:handPreview.edges,target:handPreview.target}});
};

async function startHandExperiment(){
 if(handSession)return;
 if(!stream||video.readyState<2){toast('Start the station camera first.');return;}
 if(!handBus){toast('Use Chrome on the same laptop as the projector.');return;}
 const ui=document.createElement('dialog');
 ui.innerHTML='<h2>Try shaping the patch</h2><p>Open Color on the phone and fullscreen the projector. Hold your hand close to the cloth. Point at a white corner, pinch when it turns coral, then pull when the dot shows a green ring. Open your fingers to release.</p><p role="status">Loading hand tracking…</p><button type="button" data-save disabled>Save shape</button> <button type="button" data-cancel>Cancel changes</button>';
 ui.style.cssText='max-width:min(400px,90vw);padding:24px';document.body.append(ui);ui.showModal();
 const status=ui.querySelector('[role=status]'),id=crypto.randomUUID();
 let detector=null,timer,lastTime=-1,pinch=false,closedFrames=0,lastSeen=0;
 handSession=id;
 const saveButton=ui.querySelector('[data-save]');
 let shape=null,saving=false;
 function ack({data}){
  if(data.kind!=='seen'||data.id!==id||saving)return;
  lastSeen=Date.now();shape=data.shape;saveButton.disabled=!shape;
 }
 handBus.addEventListener('message',ack);
 ui.querySelector('[data-cancel]').onclick=()=>ui.close();
 ui.oncancel=e=>{if(saving)e.preventDefault();};
 saveButton.onclick=async()=>{
  if(!shape||saving)return;
  saving=true;saveButton.disabled=true;ui.querySelector('[data-cancel]').disabled=true;
  try{
   const response=await fetch('/shape',{method:'POST',body:JSON.stringify(shape)});
   if(!response.ok)throw Error();
   ui.close();toast('Shape saved.');
  }catch{
   saving=false;saveButton.disabled=false;ui.querySelector('[data-cancel]').disabled=false;
   toast('Could not save. Check the selected patch and try again.');
  }
 };
 ui.onclose=()=>{handSession=null;clearTimeout(timer);handBus.removeEventListener('message',ack);handBus.postMessage({kind:'stop',id});detector?.close();ui.remove();};
 try{
  const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304';
  const {FilesetResolver,HandLandmarker}=await import(base+'/vision_bundle.mjs');
  const files=await FilesetResolver.forVisionTasks(base+'/wasm');
  if(handSession!==id)return;
  detector=await HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'},runningMode:'VIDEO',numHands:1});
  if(handSession!==id){detector.close();return;}
  function tick(){
   if(handSession!==id)return;
   try{
    let point=null;
    if(video.readyState>=2&&video.currentTime!==lastTime){
     lastTime=video.currentTime;
     const hand=detector.detectForVideo(video,performance.now()).landmarks[0];
     if(hand){
      const w=video.videoWidth,h=video.videoHeight,scale=Math.max(786/w,1200/h);
      const distance=(a,b)=>Math.hypot((a.x-b.x)*w,(a.y-b.y)*h);
      const ratio=distance(hand[4],hand[8])/Math.max(1,distance(hand[5],hand[17]),distance(hand[0],hand[9]));
      closedFrames=ratio<0.39?closedFrames+1:0;
      pinch=pinch?ratio<0.50:closedFrames>=2;
      point=[(hand[8].x-.5)*w*scale+393,(hand[8].y-.5)*h*scale+600];
     }else{pinch=false;closedFrames=0;}
     handBus.postMessage({kind:'hand',id,point,pinch});
     status.textContent=Date.now()-lastSeen>2000?'Waiting for a confirmed patch in Color and a fullscreen projector in this Chrome profile.':point?'Hand detected. Pinch a coral corner and drag it to resize.':'Show your hand beside a projected dot.';
    }
    timer=setTimeout(tick,75);
   }catch{handBus.postMessage({kind:'stop',id});status.textContent='Tracking stopped. End the trial and restart the station camera.';}
  }
  tick();
 }catch{if(handSession===id)status.textContent='Could not load hand tracking. Check the internet connection, close this trial and try again.';}
}
