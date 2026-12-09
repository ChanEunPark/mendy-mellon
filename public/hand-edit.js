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
 p.positions=[[x1,y1],[x2,y1],[x1,y2],[x2,y2],[(x1+x2)/2,(y1+y2)/2]];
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
 if(drag.i===4){
  const [left,right,top,bottom]=drag.bounds;
  let changed=false;
  for(const [axis,lowEdge,highEdge,minimum,maximum] of [[0,0,1,-left,786-right],[1,2,3,-top,1200-bottom]]){
   drag.filtered[axis]+=(point[axis]-drag.filtered[axis])*0.5;
   const delta=Math.min(maximum,Math.max(minimum,0.8*(drag.filtered[axis]-drag.start[axis])));
   const next=drag.bounds[lowEdge]+delta;
   if(Math.abs(next-p.target[lowEdge])<4)continue;
   p.target[lowEdge]=next;p.target[highEdge]=drag.bounds[highEdge]+delta;changed=true;
  }
  if(changed)reshapePreview(p);
  return;
 }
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
 if(p.phase==='idle')return;
 for(let i=0;i<p.positions.length;i++){
  const [x,y]=p.positions[i];
  c.beginPath();c.arc(x,y,8,0,2*Math.PI);c.fillStyle=p.drag?.i===i?'#60ffad':p.hover===i?'#ff693f':'white';c.fill();
  if(p.drag?.i===i){c.beginPath();c.arc(x,y,15,0,2*Math.PI);c.lineWidth=3;c.strokeStyle='#60ffad';c.stroke();c.beginPath();c.arc(x,y,8,0,2*Math.PI);}
  c.lineWidth=2;c.strokeStyle='#503323';c.stroke();
 }
}
function currentHandPreview(){
 if(!handPreview)return null;
 if(handPreview.id!=='mouse'&&Date.now()-handPreview.at>4500||s.step<3||s.step>6||!s.areaSet){handPreview=null;return null;}
 return handPreview;
}
if(handBus&&handEditMode==='projector')handBus.onmessage=({data:m})=>{
 if(m.kind==='unavailable'){projectorStartRequested=false;toast('Start the camera feed on the laptop first.');return;}
 if(m.kind==='stop'){if(handPreview?.id===m.id)handPreview=null;return;}
 if(m.kind==='save-error'&&handPreview?.id===m.id){handPreview.committing=false;return;}
 if(m.kind==='saved'&&handPreview?.id===m.id){handPreview.phase='idle';handPreview.drag=null;handPreview.armed=null;handPreview.committing=false;return;}
 if(m.kind!=='hand'||s.step<3||s.step>6||!s.areaSet)return;
 if(handPreview?.id==='mouse'&&handPreview.phase!=='idle'&&handPreview.selection===shapeSelection(s))handPreview.id=m.id;
 const selection=shapeSelection(s);
 if(handPreview?.id!==m.id||handPreview.selection!==selection){
  updateDrawingMask();const geometry=patchHandles(maskContext.getImageData(0,0,786,1200));
  if(!geometry)return;
  handPreview={...geometry,id:m.id,selection,target:(s.savedShape?.target||geometry.edges).slice(),armed:null,drag:null,hover:-1,phase:'idle',previousPinch:false};
  reshapePreview(handPreview);
 }
 if(projectorStartRequested){handPreview.initialTarget=handPreview.target.slice();handPreview.phase='adjust';projectorStartRequested=false;}
 handPreview.at=Date.now();const offset=s.cal.handOffset||[0,0];const point=m.point?[m.point[0]+offset[0]*786,m.point[1]+offset[1]*1200]:null;updateProjectedHandInteraction(handPreview,point,m.pinch);
 handBus.postMessage({kind:'seen',id:m.id,shape:{selection,edges:handPreview.edges,target:handPreview.target}});
};

