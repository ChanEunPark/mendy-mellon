const app=document.querySelector('#app'),mode=new URLSearchParams(location.search).get('mode');
const colors=[],patches=[];
const names=Array.from({length:16},(_,i)=>'Pattern '+(i+1));
let s={step:Math.max(0,Math.min(7,(new URLSearchParams(location.search).get('screen')==='8'?2:Number(new URLSearchParams(location.search).get('screen')))||0)),color:0,pattern:0,patch:0,paths:[],strokes:[],damageSelection:[],areaPreset:null,damageMarginPx:2*96/25.4,areaSet:false,brushSize:8,exampleArea:false,source:'remote',cal:{x:0,y:0,scale:1}},canvas,ctx,current=[],drawing=false,redo=[],eraser=false,stream,remote,remoteAt=0,resultURL='',busy=false;
const video=document.createElement('video');video.autoplay=true;video.muted=true;video.playsInline=true;
let cameraViewport={height:600,top:0},phoneScale=1;
const canonicalView=document.createElement('canvas');canonicalView.width=786;canonicalView.height=1200;const canonicalContext=canonicalView.getContext('2d');
const safeAreaProbe=document.createElement('div');safeAreaProbe.className='safe-area-probe';safeAreaProbe.setAttribute('aria-hidden','true');document.body.append(safeAreaProbe);
document.documentElement.classList.toggle('phone-mode',!['camera','setup','projector'].includes(mode));

function toast(t){const e=document.querySelector('#toast');e.textContent=t;e.style.opacity=1;clearTimeout(toast.timer);toast.timer=setTimeout(()=>e.style.opacity=0,3500);}
function publish(){fetch('/state',{method:'POST',body:JSON.stringify({...s,role:mode||'phone'})}).catch(()=>toast('Connection lost. Check the studio server.'));}
const events=new EventSource('/events');let initialized=false;events.onmessage=e=>{const v=JSON.parse(e.data);if(v.source==='demo')v.source='remote';
// A fresh phone page starts a new repair; camera/projector reloads only reconnect.
if(!initialized&&!['camera','setup','projector'].includes(mode)&&!new URLSearchParams(location.search).has('preset')){
 initialized=true;
 s.cal=v.cal||s.cal;s.source=v.source||s.source;
 resetRepairArea();
 if(!new URLSearchParams(location.search).has('screen'))s.step=0;
 else if([2,3].includes(s.step))s.step=2;
 maskDirty=true;resultURL='';publish();render();return;
}
if(!v.paths){initialized=true;return;}
if(mode==='projector'){s=v;maskDirty=true;return;}
if(shapeSelection(s)===shapeSelection(v)){s.savedShape=v.savedShape;}
if(['camera','setup'].includes(mode)&&v.role==='phone'){s={...v,cal:v.cal||s.cal};return;}if(initialized&&v.role==='setup'&&v.areaPreset){s={...s,...v};maskDirty=true;render();return;}if(initialized){s.cal=v.cal||s.cal;if(['setup','camera'].includes(v.role)&&s.source!==v.source){s.source=v.source;render();}}if(!initialized){initialized=true;if(v.source)s.source=v.source;if(v.cal)s.cal=v.cal;render();}};
function resetRepairArea(){
 s.paths=[];s.strokes=[];s.damageSelection=[];s.areaPreset=null;s.areaSet=false;s.exampleArea=false;s.savedShape=null;
 current=[];drawing=false;activePointer=null;undoStack=[];redoStack=[];eraser=false;s.brushSize=8;maskDirty=true;resultURL='';
}
window.addEventListener('pageshow',event=>{
 if(event.persisted&&!['camera','setup','projector'].includes(mode)){resetRepairArea();s.step=0;publish();render();}
});
const frameNames=['tutorial','alignment','draw','area','color','pattern','patch','result'];
const frameMarkup={};let damageProfile=null,originalPalettes,frameReady=false,paintVersion=0;
const frameAssets=Promise.all([fetch('/assets/figma/damage-regions.json').then(r=>r.json()).then(p=>{damageProfile=p;maskDirty=true;}),...[...frameNames,'drawn'].map(async name=>{frameMarkup[name]=await(await fetch('/assets/figma/'+name+'.svg')).text();}),fetch('/assets/figma/palettes.json').then(r=>r.json()).then(p=>{originalPalettes=p;colors.splice(0,colors.length,...p.color.map(x=>x.fill));patches.splice(0,patches.length,...p.patch.map(x=>x.fill));})]).then(()=>{frameReady=true;const preset=new URLSearchParams(location.search).get('preset');if(preset&&mode!=='projector'){applyAreaPreset(preset);for(const key of ['color','pattern','patch']){const value=new URLSearchParams(location.search).get(key);if(value!==null&&/^\d+$/.test(value)&&Number(value)<16)s[key]=Number(value);}if(new URLSearchParams(location.search).get('screen')==='3')s.step=3;publish();}render();});
function hotspot(label,id,x,y,w,h){return `<button type="button" class="hotspot" id="${id}" aria-label="${label}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><span class="sr-only">${label}</span></button>`;}
function fitFrame(){
 const viewport=document.querySelector('.phone-viewport'),frame=document.querySelector('.shell'),svg=document.querySelector('.figma-art>svg');if(!viewport||!frame||!svg||drawing)return;
 const visible=window.visualViewport,safe=getComputedStyle(safeAreaProbe),safeTop=parseFloat(safe.paddingTop)||0,safeBottom=parseFloat(safe.paddingBottom)||0;
 const width=Math.min(visible?.width||innerWidth,480),height=(visible?.height||innerHeight)-safeTop-safeBottom;
 phoneScale=width/393;const designHeight=height/phoneScale,delta=designHeight-852;
 viewport.style.cssText=`width:${width}px;height:${height}px;left:${(visible?.offsetLeft||0)+((visible?.width||innerWidth)-width)/2}px;top:${(visible?.offsetTop||0)+safeTop}px`;
 frame.style.height=designHeight+'px';frame.style.transform=`scale(${phoneScale})`;
 for(const layer of frame.querySelectorAll('.figma-art,.hit-targets'))layer.style.height=designHeight+'px';
 svg.style.height=designHeight+'px';svg.setAttribute('height',designHeight);svg.setAttribute('viewBox',`0 0 393 ${designHeight}`);
 svg.querySelector(':scope>g>rect')?.setAttribute('height',designHeight);
 svg.querySelector('defs>clipPath>rect')?.setAttribute('height',designHeight);
 svg.querySelector('[data-layout-footer]')?.setAttribute('transform',`translate(0 ${delta})`);
 for(const id of ['back','next','set-area','print','save']){const button=document.querySelector('#'+id);if(button){button.dataset.originalTop??=parseFloat(button.style.top);button.style.top=Number(button.dataset.originalTop)+delta+'px';const targetHeight=Math.max(id==='print'||id==='save'?52:48,44/phoneScale);button.style.height=targetHeight+'px';}}
 const intro=svg.querySelector('[data-layout-intro]');if(intro){const scale=Math.min(1,Math.max(0,designHeight-128)/580);intro.setAttribute('transform',`translate(${393*(1-scale)/2} 0) scale(${scale})`);}
 if(s.step>=1&&s.step<=3){
  const cameraHeight=Math.min(600,Math.max(100,designHeight-112));cameraViewport={height:cameraHeight,top:(600-cameraHeight)/2};
  const fo=svg.querySelector('foreignObject[data-live-camera]');if(fo)fo.setAttribute('height',cameraHeight);
  if(canvas){const newHeight=Math.round(cameraHeight*2);if(canvas.height!==newHeight)canvas.height=newHeight;}
  const caption=document.querySelector('.camera-instruction');if(caption)caption.style.top=cameraHeight-(s.step===1?106:s.step===2?58:82)-16+'px';
 }else cameraViewport={height:600,top:0};
 if(s.step>=4&&s.step<=6){svg.querySelector('[data-layout-picker]')?.setAttribute('transform',`translate(0 ${delta})`);for(const b of frame.querySelectorAll('[id^="tab-"],[id^="swatch-"]')){b.dataset.originalTop??=parseFloat(b.style.top);b.style.top=Number(b.dataset.originalTop)+delta+'px';}}
 if(s.step===7){const previewHeight=Math.min(503.044,Math.max(80,designHeight-252));svg.querySelector('foreignObject[data-live-camera]')?.setAttribute('height',previewHeight);svg.querySelector('image[data-result]')?.setAttribute('height',previewHeight);}
}
window.addEventListener('resize',fitFrame);
window.visualViewport?.addEventListener('resize',fitFrame);
window.visualViewport?.addEventListener('scroll',fitFrame);

