"""Crop user-supplied landmark illustrations into small offline assets.

Legacy building-photo URLs stay unchanged. No network requests are made.
"""
import html
import json
from pathlib import Path
from PIL import Image, ImageOps

ROOT=Path(__file__).resolve().parents[1]
OUTPUT=ROOT/'data/challenges/building-photos'
SOURCES=ROOT/'data/sources/architectural-icons'
# Original sheet order. Removed Casa tiles deliberately remain unused.
TILES=[
 ['petra','angkor-wat','bagan','st-peters','big-ben','borobudur','blue-mosque'],
 [None,None,'christ-redeemer','chichen-itza','hagia-sophia','hallgrimskirkja','chartres'],
 ['cologne','colosseum','pisa','machu-picchu','golden-gate','notre-dame','mont-saint-michel'],
 ['sydney-opera','shwedagon','parthenon','louvre','potala','djoser','sagrada-familia'],
 ['st-basils','liberty','stonehenge','taj-mahal','terracotta-army','giza','abu-simbel'],
 ['badaling','sphinx','eiffel','forbidden-city','himeji','kailasa','lotus-temple','temple-heaven'],
]
ROWS=[(9,134),(185,319),(369,494),(545,657),(707,816),(867,968)]
COLUMNS=[6,225,441,658,875,1092,1310,1530]
LAST_COLUMNS=[6,210,374,552,745,949,1152,1345,1530]

EXTRA_TILES=[
 ['bucharest-parliament','budapest-parliament','moai','neuschwanstein','arc-triomphe'],
 ['brandenburg-gate','malbork','versailles','itsukushima-torii','bran'],
 ['ksiaz','tower-bridge','sphere','mount-rushmore','las-lajas'],
 ['sanctuary-truth','wat-rong-khun','statue-unity','milan-cathedral','prambanan'],
]
EXTRA_ROWS=[(12,222),(290,499),(570,774),(844,1048)]
EXTRA_COLUMNS=[6,287,562,842,1121,1398]

def prepare():
 OUTPUT.mkdir(parents=True,exist_ok=True)
 features=json.loads((ROOT/'data/challenges/ikony-architektury.json').read_text(encoding='utf-8'))['features']
 active={f['properties']['id']:f['properties'] for f in features}
 records=[]
 with Image.open(SOURCES/'sheet.webp') as sheet:
  for row,ids in enumerate(TILES):
   columns=LAST_COLUMNS if row==5 else COLUMNS
   top,bottom=ROWS[row]
   for col,key in enumerate(ids):
    if key not in active:continue
    box=(columns[col]+4,top,columns[col+1]-4,bottom)
    tile=sheet.crop(box).convert('RGB');source='sheet.webp'
    corrections={'badaling':('great-wall.webp',(4,2,133,71)),
                 'terracotta-army':('terracotta-army.webp',(8,0,142,79))}
    if key in corrections:
     source,box=corrections[key]
     with Image.open(SOURCES/source) as corrected:tile=corrected.crop(box).convert('RGB')
    tile=ImageOps.pad(tile,(240,160),color='white',method=Image.Resampling.LANCZOS)
    target=OUTPUT/(key+'.webp');tile.save(target,'WEBP',quality=82,method=6)
    records.append(dict(id=key,name=active[key]['english'],source='user-provided',source_file=source,crop=list(box),width=240,height=160,bytes=target.stat().st_size,changes='Cropped without caption; padded and compressed to WebP.'))
 with Image.open(SOURCES/'sheet-2.webp') as sheet:
  for row,ids in enumerate(EXTRA_TILES):
   top,bottom=EXTRA_ROWS[row]
   for col,key in enumerate(ids):
    box=(EXTRA_COLUMNS[col]+5,top,EXTRA_COLUMNS[col+1]-5,bottom)
    tile=ImageOps.pad(sheet.crop(box).convert('RGB'),(240,160),color='white',method=Image.Resampling.LANCZOS)
    target=OUTPUT/(key+'.webp');tile.save(target,'WEBP',quality=82,method=6)
    records.append(dict(id=key,name=active[key]['english'],source='user-provided',source_file='sheet-2.webp',crop=list(box),width=240,height=160,bytes=target.stat().st_size,changes='Cropped without caption; padded and compressed to WebP.'))
 with Image.open(SOURCES/'sheet-3.webp') as sheet:
  boxes={'african-renaissance':(5,5,488,505),'nidaros':(506,5,1029,505),'garuda-wisnu':(1043,0,1536,505),'besakih':(57,529,745,1009),'meenakshi':(786,524,1453,1009)}
  for key,box in boxes.items():
   tile=ImageOps.pad(sheet.crop(box).convert('RGB'),(240,160),color='white',method=Image.Resampling.LANCZOS)
   target=OUTPUT/(key+'.webp');tile.save(target,'WEBP',quality=82,method=6)
   records.append(dict(id=key,name=active[key]['english'],source='user-provided',source_file='sheet-3.webp',crop=list(box),width=240,height=160,bytes=target.stat().st_size,changes='Cropped and compressed to WebP.'))
 if {r['id'] for r in records}!=set(active):raise ValueError('Illustrations do not cover the active catalogue')
 # Delete only obsolete generated images in this exact output directory.
 for path in OUTPUT.glob('*.webp'):
  if path.stem not in active:path.unlink()
 (OUTPUT/'credits.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 names=''.join('<li>'+html.escape(r['name'])+'</li>' for r in sorted(records,key=lambda r:r['name']))
 (OUTPUT/'credits.html').write_text('''<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2064%2064%22%3E%3Ctext%20x%3D%2232%22%20y%3D%2255%22%20text-anchor%3D%22middle%22%20font-size%3D%2256%22%20font-family%3D%22Segoe%20UI%20Emoji%2CApple%20Color%20Emoji%2Csans-serif%22%3E%F0%9F%A7%AD%3C%2Ftext%3E%3C%2Fsvg%3E">
<title>IKE Travel Tracker — Illustrations</title><style>body{font:15px/1.6 system-ui;max-width:900px;margin:40px auto;padding:0 20px;color:#e9eaf4;background:#1e2231}</style>
<h1>Architectural Icons — Illustrations</h1><p>Illustrations supplied by the app author. Individual assets were cropped from the supplied sheets, with separate corrected Great Wall and Terracotta Army illustrations. Captions were removed and files compressed to WebP.</p><ul>'''+names+'</ul>',encoding='utf-8')
 print(f'{len(records)} illustrations, {sum(r["bytes"] for r in records)/1024:.0f} KiB total')

if __name__=='__main__':prepare()