async function startHandExperiment(){
 if(handSession)return;
 if(!stream||video.readyState<2){toast('Start the camera on the laptop first.');return;}
 if(!handBus){toast('Use Chrome on the same laptop as the projector.');return;}
 const ui=document.createElement('dialog');
 ui.innerHTML='<h2>Hand tracking</h2><p>Open the projector view in full screen. Hold your finger over Adjust the Area or click it to begin. Pinch a corner to resize, or pinch the center dot to move the patch. Drag when the dot shows a green ring. Release, then pinch over Set Area to save.</p><p role="status">Loading hand tracking…</p><button type="button" data-save disabled>Save shape</button> <button type="button" data-cancel>Cancel changes</button>';
 ui.style.cssText='max-width:min(400px,90vw);padding:24px;position:fixed;left:auto;right:20px;top:20px;margin:0';document.body.append(ui);ui.show();
 const status=ui.querySelector('[role=status]'),id=crypto.randomUUID();
 let detector=null,timer,lastTime=-1,pinch=false,closedFrames=0,lastSeen=0;
 handSession=id;
 const saveButton=ui.querySelector('[data-save]');
 let shape=null,saving=false;
 function ack({data}){
  if(data.kind==='commit'&&data.id===id&&!saving){saveButton.click();return;}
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
   handBus.postMessage({kind:'saved',id});saving=false;saveButton.disabled=false;ui.querySelector('[data-cancel]').disabled=false;toast('Shape saved.');
  }catch{
   saving=false;saveButton.disabled=false;ui.querySelector('[data-cancel]').disabled=false;
   handBus.postMessage({kind:'save-error',id});toast('Could not save. Check the selected patch and try again.');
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
   if(!s.areaSet||s.step<3||s.step>6){ui.close();return;}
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
      point=window.arucoHandPoint?.([hand[8].x,hand[8].y])||[(hand[8].x-.5)*w*scale+393,(hand[8].y-.5)*h*scale+600];
     }else{pinch=false;closedFrames=0;}
     handBus.postMessage({kind:'hand',id,point,pinch});
     status.textContent=Date.now()-lastSeen>2000?'Waiting for the projector view. Open it in this Chrome profile.':point?'Hand detected. Follow the green indicator on the projector.':'Show your hand to the camera to see the green indicator.';
    }
    timer=setTimeout(tick,75);
   }catch{handBus.postMessage({kind:'stop',id});status.textContent='Tracking stopped. Restart the camera and try again.';}
  }
  tick();
 }catch{if(handSession===id)status.textContent='Could not load hand tracking. Check the internet connection, close this panel and try again.';}
}