function render(){
 if(drawing){drawing=false;current=[];activePointer=null;maskDirty=true;}
 if(mode==='projector'){app.innerHTML='<div class="projector"><canvas id="view"></canvas><div class="tools"><button class="tool" id="full" aria-label="Fullscreen">⛶</button><button class="tool" id="settings" aria-label="Projection settings">⚙</button></div></div>';bind();document.querySelector('#full').onclick=()=>document.documentElement.requestFullscreen?.();document.querySelector('#settings').onclick=settings;return;}
 if(mode==='camera'){station();return;}
 if(mode==='setup'){renderSetup();return;}
 if(!frameReady)return;
 const hasDrawing=s.paths.length>0||s.exampleArea||(s.strokes||[]).some(stroke=>stroke.tool==='brush');
 const name=s.step===2&&hasDrawing?'drawn':frameNames[s.step],version=++paintVersion;
 const footerX=s.step>=4&&s.step<=6?17:16,footerY=s.step>=4&&s.step<=6?771:771.589;
 const instructions=['Use the clips to secure your garment to the rack.','Lay your garment flat and make sure it is fully visible within the frame. Keep the tags at all four corners uncovered.',"Mark around the area you’d like to mend.","Check that the highlighted area covers everything you'd like to mend.",'Thread','Pattern','Patch',''];
 let controls=s.step===7?'':hotspot('Back','back',footerX,footerY,180.5,48)+(s.step===2?hotspot(hasDrawing?'Set Area':'Next','set-area',footerX+180.5,footerY,180.5,48):hotspot('Next','next',footerX+180.5,footerY,180.5,48));
 if(s.step===2)controls+=hotspot('Undo','undo',16,16,44,40)+hotspot('Redo','redo',60,16,44,40)+hotspot('Draw','pen',289,16,40,40)+hotspot('Erase area','erase',337,16,40,40);
 if(s.step>=4&&s.step<=6){const tabY=363;['Thread','Pattern','Patch'].forEach((label,i)=>{controls+=hotspot(label,'tab-'+(i+4),17+i*119.6667,tabY,119.6667,48);});const count=originalPalettes[s.step===4?'color':s.step===5?'pattern':'patch'].length,baseY=435;for(let i=0;i<count;i++)controls+=hotspot((s.step===4?'Thread ':s.step===5?names[i]:'Patch ')+(s.step===5?'':i+1),'swatch-'+i,25+(i%4)*93,baseY+Math.floor(i/4)*80,64,64);}
 if(s.step===7)controls+=hotspot('Print the Pattern','print',16,706,361,52)+hotspot('Save Image','save',16,768,361,52);
 app.innerHTML=`<div class="phone-viewport"><section class="shell" aria-label="${instructions[s.step]||'Mending reference'}"><div class="figma-art" aria-hidden="true">${frameMarkup[name]}</div><div class="hit-targets">${controls}</div><p class="sr-only">${instructions[s.step]}</p></section></div>`;
 const svg=document.querySelector('.figma-art svg');svg.setAttribute('focusable','false');
 if(s.step>=1&&s.step<=3){svg.querySelectorAll('[data-layout-description],[data-layout-guide]').forEach(el=>el.remove());const caption=document.createElement('p');caption.className='camera-instruction'+(s.step===1?' camera-instruction--alignment':s.step===2?' camera-instruction--drawing':'');caption.textContent=instructions[s.step];document.querySelector('.shell').append(caption);}

 if(s.step>=4&&s.step<=6)updateThreadTab(svg);
 if(s.step===5)textureThreads(svg,colors[s.color]);
 if(s.step===6)renderPatchChips(svg,version);

 // Keep the original vector text and every original control, border and shadow.
 // Replace only the image rectangle with the live feed at its original paint order.
 const photo=svg.querySelector('[data-camera]');
 if(photo){const ns='http://www.w3.org/2000/svg',fo=document.createElementNS(ns,'foreignObject');fo.setAttribute('data-live-camera','true');fo.setAttribute('x',s.step===7?'32':'0');fo.setAttribute('y',s.step===7?'32':'0');fo.setAttribute('width',s.step===7?'329':'393');fo.setAttribute('height',s.step===7?'503.044':'600');const view=document.createElement('canvas');view.id='view';view.setAttribute('aria-label','Live garment camera');fo.append(view);photo.after(fo);bind();photo.style.visibility='hidden';}

 if([2,3].includes(s.step))svg.querySelectorAll('[data-example-area]').forEach(el=>el.remove());
 if(s.step===2){document.querySelector('#undo').onclick=undoDrawing;document.querySelector('#redo').onclick=redoDrawing;document.querySelector('#pen').onclick=()=>{eraser=false;render();};document.querySelector('#erase').onclick=()=>{eraser=true;render();};syncDrawingTools(svg);}
 document.querySelector('#set-area')?.addEventListener('click',setMendingArea);
 const back=document.querySelector('#back');if(back)back.onclick=()=>{if(s.step>0){if(s.step===3){s.savedShape=null;s.areaSet=false;maskDirty=true;}s.step--;publish();render();}};
 const next=document.querySelector('#next');if(next)next.onclick=async()=>{if([2,3].includes(s.step)&&!hasMendingArea()){toast('Mark around the area you’d like to mend.');return;}if(s.step>=4&&s.step<=6){finishCustomization();return;}if(s.step===7){s.color=0;s.pattern=0;s.patch=0;tileImage=null;tileKey='';s.paths=[];s.strokes=[];s.damageSelection=[];s.areaPreset=null;s.areaSet=false;s.exampleArea=false;undoStack=[];redoStack=[];maskDirty=true;s.step=0;s.savedShape=null;}else s.step++;publish();render();};
 if(s.step>=4&&s.step<=6){const key=s.step===4?'color':s.step===5?'pattern':'patch';svg.querySelectorAll('[data-swatch]').forEach(el=>{const selected=+el.dataset.swatch===s[key];el.setAttribute('stroke',selected?'#FF6B43':'#C8BDAA');el.setAttribute('stroke-width',selected?'4':'1');});const count=originalPalettes[key].length;for(let i=0;i<count;i++){const b=document.querySelector('#swatch-'+i);b.setAttribute('aria-pressed',String(s[key]===i));b.onclick=()=>{s[key]=i;publish();render();};}for(let i=4;i<=6;i++){const b=document.querySelector('#tab-'+i);b.setAttribute('aria-pressed',String(s.step===i));b.onclick=()=>{s.step=i;publish();render();};}}
 if(s.step===7){if(resultURL){const image=document.createElementNS('http://www.w3.org/2000/svg','image');image.setAttribute('href',resultURL);image.setAttribute('data-result','true');image.setAttribute('x','32');image.setAttribute('y','32');image.setAttribute('width','329');image.setAttribute('height','503.044');photo.after(image);canvas=null;}document.querySelector('#save').onclick=async()=>{try{resultURL=resultURL||await capture();save();}catch{toast('Could not prepare the image. Tap Save Image to try again.');}};// Physical-size pattern printing will be connected later.
 const printArtwork=svg.querySelector('[data-layout-footer]>g');
 if(printArtwork){const originalLabel=printArtwork.lastElementChild;if(originalLabel?.tagName.toLowerCase()==='path')originalLabel.remove();const label=document.createElementNS('http://www.w3.org/2000/svg','text');label.setAttribute('x','196.5');label.setAttribute('y','738');label.setAttribute('text-anchor','middle');label.setAttribute('fill','#FFFCF7');label.style.cssText="font:600 18px 'DM Sans',sans-serif";label.textContent='Print the Pattern';printArtwork.append(label);}}
 fitFrame();
}
const EXAMPLE_AREA="M125.87 389.425C102.927 449.171 98.9329 457.027 76.5 447C61.402 440.252 60.4181 435.41 78.5 382.5C93.3733 338.979 95.9999 321.103 122.5 331.002C140.322 337.659 140.807 350.527 125.87 389.425Z";
let undoStack=[],redoStack=[],activePointer=null;
const maskCanvas=document.createElement('canvas');maskCanvas.width=786;maskCanvas.height=1200;
const maskContext=maskCanvas.getContext('2d',{willReadFrequently:true});const paintCanvas=document.createElement('canvas');paintCanvas.width=786;paintCanvas.height=1200;const paintContext=paintCanvas.getContext('2d');let maskDirty=true;
function drawingSnapshot(){return structuredClone({paths:s.paths,strokes:s.strokes||[],exampleArea:!!s.exampleArea,areaSet:!!s.areaSet,damageSelection:s.damageSelection||[],areaPreset:s.areaPreset,damageMarginPx:s.damageMarginPx});}
function restoreDrawing(snapshot){Object.assign(s,structuredClone(snapshot));if([2,3].includes(s.step))s.step=s.areaSet?3:2;maskDirty=true;publish();render();}
function undoDrawing(){if(!undoStack.length)return;redoStack.push(drawingSnapshot());restoreDrawing(undoStack.pop());}
function redoDrawing(){if(!redoStack.length)return;undoStack.push(drawingSnapshot());restoreDrawing(redoStack.pop());}
function recordDrawing(){undoStack.push(drawingSnapshot());if(undoStack.length>80)undoStack.shift();redoStack=[];}
function syncDrawingTools(svg){
 for(const [id,index,enabled] of [['undo',2,undoStack.length>0],['redo',3,redoStack.length>0]]){const button=document.querySelector('#'+id);button.disabled=!enabled;const group=svg.querySelector(`[filter^="url(#filter${index}_d"]`);const paths=group?.querySelectorAll('path');if(paths?.length)paths[paths.length-1].setAttribute('opacity',enabled?'1':'.35');}
 for(const [id,index,selected]of[['pen',5,!eraser],['erase',7,eraser]]){const button=document.querySelector('#'+id);button.setAttribute('aria-pressed',String(selected));const group=svg.querySelector(`[filter^="url(#filter${index}_"]`);group?.querySelector('path[fill]')?.setAttribute('fill-opacity',selected?'1':'.7');group?.querySelector('path[stroke]')?.setAttribute('stroke',selected?'#DBD2C2':'#FFFCF7');}
 svg.querySelector('[filter^="url(#filter0_d"]')?.remove();
}

