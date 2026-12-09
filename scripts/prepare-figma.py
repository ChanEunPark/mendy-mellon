"""Prepare the nine original Figma SVG exports without redrawing their geometry."""
import base64,copy,json,hashlib
import xml.etree.ElementTree as E
from pathlib import Path
from zipfile import ZipFile
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/assets/figma'
SRC=ROOT/'references/figma'
SRC.mkdir(parents=True,exist_ok=True)
SVG='http://www.w3.org/2000/svg';XL='http://www.w3.org/1999/xlink'
E.register_namespace('',SVG);E.register_namespace('xlink',XL)
manifest={}
for name in ['tutorial','alignment','draw','drawn','area','color','pattern','patch','result']:
 src=SRC/(name+'.svg')
 if not src.exists():src.write_bytes((OUT/(name+'.svg')).read_bytes())
 root=E.fromstring(src.read_text())
 # Deduplicate the exact embedded JPEG. Keep Figma's image transform unchanged.
 for image in root.iter('{'+SVG+'}image'):
  href=image.get('{'+XL+'}href','')
  if href.startswith('data:'):
   header,b64=href.split(',',1);data=base64.b64decode(b64)
   ext='jpg' if 'jpeg' in header else 'png'
   filename='image-'+hashlib.sha256(data).hexdigest()[:12]+'.'+ext
   (OUT/filename).write_bytes(data);image.set('{'+XL+'}href','/assets/figma/'+filename)
 # Locate the camera/photo rectangle by its Figma image fill.
 for el in root.iter('{'+SVG+'}rect'):
  if el.get('fill','').startswith('url(#pattern0_') and name!='tutorial':
   el.set('data-camera','true')
 # Preserve and identify the original area, so real user input can replace it.
 for el in root.iter('{'+SVG+'}path'):
  if name in ['area','drawn'] and el.get('fill')=='#FF6B43' and el.get('fill-opacity')=='0.5':el.set('data-example-area','true')
 # The palette geometry is exported directly from the user's vectors.
 swatches=[]
 if name in ['color','pattern','patch']:
  for el in root.iter('{'+SVG+'}path'):
   if el.get('stroke') in ['#C8BDAA','#FF6B43'] and el.get('fill','').startswith('#') and len(el.get('d',''))>150:
    swatches.append(el)
  for i,el in enumerate(swatches):
   el.set('data-swatch',str(i));el.set('data-default-stroke',el.get('stroke','#C8BDAA'))
  manifest[name]=[{'fill':el.get('fill'),'d':el.get('d')} for el in swatches]
 if name=='drawn':
  for el in root.iter('{'+SVG+'}g'):
   if el.get('opacity')=='0.5':el.set('data-example-area','true')
 # Export original stitched tiles for live projection; retain the exact original stitch paths.
 if name=='pattern':
  for mask in root.iter('{'+SVG+'}mask'):
   if not mask.get('id','').startswith('mask') or mask.get('x') is None:continue
   i=int(mask.get('id').split('_')[0][4:])
   parent=next(p for p in root.iter() if mask in list(p));items=list(parent);at=items.index(mask)
   if at==0 or at+1>=len(items):continue
   shape=copy.deepcopy(items[at-1]);m=copy.deepcopy(mask);g=copy.deepcopy(items[at+1])
   tile=E.Element('{'+SVG+'}svg',{'width':'64','height':'64','viewBox':f"{mask.get('x')} {mask.get('y')} 64 64",'fill':'none'})
   shape.set('stroke','none');shape.set('stroke-width','0');shape.set('data-fabric','true')
   tile.extend([shape,m,g]);E.ElementTree(tile).write(OUT/f'pattern-tile-{i}.svg',encoding='unicode')
 E.ElementTree(root).write(OUT/(name+'.svg'),encoding='unicode')
 # Camera crop for native canvas drawing/export: the same pattern, use transform and image.
 if name=='draw':
  defs=next(x for x in root if x.tag.endswith('defs'))
  pattern=next(x for x in defs if x.tag.endswith('pattern'));image=next(root.iter('{'+SVG+'}image'))
  camera=E.Element('{'+SVG+'}svg',{'width':'393','height':'600','viewBox':'0 0 393 600','fill':'none'})
  newdefs=E.SubElement(camera,'{'+SVG+'}defs');newdefs.extend([copy.deepcopy(pattern),copy.deepcopy(image)])
  E.SubElement(camera,'{'+SVG+'}rect',{'width':'393','height':'600','fill':'url(#'+pattern.get('id')+')'})
  # Standalone image must embed its bitmap for canvas export to stay origin clean.
  for im in camera.iter('{'+SVG+'}image'):
   asset=ROOT/'public'/im.get('{'+XL+'}href').lstrip('/')
   im.set('{'+XL+'}href','data:image/jpeg;base64,'+base64.b64encode(asset.read_bytes()).decode())
  E.ElementTree(camera).write(OUT/'camera.svg',encoding='unicode')
(OUT/'palettes.json').write_text(json.dumps(manifest))
for archive in Path('/Users/crystalchaneunpark/Downloads').glob('IxD P2 - Repair_gif*.zip'):
 with ZipFile(archive) as z:
  for n in z.namelist():
   if n.lower().endswith('.gif'):(OUT/'tutorial.gif').write_bytes(z.read(n))
print({k:len(v) for k,v in manifest.items()})
