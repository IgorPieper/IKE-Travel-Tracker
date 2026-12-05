"""Build small transparent, offline XYZ relief tiles from public-domain Natural Earth."""
import io,json,zipfile,math
from pathlib import Path
import numpy as np
from PIL import Image,ImageFilter
ROOT=Path(__file__).resolve().parents[1]

def prepare():
 output=ROOT/'data/challenges/mountain-relief';output.mkdir(exist_ok=True)
 Image.MAX_IMAGE_PIXELS=150_000_000
 with zipfile.ZipFile(ROOT/'.local/SR_LR.zip') as archive:
  with Image.open(io.BytesIO(archive.read('SR_LR.tif'))) as image:
   # Mercator rows sample the original geographic raster; avoid moving ridges.
   image=image.resize((4096,2048),Image.Resampling.LANCZOS)
   source=np.asarray(image)
   size=4096
   lat=np.degrees(np.arctan(np.sinh(math.pi*(1-2*(np.arange(size)+.5)/size))))
   row=np.clip(((90-lat)/180*2048).astype(int),0,2047)
   gray=source[row,:].astype(np.int16)
 # Flat lowlands and water are transparent. Only slope shading survives.
 delta=gray-206
 alpha=np.clip((np.abs(delta)-5)*3,0,105).astype('uint8')
 rgb=np.empty((size,size,4),dtype='uint8')
 for channel,(dark,light) in enumerate([(132,203),(119,189),(96,163)]):rgb[:,:,channel]=np.where(delta<0,dark,light)
 rgb[:,:,3]=alpha
 relief=Image.fromarray(rgb)
 blank=output/'empty.webp';Image.new('RGBA',(256,256)).save(blank,'WEBP',lossless=True)
 tiles=[];total=0
 for z in range(5):
  count=2**z
  scaled=relief.resize((256*count,256*count),Image.Resampling.LANCZOS)
  for x in range(count):
   for y in range(count):
    tile=scaled.crop((256*x,256*y,256*(x+1),256*(y+1)))
    if tile.getchannel('A').getextrema()[1]<2:continue
    name=f'{z}-{x}-{y}.webp';tile.save(output/name,'WEBP',quality=72,method=1)
    tiles.append(name);total+=(output/name).stat().st_size
 (output/'manifest.json').write_text(json.dumps(dict(tiles=tiles,maxzoom=4,source='Natural Earth Shaded Relief Basic 3.2.0; SRTM Plus',url='https://www.naturalearthdata.com/downloads/10m-raster-data/10m-shaded-relief/',licence='Public domain',bytes=total)),encoding='utf-8')
 relief.resize((1000,1000)).save(ROOT/'.local/mountain-relief-preview.png')
 print(len(tiles),'relief tiles;',total//1024,'KiB')
if __name__=='__main__':prepare()
