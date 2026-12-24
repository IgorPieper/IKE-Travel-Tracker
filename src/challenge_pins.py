"""Main-map mirrors for visited point challenges; special maps are isolated."""
import json
import uuid
from functools import lru_cache

FILES={'latarnia':'latarnie-wyzwanie.json.gz','hewelion':'heweliony.json','zamek':'polskie-zamki.json',
 'szczyt':'gorskie-szczyty.json','budowla':'ikony-architektury.json','dzik':'boars-wyzwanie.json',
 'kaplica':'calvary-wyzwanie.json','krasnal':'dwarfs-wyzwanie.json','podziemie':'underground-wyzwanie.json'}

@lru_cache(maxsize=9)
def catalogue(category):
    import gzip
    from .atlas import static_bytes
    raw=static_bytes(FILES[category])
    data=json.loads(gzip.decompress(raw) if FILES[category].endswith('.gz') else raw)
    return {f['properties']['id']:f for f in data['features']}

def sync_pins(rows,enabled,changed=None):
    from .atlas import read_settings
    language=read_settings()[2]['language']
    selected={r['kategoria']+':'+r['id']:r for r in rows if r['kategoria'] in FILES and r.get('tryb')!='plan'}
    rows=[r for r in rows if not r.get('source_challenge') or r['source_challenge'] in selected]
    if not enabled:return rows
    existing={r.get('source_challenge') for r in rows if r.get('source_challenge')}
    for key,row in selected.items():
        category,identifier=row['kategoria'],row['id']
        if key in existing or changed and changed!=(category,identifier):continue
        feature=catalogue(category).get(identifier)
        if not feature or feature['geometry']['type']!='Point':continue
        p=feature['properties'];lon,lat=feature['geometry']['coordinates'][:2]
        description=[]
        for field in ('description','clue','location','hint','meaning','symbolism','reason','country','height','tier'):
            value=p.get(field+'_en',p.get(field)) if language=='en' else p.get(field)
            if isinstance(value,(str,int,float)) and str(value) and str(value) not in description:description.append(str(value))
        rows.append({'kategoria':'pinezka','id':str(uuid.uuid5(uuid.NAMESPACE_URL,'ike-travel-tracker/challenge/'+key)),
            'nazwa':p['name'][:100],'lon':lon,'lat':lat,'opis_dlugi':'\n'.join(description)[:3000],
            'kolor':'#b695e5','source_challenge':key,'frequent':'1','data':''})
    return rows
