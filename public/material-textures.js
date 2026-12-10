// Small reusable twill tile: deterministic yarn variation, no image downloads.
const denimTiles=new Map();
function denimTile(color){
 if(denimTiles.has(color))return denimTiles.get(color);
 const tile=document.createElement('canvas');tile.width=tile.height=96;
 const c=tile.getContext('2d');c.fillStyle=color;c.fillRect(0,0,96,96);
 let seed=417;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let y=0;y<96;y+=2){
  c.strokeStyle=`rgba(7,16,29,${.05+random()*.07})`;c.lineWidth=.7;c.beginPath();c.moveTo(0,y+.5);c.lineTo(96,y+.5);c.stroke();
 }
 // Three-over-one diagonal warp, with fine pale weft fibers between ridges.
 for(let y=-6;y<102;y+=3)for(let x=-6;x<102;x+=3){
  const over=((x/3+y/3)%4+4)%4!==0;
  c.strokeStyle=over?`rgba(255,247,224,${.07+random()*.12})`:`rgba(4,13,24,${.10+random()*.10})`;
  c.lineWidth=over?1.1:.8;c.beginPath();c.moveTo(x+.3,y+2.5);c.lineTo(x+2.8,y+.2);c.stroke();
 }
 for(let i=0;i<1100;i++){const x=random()*96,y=random()*96;c.fillStyle=i%3?'rgba(255,248,231,.055)':'rgba(5,14,25,.09)';c.fillRect(x,y,.45,1+random()*1.8);}
 denimTiles.set(color,tile);return tile;
}
function addDenimFabric(svg,color,id){
 const ns='http://www.w3.org/2000/svg';
 const defs=document.createElementNS(ns,'defs'),pattern=document.createElementNS(ns,'pattern'),image=document.createElementNS(ns,'image');
 pattern.id=id;pattern.setAttribute('patternUnits','userSpaceOnUse');pattern.setAttribute('width','24');pattern.setAttribute('height','24');
 image.setAttribute('width','24');image.setAttribute('height','24');image.setAttribute('href',denimTile(color).toDataURL());pattern.append(image);defs.append(pattern);svg.prepend(defs);return `url(#${id})`;
}
let threadTextureId=0;
function textureThreads(svg,color){
 const fiberId="thread-fibers-"+(++threadTextureId);
 const ns='http://www.w3.org/2000/svg';
 const make=(tag,attrs)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
 const defs=make('defs',{});
 const fiber=make('pattern',{id:fiberId,width:1.15,height:1.15,patternUnits:'userSpaceOnUse',patternTransform:'rotate(34)'});
 fiber.append(make('path',{d:'M0 .2H1.35',stroke:'#FFFFFF','stroke-opacity':'.55','stroke-width':'.16'}),make('path',{d:'M0 .8H1.35',stroke:'#15232B','stroke-opacity':'.34','stroke-width':'.12'}));
 defs.append(fiber);svg.prepend(defs);
 const threads=[...svg.querySelectorAll('path[stroke="#FFFCF7"],path[stroke="#A18D76"]')];
 for(const original of threads){
  const width=Math.max(.55,Number(original.getAttribute('stroke-width')||.48)*1.65);
  const group=make('g',{'data-thread':'textured'});
  const layer=(stroke,w,opacity,transform)=>{const el=original.cloneNode(false);el.setAttribute('stroke',stroke);el.setAttribute('stroke-width',w);el.setAttribute('stroke-linecap','round');el.setAttribute('stroke-linejoin','round');el.setAttribute('fill','none');if(opacity)el.setAttribute('opacity',opacity);if(transform)el.setAttribute('transform',transform);return el;};
  group.append(layer('#0D1720',width+.32,.38,'translate(0 .26)'),layer(color||original.getAttribute('stroke'),width),layer('#FFFFFF',width*.22,.55,'translate(-.13 -.13)'),layer('url(#'+fiberId+')',width*.9));
  original.replaceWith(group);
 }
}
