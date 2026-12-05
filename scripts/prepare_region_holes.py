"""Remove circular placeholder holes that have no named regional counterpart."""
import gzip,json,math,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from src.focus_map import bounds,contains

def round_hole(ring):
    if len(ring)<32:return False
    xs=[p[0] for p in ring];ys=[p[1] for p in ring]
    cx,cy=(min(xs)+max(xs))/2,(min(ys)+max(ys))/2
    rx,ry=(max(xs)-min(xs))/2,(max(ys)-min(ys))/2
    if not rx or not ry:return False
    return all(abs(math.hypot((x-cx)/rx,(y-cy)/ry)-1)<.01 for x,y in ring)

def remove_unlabeled_round_holes(data):
    regions=[f for f in data['features'] if f.get('geometry') and f['properties'].get('level','region')=='region']
    extents={f['properties']['id']:bounds(f['geometry']) for f in regions};removed=[]
    for feature in regions:
        geometry=feature['geometry'];polygons=geometry['coordinates'] if geometry['type']=='MultiPolygon' else [geometry['coordinates']]
        for rings in polygons:
            kept=[rings[0]]
            for ring in rings[1:]:
                if not round_hole(ring):kept.append(ring);continue
                w,s,e,n=bounds({'type':'Polygon','coordinates':[ring]});x,y=(w+e)/2,(s+n)/2
                named=False
                for other in regions:
                    if other is feature:continue
                    ow,os,oe,on=extents[other['properties']['id']]
                    if ow<=x<=oe and os<=y<=on and contains(other['geometry'],x,y):named=True;break
                if named:kept.append(ring)
                else:removed.append(feature['properties']['id'])
            rings[:]=kept
    return removed

def prepare():
    path=ROOT/'data/maps/rejony.json.gz';data=json.loads(gzip.decompress(path.read_bytes()))
    removed=remove_unlabeled_round_holes(data)
    if removed:path.write_bytes(gzip.compress(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
    print('Removed unlabeled circular regional holes:',removed)
if __name__=='__main__':prepare()