let handIndicator=null;
let projectorHandUI=null,projectorHandPhase='',autoHandSelection=null,projectorStartRequested=false,projectorStartTimer;
function projectedHandPoint(point){
 if(!point||!canvas)return null;
 // Match the canvas calibration and CSS projective transform, including perspective divide.
 const x=((point[0]/786-.5)*(s.cal.scale||1)+.5+(s.cal.x||0))*innerWidth;
 const y=((point[1]/1200-.5)*(s.cal.scale||1)+.5+(s.cal.y||0))*innerHeight;
 const transform=getComputedStyle(canvas).transform;
 const p=new DOMMatrix(transform==='none'?undefined:transform).transformPoint(new DOMPoint(x,y));
 return p.w>0?[p.x/p.w,p.y/p.w]:null;
}
function projectedActionAt(point){
 if(!point||!projectorHandUI)return null;
 const p=projectedHandPoint(point);if(!p)return null;
 const buttons=projectorHandUI.querySelectorAll?projectorHandUI.querySelectorAll('button'):[projectorHandUI.querySelector('button')];
 const margin=24*Math.min(innerWidth/912,innerHeight/573);
 const candidates=[...buttons].filter(button=>{if(!button||button.disabled)return false;const r=button.getBoundingClientRect();return p[0]>=r.left-margin&&p[0]<=r.right+margin&&p[1]>=r.top-margin&&p[1]<=r.bottom+margin;});
 candidates.sort((a,b)=>{const distance=button=>{const r=button.getBoundingClientRect();return Math.hypot(p[0]-(r.left+r.right)/2,p[1]-(r.top+r.bottom)/2);};return distance(a)-distance(b);});
 return candidates[0]||null;
}
function projectedActionHovered(point){return !!projectedActionAt(point);}
function cancelProjectedHandEditing(){
 const p=currentHandPreview();if(!p||p.committing)return;
 p.target=(p.initialTarget||s.savedShape?.target||p.edges).slice();reshapePreview(p);
 p.phase='idle';p.drag=null;p.armed=null;p.hover=-1;p.buttonHoverAt=null;p.hoverAction=null;
 toast('Changes cancelled.');
}
function activateProjectedHandAction(mouse=false){
 if(mouse===true&&!currentHandPreview()&&s.areaSet){
  updateDrawingMask();const geometry=patchHandles(maskContext.getImageData(0,0,786,1200));
  if(geometry){handPreview={...geometry,id:'mouse',selection:shapeSelection(s),at:Date.now(),phase:'idle',target:(s.savedShape?.target||geometry.edges).slice(),armed:null,drag:null,hover:-1};reshapePreview(handPreview);}
 }
 const p=currentHandPreview();if(!p){
  if(projectorStartRequested)return;projectorStartRequested=true;handBus?.postMessage({kind:'request-start'});
  clearTimeout(projectorStartTimer);projectorStartTimer=setTimeout(()=>{if(projectorStartRequested){projectorStartRequested=false;toast('Keep the local camera tab open with its camera running.');}},20000);return;
 }if(p.committing)return;
 if(p.phase==='idle'){p.initialTarget=p.target.slice();p.phase='adjust';p.hover=-1;p.armed=null;}
 else if(p.phase==='confirm'){p.committing=true;if(p.id==='mouse')saveMouseShape(p);else handBus.postMessage({kind:'commit',id:p.id});}
}
function updateProjectedHandInteraction(p,point,pinch){
 p.point=point?.slice()||null;p.pointAt=Date.now();
 let button=projectedActionAt(point);const now=performance.now();
 if(button){p.lastButtonAt=now;p.lastButton=button;}else if(point&&now-(p.lastButtonAt||0)<180&&p.lastButton?.isConnected){button=p.lastButton;}
 const over=!!button,action=button?.dataset?.handAction||'primary';
 const activate=()=>action==='cancel'?cancelProjectedHandEditing():activateProjectedHandAction();
 if(over&&!p.committing){
  if(p.hoverAction!==action){p.buttonHoverAt=now;p.hoverAction=action;}
  p.buttonHoverAt??=now;
  if(now-p.buttonHoverAt>=(p.phase==='confirm'||action==='cancel'?900:600)){activate();p.buttonHoverAt=null;p.previousPinch=pinch;return;}
 }else{p.buttonHoverAt=null;p.hoverAction=null;}
 const buttons=projectorHandUI?.querySelectorAll?projectorHandUI.querySelectorAll('button'):[projectorHandUI?.querySelector('button')];
 for(const item of buttons){item?.classList.toggle('is-hovered',item===button);item?.style?.setProperty('--hold-progress',item===button?String(Math.min(1,(now-(p.buttonHoverAt??now))/(p.phase==='confirm'||action==='cancel'?900:600))):'0');}
 if(over&&pinch&&!p.previousPinch){activate();p.previousPinch=pinch;return;}
 if(!over&&p.phase!=='idle'&&!p.committing){
  const wasDragging=!!p.drag;moveHand(p,point,pinch);
  if(p.drag)p.phase='adjust';else if(wasDragging&&!pinch&&point)p.phase='confirm';
 }
 p.previousPinch=pinch;
}
function renderProjectorHandUI(){
 const visible=s.areaSet&&s.step>=3&&s.step<=6&&!alignment&&!calibrationLightActive();
 if(!visible){if(projectorHandUI)projectorHandUI.hidden=true;if(handIndicator)handIndicator.hidden=true;return;}
 if(!projectorHandUI?.isConnected){projectorHandUI=document.createElement('div');projectorHandUI.className='projector-hand-ui';document.querySelector('.projector').append(projectorHandUI);projectorHandPhase='';}
 projectorHandUI.hidden=false;
 const scale=Math.min(innerWidth/912,innerHeight/573);
 const baseScale=786/912,top=1200-573*baseScale;
 const matrix=new DOMMatrix(getComputedStyle(canvas).transform).scale(innerWidth/786,innerHeight/1200).translate(0,top).scale(baseScale);
 projectorHandUI.style.left='0px';projectorHandUI.style.top='0px';projectorHandUI.style.transform=matrix.toString();
 const p=currentHandPreview(),phase=p?.phase||'idle';
 if(projectorHandPhase!==phase){
  projectorHandPhase=phase;
  const cancel='<button type="button" class="projector-hand-cancel" data-hand-action="cancel">Cancel</button>';
  projectorHandUI.innerHTML=phase==='adjust'?`<div class="projector-hand-instruction"><span>Pinch corners to resize; center to move.</span>${cancel}</div>`:phase==='confirm'?`<div class="projector-hand-confirm"><button type="button" class="projector-hand-action" data-hand-action="primary">Set Area</button>${cancel}</div>`:`<button type="button" class="projector-hand-action" data-hand-action="primary">Adjust the Area <svg class="projector-hand-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 12V4a1.5 1.5 0 0 1 3 0v7-3a1.5 1.5 0 0 1 3 0v3-2a1.5 1.5 0 0 1 3 0v3-1a1.5 1.5 0 0 1 3 0v5c0 4-3 6-6 6h-1c-2 0-4-1-5-3l-4-5c-1-2 1-3 2-2l2 2"/><path d="M3 3h3M4.5 1.5v3"/></svg></button>`;
  for(const button of projectorHandUI.querySelectorAll('button'))button.onclick=()=>button.dataset.handAction==='cancel'?cancelProjectedHandEditing():activateProjectedHandAction(true);
 }
 // Calibration can map the canvas beyond the display. Keep the actual action
 // controls reachable without changing the garment projection or calibration.
 const controls=[...projectorHandUI.querySelectorAll('button,.projector-hand-instruction')].map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height);
 if(controls.length){
  const left=Math.min(...controls.map(r=>r.left)),right=Math.max(...controls.map(r=>r.right)),top=Math.min(...controls.map(r=>r.top)),bottom=Math.max(...controls.map(r=>r.bottom)),pad=24;
  const dx=left<pad?pad-left:right>innerWidth-pad?innerWidth-pad-right:0;
  const dy=top<pad?pad-top:bottom>innerHeight-pad?innerHeight-pad-bottom:0;
  if(dx||dy)projectorHandUI.style.transform=new DOMMatrix().translate(dx,dy).multiply(matrix).toString();
 }
 for(const button of projectorHandUI.querySelectorAll('button'))button.disabled=!!p?.committing||projectorStartRequested;
 renderHandIndicator(p,scale);
}
// Calibration temporarily owns the projector display and must hide these controls.
function calibrationLightActive(){return typeof calibrationLight!=='undefined'&&!!calibrationLight&&Date.now()-calibrationLight.at<2500&&!!document.fullscreenElement&&s.step>=4&&s.areaSet;}
function syncAutomaticHandEditing(){
 if(handEditMode!=='camera')return;
 if(!s.areaSet||s.step<3||s.step>6){autoHandSelection=null;return;}
 const key=shapeSelection(s);if(autoHandSelection===key||!stream||video.readyState<2)return;
 autoHandSelection=key;startHandExperiment();
}
window.addEventListener('DOMContentLoaded',()=>{
 if(handEditMode!=='camera')return;
 handBus?.addEventListener('message',({data})=>{if(data.kind!=='request-start')return;if(!stream||video.readyState<2){handBus.postMessage({kind:'unavailable'});return;}startHandExperiment();});
 events.addEventListener('message',()=>queueMicrotask(syncAutomaticHandEditing));
 video.addEventListener('playing',syncAutomaticHandEditing);
});