function bind(){
 canvas=document.querySelector('#view');ctx=canvas.getContext('2d');canvas.width=786;canvas.height=1200;if(mode==='projector'){bindProjectorMouse();return;}
 const point=e=>{
  const rect=canvas.getBoundingClientRect();
  const x=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
  const y=Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height));
  return [x,(cameraViewport.top+y*cameraViewport.height)/600];
 };
 canvas.onpointerdown=e=>{if(s.step!==2||activePointer!==null||e.button>0)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);activePointer=e.pointerId;drawing=true;eraseRecorded=false;current=[point(e)];if(eraser)eraseAreaAt(point(e));maskDirty=true;};
 canvas.onpointermove=e=>{if(drawing&&e.pointerId===activePointer){const samples=e.getCoalescedEvents?.();for(const p of samples?.length?samples:[e]){const at=point(p);if(eraser)eraseAreaAt(at);else current.push(at);}maskDirty=true;}};
 canvas.onpointerup=e=>{if(!drawing||e.pointerId!==activePointer)return;if(eraser){eraseAreaAt(point(e));current=[];drawing=false;activePointer=null;maskDirty=true;publish();render();return;}current.push(point(e));recordDrawing();s.areaPreset=null;if(s.step===3){s.step=2;s.areaSet=false;}s.strokes??=[];s.strokes.push({tool:'brush',width:s.brushSize,points:current,closed:false});current=[];drawing=false;activePointer=null;maskDirty=true;publish();render();};
 canvas.onpointercancel=e=>{if(e.pointerId!==activePointer)return;current=[];drawing=false;activePointer=null;maskDirty=true;};canvas.onlostpointercapture=canvas.onpointercancel;
}
const eraseCanvas=document.createElement('canvas');eraseCanvas.width=786;eraseCanvas.height=1200;
const eraseContext=eraseCanvas.getContext('2d',{willReadFrequently:true});let eraseRecorded=false;
function eraseAreaAt(point){
 const c=eraseContext,x=point[0]*786,y=point[1]*1200;
 const hit=paint=>{
  c.clearRect(0,0,786,1200);c.fillStyle=c.strokeStyle='#fff';c.lineWidth=20;c.lineJoin=c.lineCap='round';paint(c);
  const left=Math.max(0,Math.floor(x)-8),top=Math.max(0,Math.floor(y)-8),w=Math.min(17,786-left),h=Math.min(17,1200-top);
  const pixels=c.getImageData(left,top,w,h).data;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>32)return true;return false;
 };
 const remove=action=>{if(!eraseRecorded){recordDrawing();eraseRecorded=true;}action();s.areaPreset=null;s.savedShape=null;s.areaSet=false;maskDirty=true;};
 for(let i=(s.strokes||[]).length-1;i>=0;i--){const stroke=s.strokes[i];if(stroke.tool==='eraser')continue;
  if(hit(c=>{strokeMask(c,stroke,true);strokeMask(c,stroke,false);})){remove(()=>s.strokes.splice(i,1));return true;}
 }
 for(let i=s.paths.length-1;i>=0;i--)if(hit(c=>{traceSmoothArea(c,s.paths[i]);c.fill();shape(c,s.paths[i],786,1200);c.stroke();})){remove(()=>s.paths.splice(i,1));return true;}
 if(s.exampleArea&&hit(c=>{c.save();c.scale(2,2);c.translate(0,-60);c.fill(new Path2D(EXAMPLE_AREA));c.stroke(new Path2D(EXAMPLE_AREA));c.restore();})){remove(()=>s.exampleArea=false);return true;}
 for(const region of damageProfile?.regions||[])if(s.damageSelection?.includes(region.id)&&hit(c=>{shape(c,region.points,786,1200);c.fill();c.stroke();})){remove(()=>s.damageSelection=s.damageSelection.filter(id=>id!==region.id));return true;}
 return false;
}
function contourArea(points){return Math.abs(points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2)*393*600;}
function trimClosedLoop(vertices){
 // Find a real closure in the open gesture, before inventing a final closing
 // line. A substantial loop followed by an overshoot should not include its tail.
 const stride=Math.max(1,Math.ceil(vertices.length/512)),v=vertices.filter((_,i)=>i%stride===0||i===vertices.length-1);
 const lengths=[0];for(let i=1;i<v.length;i++)lengths.push(lengths.at(-1)+Math.hypot(v[i][0]-v[i-1][0],v[i][1]-v[i-1][1]));
 const total=lengths.at(-1);if(total<20)return null;
 const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];let best=null;
 for(let i=0;i<v.length-3&&lengths[i]<total*.22;i++)for(let j=i+3;j<v.length-1;j++){
  if(lengths[j+1]-lengths[i]<total*.65)continue;
  const a=v[i],b=v[j],r=[v[i+1][0]-a[0],v[i+1][1]-a[1]],t=[v[j+1][0]-b[0],v[j+1][1]-b[1]],d=cross(r,t);
  if(Math.abs(d)<1e-8)continue;
  const offset=[b[0]-a[0],b[1]-a[1]],u=cross(offset,t)/d,w=cross(offset,r)/d;
  if(u<-.00001||u>1.00001||w<-.00001||w>1.00001)continue;
  const tail=total-(lengths[j]+w*(lengths[j+1]-lengths[j])),head=lengths[i]+u*(lengths[i+1]-lengths[i]);
  if(head+tail>total*.32||head+tail<Math.max(6,total*.01))continue;
  const at=[a[0]+u*r[0],a[1]+u*r[1]],loop=[at,...v.slice(i+1,j+1)];
  const area=Math.abs(loop.reduce((sum,p,k)=>sum+cross(p,loop[(k+1)%loop.length]),0))/2;
  if(area>24&&(!best||area>best.area))best={vertices:loop,area};
 }
 return best?.vertices||null;
}
function roundedAreaPoints(points){
 // Keep drawing order and broad concavities. Only bridge short, narrow
 // excursions, then smooth uniformly by distance (including the closing join).
 let vertices=[];
 for(const [x,y] of points){const p=[x*786,y*1200];if(!vertices.length||Math.hypot(p[0]-vertices.at(-1)[0],p[1]-vertices.at(-1)[1])>.1)vertices.push(p);}
 if(vertices.length<3)return vertices;
 const loop=trimClosedLoop(vertices);if(loop)vertices=loop;
 function resample(curve){
  const ends=[];let length=0;
  curve.forEach((a,i)=>{const b=curve[(i+1)%curve.length];length+=Math.hypot(a[0]-b[0],a[1]-b[1]);ends.push(length);});
  if(length<1)return {curve,length,step:1};
  const count=Math.min(1024,Math.max(24,Math.ceil(length/3))),step=length/count;let edge=0;
  const sampled=Array.from({length:count},(_,i)=>{
   const distance=i*step;while(edge<ends.length-1&&ends[edge]<=distance)edge++;
   const a=curve[edge],b=curve[(edge+1)%curve.length],start=edge?ends[edge-1]:0,t=(distance-start)/(ends[edge]-start||1);
   return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  });return {curve:sampled,length,step};
 }
 let sampled=resample(vertices),curve=sampled.curve;
 const width=Math.max(...vertices.map(p=>p[0]))-Math.min(...vertices.map(p=>p[0])),height=Math.max(...vertices.map(p=>p[1]))-Math.min(...vertices.map(p=>p[1]));
 const neck=Math.max(6,Math.min(26,Math.min(width,height)*.08));
 const maxSpan=Math.floor(Math.min(sampled.length*.14,neck*8)/sampled.step);
 const removed=new Set(),count=curve.length;
 // Test cyclic intervals so a finger lift near the starting point is no exception.
 for(let i=0;i<count;i++){
  if(removed.has(i))continue;
  let bridge=0;
  for(let span=3;span<=maxSpan;span++){
   const j=(i+span)%count;if(removed.has(j))break;
   const chord=Math.hypot(curve[i][0]-curve[j][0],curve[i][1]-curve[j][1]),arc=span*sampled.step;
   if(chord<neck&&arc>Math.max(neck*2,chord*3))bridge=span;
  }
  for(let k=1;k<bridge;k++)removed.add((i+k)%count);
 }
 curve=curve.filter((_,i)=>!removed.has(i));sampled=resample(curve);curve=sampled.curve;
 // Use the same contour for every shape. Increase rounding only near sharp
 // turns, with a gradual transition back to the lightly smoothed outline.
 const size=Math.min(width,height),base=Math.max(3,Math.min(14,size*.035)),corner=Math.max(base,Math.min(44,size*.115));
 const window=Math.max(2,Math.round(Math.min(65,size*.14)/sampled.step)),n=curve.length;
 const strengths=curve.map((p,i)=>{
  const a=curve[(i-window+n)%n],b=curve[(i+window)%n],u=[p[0]-a[0],p[1]-a[1]],v=[b[0]-p[0],b[1]-p[1]];
  const d=Math.hypot(...u)*Math.hypot(...v);if(d<1e-6)return 1;
  const turn=Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/d)));
  return Math.max(0,Math.min(1,(turn-.55)/1.25));
 });
 const transition=Math.max(2,Math.round(window*.6));
 return curve.map((_,i)=>{
  let strength=0,blend=0;
  for(let j=-transition;j<=transition;j++){const w=transition+1-Math.abs(j);strength+=strengths[(i+j+n)%n]*w;blend+=w;}
  const sigma=(base+(corner-base)*strength/blend)/sampled.step,radius=Math.ceil(sigma*3);
  let x=0,y=0,total=0;
  for(let j=-radius;j<=radius;j++){
   const weight=Math.exp(-j*j/(2*sigma*sigma)),p=curve[((i+j)%n+n)%n];x+=p[0]*weight;y+=p[1]*weight;total+=weight;
  }return [x/total,y/total];
 });
}
function traceSmoothArea(c,points){
 const curve=roundedAreaPoints(points);if(curve.length<3)return;
 const first=curve[0],last=curve.at(-1);
 c.beginPath();c.moveTo((first[0]+last[0])/2,(first[1]+last[1])/2);
 curve.forEach(([x,y],i)=>{const next=curve[(i+1)%curve.length];c.quadraticCurveTo(x,y,(x+next[0])/2,(y+next[1])/2);});c.closePath();
}

function strokeMask(c,stroke,filled=false){
 const points=stroke.points;
 if(!points.length)return;
 c.save();
 c.globalCompositeOperation=stroke.tool==='eraser'?'destination-out':'source-over';
 c.strokeStyle=c.fillStyle='#fff';
 c.lineWidth=stroke.width*2;
 c.lineJoin=c.lineCap='round';
 if(filled&&stroke.tool!=='eraser'&&points.length>=3&&contourArea(points)>24){
  traceSmoothArea(c,points);
  c.fill();
 }else if(points.every(p=>p[0]===points[0][0]&&p[1]===points[0][1])){
  c.beginPath();c.arc(points[0][0]*786,points[0][1]*1200,stroke.width,0,Math.PI*2);c.fill();
 }else{
  c.beginPath();
  points.forEach(([x,y],i)=>i?c.lineTo(x*786,y*1200):c.moveTo(x*786,y*1200));
  c.stroke();
 }
 c.restore();
}
function updateDrawingMask(){if(!maskDirty)return;const c=maskContext;c.clearRect(0,0,786,1200);c.fillStyle=c.strokeStyle='#fff';const filled=!!s.areaSet;if(filled&&s.damageSelection?.length&&damageProfile){for(const region of damageProfile.regions){if(!s.damageSelection.includes(region.id))continue;shape(c,region.points,786,1200);c.fill();c.lineWidth=(s.damageMarginPx??damageProfile.margin.cssPixels)*4;c.lineJoin=c.lineCap='round';c.stroke();}for(const stroke of s.strokes||[])if(stroke.tool==='eraser')strokeMask(c,stroke,true);if(drawing&&eraser&&current.length)strokeMask(c,{tool:'eraser',width:s.brushSize,points:current},false);maskDirty=false;return;}if(s.exampleArea){c.save();c.scale(2,2);c.translate(0,-60);if(filled)c.fill(new Path2D(EXAMPLE_AREA));else{c.lineWidth=s.brushSize;c.lineJoin=c.lineCap='round';c.stroke(new Path2D(EXAMPLE_AREA));}c.restore();}for(const p of s.paths){if(filled)traceSmoothArea(c,p);else shape(c,p,786,1200);if(filled)c.fill();else{c.lineWidth=s.brushSize*2;c.lineJoin=c.lineCap='round';c.stroke();}}for(const stroke of s.strokes||[])strokeMask(c,stroke,filled);if(drawing&&current.length)strokeMask(c,{tool:'brush',width:s.brushSize,points:current},false);maskDirty=false;}
function setMendingArea(){
 if(!hasMendingArea()||(!s.exampleArea&&!s.paths.length&&!(s.strokes||[]).some(stroke=>stroke.tool==='brush'&&stroke.points.length>=3&&contourArea(stroke.points)>24))){toast('Mark around the area you’d like to mend.');return;}
 s.damageSelection=[];s.areaSet=true;maskDirty=true;if(!hasMendingArea()){s.areaSet=false;maskDirty=true;toast('Mark around the area you’d like to mend.');return;}
 s.step=3;publish();render();
}
// Match only the current fixed reference photo; this is a registered map, not an AI detector.
function matchReferenceDamage(mask,regions){const selected=[];const {width:w,height:h,data}=mask;for(const region of regions){const p=region.points,minX=Math.max(0,Math.floor(Math.min(...p.map(v=>v[0]))*w)),maxX=Math.min(w-1,Math.ceil(Math.max(...p.map(v=>v[0]))*w)),minY=Math.max(0,Math.floor(Math.min(...p.map(v=>v[1]))*h)),maxY=Math.min(h-1,Math.ceil(Math.max(...p.map(v=>v[1]))*h));let samples=0,hits=0;for(let y=minY;y<=maxY;y+=2)for(let x=minX;x<=maxX;x+=2){if(inside([(x+.5)/w,(y+.5)/h],p)){samples++;if(data[(y*w+x)*4+3]>0)hits++;}}if(samples&&hits/samples>=.2)selected.push(region.id);}return selected;}
function hasMendingArea(){updateDrawingMask();const data=maskContext.getImageData(0,0,786,1200).data;for(let i=3;i<data.length;i+=4)if(data[i]>0)return true;return false;}
function inside(p,poly){let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(((a[1]>p[1])!==(b[1]>p[1]))&&(p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]))hit=!hit;}return hit;}
function shape(c,p,w,h){c.beginPath();p.forEach((v,i)=>i?c.lineTo(v[0]*w,v[1]*h):c.moveTo(v[0]*w,v[1]*h));c.closePath();}
// Separate masks keep stitch overflow independent from the patch fabric.
const projectedArea=document.createElement('canvas'),stitchMask=document.createElement('canvas'),stitchPaint=document.createElement('canvas');
for(const surface of [projectedArea,stitchMask,stitchPaint]){surface.width=786;surface.height=1200;}
const projectedAreaContext=projectedArea.getContext('2d'),stitchMaskContext=stitchMask.getContext('2d'),stitchPaintContext=stitchPaint.getContext('2d');
let stitchMaskKey='';
let tileKey='',tileImage=null,tileTask=null;
// Preserve Figma stitch geometry and shade it using the selected thread color.
const tileSources=new Map();
function textureThreads(svg,color){
 const ns='http://www.w3.org/2000/svg';
 const make=(tag,attrs)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
 const defs=make('defs',{});
 const fiber=make('pattern',{id:'thread-fibers',width:1.35,height:1.35,patternUnits:'userSpaceOnUse',patternTransform:'rotate(38)'});
 fiber.append(make('path',{d:'M0 .2H1.35',stroke:'#FFFFFF','stroke-opacity':'.38','stroke-width':'.16'}),make('path',{d:'M0 .8H1.35',stroke:'#15232B','stroke-opacity':'.25','stroke-width':'.12'}));
 defs.append(fiber);svg.prepend(defs);
 const threads=[...svg.querySelectorAll('path[stroke="#FFFCF7"],path[stroke="#A18D76"]')];
 for(const original of threads){
  const width=Math.max(.55,Number(original.getAttribute('stroke-width')||.48)*1.65);
  const group=make('g',{'data-thread':'textured'});
  const layer=(stroke,w,opacity,transform)=>{const el=original.cloneNode(false);el.setAttribute('stroke',stroke);el.setAttribute('stroke-width',w);el.setAttribute('stroke-linecap','round');el.setAttribute('stroke-linejoin','round');el.setAttribute('fill','none');if(opacity)el.setAttribute('opacity',opacity);if(transform)el.setAttribute('transform',transform);return el;};
  group.append(layer('#0D1720',width+.28,.32,'translate(0 .24)'),layer(color||original.getAttribute('stroke'),width),layer('#FFFFFF',width*.24,.43,'translate(-.12 -.12)'),layer('url(#thread-fibers)',width*.9));
  original.replaceWith(group);
 }
}
function updateThreadTab(svg){
 const group=svg.querySelector('[data-layout-picker] [filter^="url(#filter1_d"]');if(!group)return;
 const label=[...group.children].filter(el=>el.tagName.toLowerCase()==='path').at(-1);if(!label)return;
 const text=document.createElementNS('http://www.w3.org/2000/svg','text');text.setAttribute('x','76.833');text.setAttribute('y','387');text.setAttribute('text-anchor','middle');text.setAttribute('dominant-baseline','central');text.setAttribute('fill',label.getAttribute('fill'));text.style.cssText="font:600 18px 'DM Sans',sans-serif";text.textContent='Thread';label.replaceWith(text);
}
async function renderPatchChips(svg,version){
 const picker=svg.querySelector('[data-layout-picker]');if(!picker)return;
 picker.querySelectorAll('g[mask],mask[id^="mask"]').forEach(el=>el.remove());
 const pattern=Number.isInteger(s.pattern)?s.pattern:0;
 try{
  if(!tileSources.has(pattern))tileSources.set(pattern,fetch('/assets/figma/pattern-tile-'+pattern+'.svg').then(r=>{if(!r.ok)throw Error();return r.text();}));
  const file=await tileSources.get(pattern);if(version!==paintVersion||!svg.isConnected)return;
  const doc=new DOMParser().parseFromString(file,'image/svg+xml'),tile=doc.documentElement;
  tile.querySelector('[data-fabric]')?.remove();tile.querySelectorAll('g[mask]').forEach(el=>el.removeAttribute('mask'));tile.querySelectorAll('mask').forEach(el=>el.remove());
  textureThreads(tile,colors[s.color]||'#FFFCF7');
  const href='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(tile)),ns='http://www.w3.org/2000/svg';
  const defs=document.createElementNS(ns,'defs');picker.append(defs);
  for(const swatch of picker.querySelectorAll('[data-swatch]')){
   const index=Number(swatch.dataset.swatch),id='patch-chip-'+version+'-'+index;
   const clip=document.createElementNS(ns,'clipPath'),shape=swatch.cloneNode(false);clip.id=id;shape.removeAttribute('data-swatch');shape.setAttribute('fill','#fff');shape.setAttribute('stroke','none');clip.append(shape);defs.append(clip);
   const image=document.createElementNS(ns,'image');image.setAttribute('href',href);image.setAttribute('x',25+(index%4)*93);image.setAttribute('y',435+Math.floor(index/4)*80);image.setAttribute('width','64');image.setAttribute('height','64');image.setAttribute('clip-path','url(#'+id+')');image.setAttribute('data-patch-pattern',String(pattern));swatch.after(image);
  }
 }catch{if(version===paintVersion)toast('Could not load the patch preview. Try selecting a pattern again.');tileSources.delete(pattern);}
}
// Width and height of complete repeats measured in each Figma swatch's coordinates.
const stitchRepeats=[
 [16,16],[120/7,120/7],[16,16],[64,64],
 [10,20],[8*Math.sqrt(3),24],[224/9,224/9],[12,12],
 [22.3955,25.5945],[32,32],[12.307,30.294],[23.606,23.606],
 [16,16],[23.7715,23.7715],[16,16],[32,32]
];
function setRepeatWindow(svg,index){
 const [left,top,width,height]=svg.getAttribute('viewBox').split(/\s+/).map(Number);
 const [w,h]=stitchRepeats[index];
 const x=left+(width-w)/2;
 // For the arrow motif put the join in the gap between vertical stitches.
 const y=index===10?top+10.3:top+(height-h)/2;
 svg.setAttribute('viewBox',[x,y,w,h].join(' '));
 svg.setAttribute('preserveAspectRatio','none');
 svg.setAttribute('width',Math.round(w*4));
 svg.setAttribute('height',Math.round(h*4));
}
function updateProjectionTile(){
 const key=[s.patch,s.pattern,s.color].join(':');
 if(key===tileKey&&tileTask)return tileTask;
 tileTask=buildProjectionTile();return tileTask;
}
async function buildProjectionTile(){
 if(!frameReady||!Number.isInteger(s.pattern)){tileKey='';tileImage=null;return;}
 const selection={patch:s.patch,pattern:s.pattern,color:s.color};
 const key=[selection.patch,selection.pattern,selection.color].join(':');if(key===tileKey)return;tileKey=key;tileImage=null;
 try{
  if(!tileSources.has(selection.pattern))tileSources.set(selection.pattern,fetch('/assets/figma/pattern-tile-'+selection.pattern+'.svg').then(r=>{if(!r.ok)throw new Error('Pattern unavailable');return r.text();}));
  const file=await tileSources.get(selection.pattern);if(tileKey!==key)return;
  const doc=new DOMParser().parseFromString(file,'image/svg+xml'),svg=doc.documentElement;
  const fabric=svg.querySelector('[data-fabric]');
  // Picker silhouettes must not leave holes in the repeating projected fabric.
  const [x,y,w,h]=svg.getAttribute('viewBox').split(/\s+/).map(Number);
  if(fabric){fabric.setAttribute('d',`M${x} ${y}h${w}v${h}h-${w}Z`);fabric.setAttribute('fill','none');}
  svg.querySelectorAll('g[mask]').forEach(g=>g.removeAttribute('mask'));
  textureThreads(svg,Number.isInteger(selection.color)?colors[selection.color]:'#FFFCF7');
  setRepeatWindow(svg,selection.pattern);
  const image=new Image();
  await new Promise((resolve,reject)=>{
   image.onload=()=>{if(tileKey===key)tileImage=image;resolve();};
   image.onerror=()=>reject(new Error('Pattern image unavailable'));
   image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(doc));
  });
 }catch(error){tileSources.delete(selection.pattern);if(tileKey===key){tileKey='';toast('Could not load the stitch pattern.');}}
}
function scene(c,w,h,project=false,includePhoto=false,blackOutput=false){
 c.clearRect(0,0,w,h);
 if(project||blackOutput){c.fillStyle='black';c.fillRect(0,0,w,h);}else{
  const source=s.source==='local'&&video.readyState>=2?video:s.source==='remote'&&remote&&Date.now()-remoteAt<3500?remote:null;
  if(source&&(source.complete||source.readyState>=2)){const sw=source.videoWidth||source.naturalWidth,sh=source.videoHeight||source.naturalHeight;if(sw){const k=Math.max(w/sw,h/sh);c.drawImage(source,(w-sw*k)/2,(h-sh*k)/2,sw*k,sh*k);}}
  else{c.fillStyle='#171918';c.fillRect(0,0,w,h);c.fillStyle='#FFFCF7';c.font='24px sans-serif';c.textAlign='center';c.fillText('Waiting for the camera…',w/2,h/2);}
 }
 // Keep projection blank until a confirmed area reaches the customization screens.
 if(project&&(!s.areaSet||s.step<4&&currentHandPreview()?.phase!=='adjust'&&currentHandPreview()?.phase!=='confirm'))return;
 c.save();if(project){c.translate(w/2+s.cal.x*w,h/2+s.cal.y*h);c.scale(s.cal.scale,s.cal.scale);c.translate(-w/2,-h/2);}
 if(s.step>=2&&(project||blackOutput||[2,3].includes(s.step))){
  updateDrawingMask();if((project||blackOutput)&&s.step>=4)updateProjectionTile();
  const layer=paintContext,edit=project&&currentHandPreview();
  const area=projectedAreaContext;area.clearRect(0,0,786,1200);
  if(!edit&&s.savedShape&&s.areaSet){
   const [l,r,t,b]=s.savedShape.edges,[x1,x2,y1,y2]=s.savedShape.target;
   area.drawImage(maskCanvas,l,t,r-l,b-t,x1,y1,x2-x1,y2-y1);
  }else area.drawImage(edit?handMask:maskCanvas,0,0);
  layer.clearRect(0,0,786,1200);layer.globalCompositeOperation='source-over';
  const stitches=s.step>=4&&Number.isInteger(s.pattern)&&tileImage;
  layer.fillStyle=s.step<4?'#FF6B43':Number.isInteger(s.patch)?patches[s.patch]:Number.isInteger(s.color)?colors[s.color]:'#FF6B43';
  layer.fillRect(0,0,786,1200);layer.globalCompositeOperation='destination-in';layer.drawImage(projectedArea,0,0);
  layer.globalCompositeOperation='source-over';
  if(stitches){
   // Keep the fabric silhouette fixed; only the thread extends 6 Figma pixels.
   const key=JSON.stringify([shapeSelection(s),edit?.target,s.savedShape?.target]);
   if(stitchMaskKey!==key){
    stitchMaskKey=key;stitchMaskContext.clearRect(0,0,786,1200);
    stitchMaskContext.drawImage(projectedArea,0,0);
    for(let i=0;i<32;i++){const angle=i*Math.PI/16;stitchMaskContext.drawImage(projectedArea,12*Math.cos(angle),12*Math.sin(angle));}
   }
   const thread=stitchPaintContext;thread.clearRect(0,0,786,1200);thread.globalCompositeOperation='source-over';
   const pattern=thread.createPattern(tileImage,'repeat');pattern.setTransform(new DOMMatrix().scale(.5));thread.fillStyle=pattern;thread.fillRect(0,0,786,1200);
   thread.globalCompositeOperation='destination-in';thread.drawImage(stitchMask,0,0);thread.globalCompositeOperation='source-over';layer.drawImage(stitchPaint,0,0);
  }
  c.globalAlpha=s.step<4||![s.color,s.pattern,s.patch].some(Number.isInteger)?.5:1;c.drawImage(paintCanvas,0,0,w,h);c.globalAlpha=1;if(edit)showHandHandles(c,edit);
 }
 if(project&&alignment){
  c.strokeStyle='#fff';
  c.lineWidth=3;
  c.strokeRect(2,2,w-4,h-4);
  c.beginPath();
  for(let i=1;i<8;i++){
   c.moveTo(i*w/8,0);c.lineTo(i*w/8,h);
   c.moveTo(0,i*h/8);c.lineTo(w,i*h/8);
  }
  c.stroke();
 }
 c.restore();
}
function loop(){if(canvas?.isConnected&&!(mode==='projector'&&drawCalibrationLight())){if(mode!=='projector'&&s.step>=1&&s.step<=3){scene(canonicalContext,786,1200,false);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(canonicalView,0,cameraViewport.top*2,786,cameraViewport.height*2,0,0,canvas.width,canvas.height);}else scene(ctx,canvas.width,canvas.height,mode==='projector');if(mode==='projector')warp();}if(mode==='projector')renderProjectorHandUI();requestAnimationFrame(loop);}loop();
// Navigation must not depend on SVG decoding or canvas export on the phone.
let resultGeneration=0;
async function finishCustomization(){
 const generation=++resultGeneration;
 resultURL='';s.step=7;publish();render();
 try{
  const url=await capture();
  if(s.step===7&&generation===resultGeneration){resultURL=url;render();}
 }catch{
  tileKey='';tileTask=null;
  if(s.step===7&&generation===resultGeneration)toast('Could not prepare the image. Tap Save Image to try again.');
 }
}
function withImageDeadline(task){
 let timer;
 return Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Image preparation timed out')),8000);})]).finally(()=>clearTimeout(timer));
}
async function capture(){await withImageDeadline(Promise.all([frameAssets,updateProjectionTile()]));const c=document.createElement('canvas');c.width=786;c.height=1200;scene(c.getContext('2d'),786,1200,false,false,true);return c.toDataURL('image/png');}
async function save(){let blob=await(await fetch(resultURL)).blob(),f=new File([blob],'mendy-reference.png',{type:'image/png'});if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f],title:'My Mendy reference'});return;}catch(e){if(e.name==='AbortError')return;}}let a=document.createElement('a');a.download='mendy-reference.png';a.href=resultURL;a.click();toast('Reference downloaded. Save it to Photos.');}
function print(){if(s.source==='remote'){fetch(resultURL).then(r=>r.blob()).then(blob=>fetch('/reference',{method:'POST',body:blob})).then(r=>{if(!r.ok)throw Error();toast('Reference sent to the connected camera station for printing.');}).catch(()=>toast('Could not send the reference. Check the station connection.'));}else printImage(resultURL);}
function printImage(url){let im=document.querySelector('#print-image');if(!im){im=document.createElement('img');im.id='print-image';document.body.append(im);}im.src=url;if(im.complete)window.print();else im.onload=()=>window.print();}
async function camera(id){if(!navigator.mediaDevices?.getUserMedia){toast('Open the camera page on the computer connected to your camera.');return false;}try{id=id||sessionStorage.getItem('mendy-camera-device');const cameraChoice=id?{deviceId:{exact:id}}:{facingMode:'environment'};
const next=await navigator.mediaDevices.getUserMedia({
 video:{...cameraChoice,width:{ideal:1920},height:{ideal:1200}},audio:false
});stream?.getTracks().forEach(t=>t.stop());stream=next;video.srcObject=stream;await video.play();sessionStorage.setItem('mendy-camera-device',stream.getVideoTracks()[0].getSettings().deviceId);return true;}catch{toast('Camera unavailable. Allow camera access and check the USB cable.');return false;}}
function applyAreaPreset(id){
 if(!damageProfile)return false;
 const presets=id==='all'?damageProfile.presets:damageProfile.presets.filter(p=>p.id===id);
 if(!presets.length)return false;
 const ids=[...new Set(presets.flatMap(p=>p.regionIds))];
 s.paths=damageProfile.regions.filter(r=>ids.includes(r.id)).map(r=>structuredClone(r.points));
 s.strokes=[];s.damageSelection=ids;s.damageMarginPx=damageProfile.margin.cssPixels;
 s.areaPreset=id;s.exampleArea=false;s.areaSet=true;s.step=4;
 undoStack=[];redoStack=[];maskDirty=true;resultURL='';return true;
}
function presetButtons(){
 return (damageProfile?.presets||[]).map(p=>`<button class="area-preset" data-area-preset="${p.id}" aria-pressed="${s.areaPreset===p.id}"><span>${p.labelKo}</span><strong>${p.sizeCm.length} × ${p.sizeCm.width} cm</strong></button>`).join('')+`<button class="area-preset all-areas" data-area-preset="all" aria-pressed="${s.areaPreset==='all'}"><span>세 영역 함께 보기</span><strong>All 3 areas</strong></button>`;
}
function bindPresetButtons(root){
 root.querySelectorAll('[data-area-preset]').forEach(button=>button.onclick=()=>{
  if(!applyAreaPreset(button.dataset.areaPreset))return;
  publish();render();
 });
}
function renderSetup(){
 app.innerHTML=`<section class="station preset-station"><h1>Studio setup</h1><p><a href="/">Phone interface</a> · <a href="/?mode=camera">Camera station</a> · <a href="/?mode=projector" target="_blank" rel="noopener">Projector output</a></p><h2>수선 영역 프리셋</h2><p>미리 지정한 세 영역이에요. 카메라 구도에 맞춰 사용하고, 영역을 누르면 현재 실 색·패턴·패치 색으로 프로젝터 화면에 반영돼요.</p><div class="area-presets">${presetButtons()}</div><p class="preset-note">크기는 제공한 실측값(길이 × 너비)이에요. 실제 투사 크기는 프로젝터 정렬 후 확인해주세요.</p><p><a id="preset-preview" href="/?preset=${s.areaPreset||'all'}&screen=3&color=${s.color}&pattern=${s.pattern}&patch=${s.patch}">선택 영역 확인하고 색·패턴 고르기 →</a></p><button class="action" id="configure">Connections</button></section>`;
 bindPresetButtons(app);document.querySelector('#configure').onclick=settings;
}
function settings(){let el=document.createElement('div');el.className='settings';el.innerHTML=`<section class="dialog" role="dialog" aria-modal="true" aria-label="Studio settings"><h2>Studio settings</h2><p>Use the fixed camera connected to your computer. Open the app on your phone using the same Wi-Fi network.</p><button id="local">Use this device’s camera</button><button id="remote">Use connected camera</button><button id="sample">Add a sample repair area</button><p><a href="/?mode=camera" target="_blank" rel="noopener">Open camera station</a> · <a href="/?mode=projector" target="_blank" rel="noopener">Open projector output</a></p><p>Move projector output to the projector display, enter fullscreen, then adjust the position and scale. Keep the camera and garment fixed.</p>${mode==='projector'?`<label>Horizontal<input id="cx" type="range" min="-0.5" max="0.5" step="0.005" value="${s.cal.x}"></label><label>Vertical<input id="cy" type="range" min="-0.5" max="0.5" step="0.005" value="${s.cal.y}"></label><label>Scale<input id="cs" type="range" min="0.2" max="2" step="0.01" value="${s.cal.scale}"></label>`:''}${mode==='projector'?'<div id="corners-settings"></div>':''}<button id="close" class="primary">Done</button></section>`;app.append(el);el.querySelector('#close').onclick=()=>el.remove();el.onclick=e=>{if(e.target===el)el.remove();};el.querySelector('#local').onclick=async()=>{if(await camera()){s.source='local';publish();render();}};el.querySelector('#remote').onclick=()=>{s.source='remote';publish();render();};el.querySelector('#sample').onclick=()=>{s.paths.push(Array.from({length:40},(_,i)=>{let a=i/40*Math.PI*2;return [.3+.065*Math.cos(a),.49+.095*Math.sin(a)];}));s.exampleArea=false;maskDirty=true;s.step=3;publish();if(mode==='setup')location.href='/?screen=3';else render();};if(mode==='projector')for(const [id,key]of[['cx','x'],['cy','y'],['cs','scale']])el.querySelector('#'+id).oninput=e=>{s.cal[key]=+e.target.value;publish();};if(mode==='projector'){const box=el.querySelector('#corners-settings');box.innerHTML='<p>Perspective alignment — match the four corners of the camera frame to the same positions on the rack.</p><button id="grid-toggle">Toggle alignment grid</button>'+['Top left','Top right','Bottom right','Bottom left'].map((name,i)=>`<label>${name} X<input type="range" data-corner="${i}" data-axis="0" min="0" max="1" step="0.002" value="${(s.cal.corners||[[0,0],[1,0],[1,1],[0,1]])[i][0]}"></label><label>${name} Y<input type="range" data-corner="${i}" data-axis="1" min="0" max="1" step="0.002" value="${(s.cal.corners||[[0,0],[1,0],[1,1],[0,1]])[i][1]}"></label>`).join('');box.querySelector('#grid-toggle').onclick=()=>{alignment=!alignment;};box.querySelectorAll('[data-corner]').forEach(e=>e.oninput=()=>{s.cal.corners??=[[0,0],[1,0],[1,1],[0,1]];s.cal.corners[+e.dataset.corner][+e.dataset.axis]=+e.value;publish();});}if(mode==='projector'){
 const fine=document.createElement('div');fine.innerHTML='<h3>Hand pointer alignment</h3><p>Hold your fingertip close to the cloth. Adjust until the green dot lines up with your fingertip shadow.</p><label>Left / right<input type="range" data-hand-offset="0" min="-0.2" max="0.2" step="0.001"></label><label>Up / down<input type="range" data-hand-offset="1" min="-0.2" max="0.2" step="0.001"></label><button type="button" id="reset-hand-offset">Reset hand pointer</button>';
 el.querySelector('#close').before(fine);
 const refresh=()=>fine.querySelectorAll('[data-hand-offset]').forEach(input=>input.value=(s.cal.handOffset||[0,0])[+input.dataset.handOffset]);refresh();
 fine.querySelectorAll('[data-hand-offset]').forEach(input=>input.oninput=()=>{s.cal.handOffset??=[0,0];s.cal.handOffset[+input.dataset.handOffset]=+input.value;publish();});
 fine.querySelector('#reset-hand-offset').onclick=()=>{s.cal.handOffset=[0,0];publish();refresh();};
}el.querySelector('#close').focus();el.onkeydown=e=>{if(e.key==='Escape')el.remove();};}
function station(){app.innerHTML='<section class="station"><span class="brand">mendy / camera station</span><h1>A closer look at your garment.</h1><p>Connect your camera to this computer, then select Start camera. The phone app will connect automatically.</p><video id="station-video" autoplay muted playsinline></video><button id="start" class="action primary">Start camera</button><select id="devices" aria-label="Station camera" hidden></select><button id="stop" class="action">Stop camera</button><button id="calibrate" class="action">Align projector</button><button id="hand-trial" class="action" hidden>Hand tracking settings</button><p id="phone-url"></p><button id="print-reference" class="action">Print saved preview</button><p id="status" role="status">Camera is off.</p><p><a href="/">Phone interface</a> · <a href="/?mode=projector" target="_blank">Projector output</a></p></section>';document.querySelector('#calibrate').onclick=openCalibration;document.querySelector('#hand-trial').onclick=()=>startHandExperiment();fetch('/info').then(r=>r.json()).then(info=>{document.querySelector('#phone-url').textContent='Open on your phone: '+info.phoneUrls.join(' or ');});document.querySelector('#print-reference').onclick=async()=>{const r=await fetch('/reference');if(!r.ok){toast('Tap Print on the phone’s result screen first.');return;}const url=URL.createObjectURL(await r.blob());printImage(url);};document.querySelector('#start').onclick=async()=>{if(await camera()){document.querySelector('#station-video').srcObject=stream;document.querySelector('#status').textContent='Camera is on. Keep this page open.';s.source='remote';let ds=await navigator.mediaDevices.enumerateDevices(),sel=document.querySelector('#devices');sel.hidden=false;sel.replaceChildren(...ds.filter(d=>d.kind==='videoinput').map(d=>{let o=document.createElement('option');o.value=d.deviceId;o.textContent=d.label;return o;}));sel.value=stream.getVideoTracks()[0].getSettings().deviceId;sel.onchange=async()=>{if(await camera(sel.value))document.querySelector('#station-video').srcObject=stream;};}};document.querySelector('#stop').onclick=()=>{stream?.getTracks().forEach(t=>t.stop());stream=null;document.querySelector('#station-video').srcObject=null;document.querySelector('#status').textContent='Camera is off.';};}
const fc=document.createElement('canvas');
fc.width=canonicalView.width;
fc.height=canonicalView.height;
async function sendCameraFrame(){
 const w=video.videoWidth,h=video.videoHeight;
 if(!w||!h)return;
 const scale=Math.max(fc.width/w,fc.height/h);
 const c=fc.getContext('2d');
 c.drawImage(video,(fc.width-w*scale)/2,(fc.height-h*scale)/2,w*scale,h*scale);
 const jpeg=await new Promise(resolve=>fc.toBlob(resolve,'image/jpeg',.80));
 if(jpeg)await fetch('/frame',{method:'POST',body:jpeg});
}
// Keep only one upload/download in flight and request the next fresh frame immediately.
// The phone long-polls by sequence instead of repeatedly downloading the same JPEG.
let receivedFrameSequence=0,lastSentVideoTime=-1;
async function cameraFrameLoop(){
 const started=performance.now();let delay=250;
 try{
  if(mode==='camera'&&stream&&video.readyState>=2){
   delay=67;
   if(video.currentTime!==lastSentVideoTime){lastSentVideoTime=video.currentTime;await sendCameraFrame();}
  }else if(s.source==='remote'&&mode!=='camera'&&mode!=='projector'){
   const response=await fetch('/frame?after='+receivedFrameSequence,{cache:'no-store',signal:AbortSignal.timeout(5000)});
   delay=response.status===404?200:0;
   if(response.status===200){
    const sequence=Number(response.headers.get('X-Frame-Sequence'));
    const age=Number(response.headers.get('X-Frame-Age')||0);
    if(sequence)receivedFrameSequence=sequence;
    if(age<1500){
     const blob=await response.blob(),url=URL.createObjectURL(blob),im=new Image();
     try{await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject;im.src=url;});remote=im;remoteAt=Date.now();}
     finally{URL.revokeObjectURL(url);}
    }
   }
  }
 }catch{delay=300;}
 setTimeout(cameraFrameLoop,Math.max(0,delay-(performance.now()-started)));
}
cameraFrameLoop();
window.addEventListener('beforeunload',()=>stream?.getTracks().forEach(t=>t.stop()));setTimeout(render,0);

let alignment=false;
function warp(){const w=innerWidth,h=innerHeight,pts=(s.cal.corners||[[0,0],[1,0],[1,1],[0,1]]).map(p=>[p[0]*w,p[1]*h]),src=[[0,0],[w,0],[w,h],[0,h]],a=[];for(let i=0;i<4;i++){const [x,y]=src[i],[u,v]=pts[i];a.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]);}for(let j=0;j<8;j++){let k=j;for(let i=j+1;i<8;i++)if(Math.abs(a[i][j])>Math.abs(a[k][j]))k=i;[a[j],a[k]]=[a[k],a[j]];if(Math.abs(a[j][j])<1e-8)return;const d=a[j][j];for(let n=j;n<9;n++)a[j][n]/=d;for(let i=0;i<8;i++)if(i!==j){const z=a[i][j];for(let n=j;n<9;n++)a[i][n]-=z*a[j][n];}}const q=a.map(r=>r[8]);canvas.style.transformOrigin='0 0';canvas.style.transform=`matrix3d(${q[0]},${q[3]},0,${q[6]},${q[1]},${q[4]},0,${q[7]},0,0,1,0,${q[2]},${q[5]},0,1)`;}

if(mode==='projector')installProjectorCalibration();