async function saveMouseShape(p){
 try{
  const response=await fetch('/shape',{method:'POST',body:JSON.stringify({selection:p.selection,edges:p.edges,target:p.target})});
  if(!response.ok)throw Error();
  s.savedShape={edges:p.edges.slice(),target:p.target.slice()};handPreview=null;toast('Shape saved.');
 }catch{p.committing=false;toast('Could not save. Confirm the area and try again.');}
}
function bindProjectorMouse(){
 let pointer=null;
 const point=e=>{
  const transform=getComputedStyle(canvas).transform;
  const p=new DOMMatrix(transform==='none'?undefined:transform).inverse().transformPoint(new DOMPoint(e.clientX,e.clientY));
  const scale=s.cal.scale||1;
  return [((p.x/p.w/innerWidth-.5-(s.cal.x||0))/scale+.5)*786,((p.y/p.w/innerHeight-.5-(s.cal.y||0))/scale+.5)*1200];
 };
 canvas.onpointerdown=e=>{
  const p=currentHandPreview();if(!p||p.phase==='idle'||p.committing||e.button!==0)return;
  const at=point(e);moveHand(p,at,false);
  if(p.hover<0)return;
  e.preventDefault();pointer=e.pointerId;canvas.setPointerCapture(pointer);p.phase='adjust';p.at=Date.now();moveHand(p,at,true);
 };
 canvas.onpointermove=e=>{
  const p=currentHandPreview();if(!p||p.phase==='idle')return;
  p.at=Date.now();p.point=point(e);p.pointAt=Date.now();moveHand(p,p.point,pointer===e.pointerId);
  canvas.style.cursor=p.hover>=0||p.drag?'grab':'default';
 };
 const release=e=>{
  if(pointer!==e.pointerId)return;pointer=null;
  const p=currentHandPreview();if(p){p.drag=null;p.armed=null;p.phase='confirm';p.at=Date.now();}
 };
 canvas.onpointerup=release;canvas.onpointercancel=release;canvas.onlostpointercapture=release;
}

function renderHandIndicator(p,scale){
 if(!handIndicator?.isConnected){handIndicator=document.createElement('div');handIndicator.className='projector-hand-indicator';handIndicator.setAttribute('aria-hidden','true');document.body.append(handIndicator);}
 const point=p?.point&&Date.now()-p.pointAt<600?projectedHandPoint(p.point):null;
 handIndicator.hidden=!point;
 if(point){handIndicator.style.left=point[0]+'px';handIndicator.style.top=point[1]+'px';handIndicator.style.width=handIndicator.style.height=36*scale+'px';handIndicator.style.filter=`blur(${15*scale}px)`;}
}
window.addEventListener('keydown',event=>{if(handEditMode==='projector'&&event.key==='Escape'&&currentHandPreview()?.phase!=='idle')cancelProjectedHandEditing();});
