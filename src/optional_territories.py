"""Reversible display profiles for optional countries and territories.

Bundled geography and saved visit IDs remain unchanged. All derived views use
the same profile; the switches express a user's map preference, not recognition.
"""
import gzip
import json
import math
from functools import lru_cache

KEYS = ('kosovo', 'western_sahara', 'taiwan', 'somaliland', 'northern_cyprus',
        'sealand', 'liberland', 'seborga', 'bougainville', 'iraqi_kurdistan', 'scotland', 'greenland',
        'east_african_federation', 'united_romania', 'united_ireland', 'united_cyprus')

EAC = ('BI','CD','KE','RW','SO','SS','TZ','UG')
SIACHEN = '1159320963'


def place_name(identifier,language='pl'):
    if identifier=='region:ES:529d0ae5ff6f':return 'Wyspy Kanaryskie' if language=='pl' else 'Canary Island'
    return None


def defaults():
    result={'territory_'+key:'off' for key in KEYS}
    result.update(territory_kosovo='on', territory_taiwan='on', territory_northern_cyprus='on',
                  territory_israel_palestine='separate', territory_expanded_japan='off')
    return result


def signature(layout=None):
    if layout is None:
        from .atlas import SETTINGS
        stat=SETTINGS.stat() if SETTINGS.exists() else None
        return _settings_signature(str(SETTINGS),stat.st_mtime_ns if stat else None,stat.st_size if stat else None)
    active=[key for key in KEYS if layout.get('territory_'+key,defaults()['territory_'+key]) == 'on']
    # Northern Cyprus is separate unless the new reunification switch is on.
    if 'northern_cyprus' not in active:active.append('northern_cyprus')
    if 'united_cyprus' in active:active.remove('northern_cyprus')
    for key in ('israel_palestine','expanded_japan'):
        value=layout.get('territory_'+key,defaults()['territory_'+key])
        if value not in ('off','separate'):active.append(key+':'+value)
    return tuple(active)


@lru_cache(maxsize=2)
def _settings_signature(path,modified,size):
    from .atlas import read_settings
    return signature(read_settings()[2])


@lru_cache(maxsize=1)
def definitions():
    from .atlas import MAP_DATA
    features=json.loads(gzip.decompress((MAP_DATA/'optional-territories.json.gz').read_bytes()))['features']
    from shapely.geometry import shape,mapping
    from shapely.ops import unary_union
    from .atlas import static_bytes
    raw=json.loads(gzip.decompress(static_bytes('podklad.json.gz')))
    ids={row[0] for row in raw_records()['panstwo'] if row[5] in EAC}
    geometry=unary_union([shape(f['geometry']) for f in raw['features'] if f['properties'].get('country_id') in ids])
    features.append({'type':'Feature','properties':{'key':'east_african_federation','id':'optional:east_african_federation',
        'name':'Federacja Wschodnioafrykańska','english':'East African Federation','code':'XF','parent':'KE',
        'continent':'africa','regions':[]},'geometry':mapping(geometry)})
    return features


def merge_targets(enabled):
    ids=code_ids();targets={SIACHEN:ids['IN']}
    if 'united_romania' in enabled:targets[ids['MD']]=ids['RO']
    if 'east_african_federation' in enabled:targets.update({ids[c]:'optional:east_african_federation' for c in EAC})
    if 'israel_palestine:israel' in enabled:targets[ids['PS']]=ids['IL']
    if 'israel_palestine:palestine' in enabled:targets[ids['IL']]=ids['PS']
    return targets


@lru_cache(maxsize=1)
def transfer_shapes():
    from .focus_map import administrative_features
    from shapely.geometry import shape,box
    from shapely.ops import unary_union
    regions = administrative_features()
    ireland=shape(next(f['geometry'] for f in regions if f['properties']['id']=='region:GB:304a7ea100d7'))
    sakhalin=shape(next(f['geometry'] for f in regions if f['properties']['id']=='ne:RUS-2616'))
    islands=list(sakhalin.geoms)
    kurils=[p for p in islands if p.bounds[0]>145]
    northern=unary_union([p for p in kurils if p.bounds[3]<45.6])
    broad=unary_union(kurils+[sakhalin.intersection(box(140,45,145,50))])
    return {'united_ireland':('GB','IE',ireland),'expanded_japan:northern':('RU','JP',northern),
            'expanded_japan:all':('RU','JP',broad)}


def active_transfers(enabled):
    if not any(key in enabled for key in ('united_ireland', 'expanded_japan:northern', 'expanded_japan:all')):
        return []
    return [value for key,value in transfer_shapes().items() if key in enabled]


@lru_cache(maxsize=1)
def origin_groups():
    # Recover original assignments by coordinates when a previous profile has
    # already supplied the merged country ID. Persisted visits remain reversible.
    from .atlas import static_bytes
    from shapely.geometry import shape
    ids=code_ids()
    definitions = [(('RO','MD'),()),(('IL','PS'),()),(EAC,('optional:east_african_federation',)),
                   (('GB','IE'),('optional:scotland','optional:sealand'))]
    wanted = {ids[code] for codes, _ in definitions for code in codes}
    raw = json.loads(gzip.decompress(static_bytes('podklad.json.gz')))['features']
    polygons = {feature['properties']['country_id']: shape(feature['geometry'])
                for feature in raw if feature['properties'].get('country_id') in wanted}
    groups = []
    for codes, extra in definitions:
        members={ids[c] for c in codes}|set(extra)
        candidates=[(id,polygons[id]) for id in members if id in polygons]
        if codes==EAC:
            p=next(p for p in metadata() if p['key']=='somaliland');members.add(p['id'])
            candidates.append((p['id'],next(g for props,g in territory_shapes() if props['id']==p['id'])))
        groups.append((members,candidates))
    return groups


def profile_name(identifier,enabled,language='pl'):
    # Border preferences never rename an existing country.
    return None


@lru_cache(maxsize=1)
def raw_records():
    from .atlas import static_bytes
    return json.loads(static_bytes('mapa.json'))


@lru_cache(maxsize=1)
def metadata():
    from shapely.geometry import shape
    result=[]
    for f in definitions():
        point=shape(f['geometry']).representative_point()
        result.append({**f['properties'],'position':[point.x,point.y],
                       'small':f['properties']['key'] in ('sealand','liberland','seborga'),
                       **({'geometry':f['geometry']} if f['properties']['key']=='sealand' else {})})
    return result


@lru_cache(maxsize=1)
def by_id():
    return {f['properties']['id']: f['properties'] for f in definitions()}


@lru_cache(maxsize=1)
def code_ids():
    return {**{row[5]: row[0] for row in raw_records()['panstwo'] if row[5]},
            **{p['code']:p['id'] for p in metadata()}}


@lru_cache(maxsize=1)
def capital_origins():
    from shapely.geometry import Point
    result={}
    for row in raw_records()['miasto']:
        if not row[8]:continue
        identifier=code_ids().get(row[5])
        if identifier is None:
            point=Point(*unproject(row[2],row[3]))
            identifier=next((p['id'] for p,g in territory_shapes() if g.covers(point)),None)
        result[row[0]]=identifier
    return result


def visible(identifier, enabled=None):
    enabled=signature() if enabled is None else enabled
    if identifier in merge_targets(enabled):return False
    props = by_id().get(identifier)
    return not props or props['key'] in enabled


def parent_id(identifier):
    props = by_id().get(identifier)
    return code_ids().get(props['parent']) if props else identifier


@lru_cache(maxsize=1)
def territory_shapes():
    from shapely.geometry import shape
    return [(f['properties'], shape(f['geometry'])) for f in definitions()]


def resolve(identifier, lon=None, lat=None, enabled=None, split=True):
    enabled = signature() if enabled is None else enabled
    if split and lon is not None and lat is not None:
        from shapely.geometry import Point
        point=Point(lon,lat)
        for members,candidates in origin_groups():
            if identifier not in members:continue
            for original,polygon in candidates:
                west,south,east,north=polygon.bounds
                if west<=lon<=east and south<=lat<=north and polygon.covers(point):
                    identifier=original;break
            break
        if identifier in (code_ids()['JP'],code_ids()['RU']) and transfer_shapes()['expanded_japan:all'][2].covers(point):
            identifier=code_ids()['RU']
    props = by_id().get(identifier)
    if props:
        if props['key'] in enabled:
            return merge_targets(enabled).get(identifier,identifier)
        identifier = code_ids()[props['parent']]
    if split and lon is not None and lat is not None:
        from shapely.geometry import Point
        for props, polygon in territory_shapes():
            candidates=(code_ids()[props['parent']], props['id'], None)
            if props['key']=='liberland':candidates+= (code_ids()['RS'],)
            if props['key'] not in enabled or identifier not in candidates:
                continue
            west,south,east,north = polygon.bounds
            if west <= lon <= east and south <= lat <= north and polygon.covers(Point(lon,lat)):
                return merge_targets(enabled).get(props['id'],props['id'])
        for source,target,polygon in active_transfers(enabled):
            if identifier in (code_ids()[source],code_ids()[target],None) and polygon.covers(Point(lon,lat)):
                identifier=code_ids()[target]
                break
    return merge_targets(enabled).get(identifier,identifier)


def row_country(row, identifier, split=True):
    if row.get('id') in capital_origins():return resolve(capital_origins()[row['id']],split=False)
    try:
        lon,lat = float(row['lon']),float(row['lat'])
    except (KeyError,ValueError,TypeError):
        lon=lat=None
    return resolve(identifier,lon,lat,split=split)


def related_country_ids(identifier):
    ids={identifier,parent_id(identifier)}
    enabled=signature()
    for props in metadata():
        if props['key'] not in enabled and code_ids()[props['parent']]==identifier:
            ids.add(props['id'])
    ids.update(source for source,target in merge_targets(enabled).items() if target==identifier)
    ids.update(code_ids()[source] for source,target,_ in active_transfers(enabled) if code_ids()[target]==identifier)
    return ids


@lru_cache(maxsize=3)
def geography(enabled, level='detail'):
    from .atlas import static_bytes
    from shapely.geometry import mapping,shape,Polygon,box
    from shapely.ops import unary_union
    filename={'detail':'podklad.json.gz','overview':'panstwa-lekkie.json.gz','simple':'panstwa-proste.json.gz'}[level]
    raw=json.loads(gzip.decompress(static_bytes(filename)))
    original={}
    for feature in raw['features']:
        identifier=feature['properties'].get('country_id')
        if identifier:original.setdefault(identifier,[]).append(feature)
    polygons={id:unary_union([shape(f['geometry']) for f in features]) for id,features in original.items()}
    for props,polygon in territory_shapes():
        identifier=props['id'];parent=code_ids()[props['parent']]
        if identifier in original:
            # Existing countries already share this level's exact borders.
            # Never union a detailed copy over their simplified coastline.
            if props['key'] not in enabled:
                polygons[parent]=unary_union([polygons.get(parent,Polygon()),polygons.pop(identifier)])
            continue
        if props['key'] not in enabled or props['key']=='east_african_federation':continue
        if props['key'] not in ('sealand','liberland','seborga'):
            land=polygons[parent]
            if props['key']=='bougainville':
                parts=list(land.geoms) if land.geom_type=='MultiPolygon' else [land]
                mask=polygon.buffer(.2)
                polygon=unary_union([p for p in parts if mask.covers(p.representative_point())])
            else:
                # Match coastal vertices to the parent while preserving the
                # administrative division inland. Both sides use one partition.
                tolerance={'detail':.03,'overview':.2,'simple':.75}[level]
                coastal=polygon.buffer(tolerance).difference(land.buffer(-tolerance))
                polygon=land.intersection(unary_union([polygon,coastal]))
        polygons[identifier]=polygon
        polygons[parent]=polygons[parent].difference(polygon)
        if props['key']=='liberland':polygons[code_ids()['RS']]=polygons[code_ids()['RS']].difference(polygon)
    # Apply unions after optional splits so detached territories stay independent.
    for source,target in merge_targets(enabled).items():
        if source in polygons:polygons[target]=unary_union([polygons.get(target,Polygon()),polygons.pop(source)])
    for source,target,polygon in active_transfers(enabled):
        if source=='GB' and target=='IE' and code_ids()['GB'] in polygons:
            # Use this level's own coastline, not an administrative outline
            # whose vertices differ from the simplified country geometry.
            land=polygons[code_ids()['GB']]
            parts=list(land.geoms) if land.geom_type=='MultiPolygon' else [land]
            northern=[p for p in parts if -9<p.representative_point().x<-5.2 and 53.8<p.representative_point().y<55.6]
            if northern:polygon=unary_union(northern)
        if source=='RU' and target=='JP' and code_ids()['RU'] in polygons:
            land=polygons[code_ids()['RU']]
            parts=list(land.geoms) if land.geom_type=='MultiPolygon' else [land]
            all_islands='expanded_japan:all' in enabled
            islands=[p for p in parts if p.bounds[0]>145 and p.bounds[2]<157 and p.bounds[1]>43 and p.bounds[3]<(51.2 if all_islands else 45.6)]
            if all_islands:
                islands += [p.intersection(box(140,45,145,50)) for p in parts if 140<p.bounds[0]<145 and 53<p.bounds[3]<55]
            polygon=unary_union(islands)
        source,target=code_ids()[source],code_ids()[target]
        if source in polygons:polygons[source]=polygons[source].difference(polygon)
        if target in polygons:polygons[target]=unary_union([polygons[target],polygon])
    return {'type':'FeatureCollection','features':[{'type':'Feature','properties':{'kind':'country','country_id':id},
        'geometry':mapping(polygon)} for id,polygon in polygons.items() if not polygon.is_empty]}


def project(lon,lat):
    p=math.radians(lat);p2=p*p;p4=p2*p2
    return (500+182.75*math.radians(lon)*(.8707-.131979*p2+p4*(-.013791+p4*(.003971*p2-.001529*p4))),
            260-182.75*p*(1.007226+p2*(.015085+p4*(-.044475+.028874*p2-.005916*p4))))


def svg_path(geometry):
    polygons=geometry['coordinates'] if geometry['type']=='MultiPolygon' else [geometry['coordinates']]
    return ' '.join('M'+' '.join(f'{x:.5f},{y:.5f}' for x,y in (project(*p[:2]) for p in ring))+'Z' for rings in polygons for ring in rings)


@lru_cache(maxsize=3)
def records(enabled):
    from shapely.geometry import shape
    geometry={f['properties']['country_id']:f['geometry'] for f in geography(enabled, 'overview')['features']}
    overrides_by_id = by_id()
    changed = set(merge_targets(enabled).values())
    changed.update(code_ids()[p['parent']] for p in metadata())
    changed.update(code_ids()[code] for source, target, _ in active_transfers(enabled) for code in (source, target))
    countries=[]
    for raw in raw_records()['panstwo']:
        if not visible(raw[0],enabled):continue
        row=list(raw)
        if row[0] in overrides_by_id:
            props=overrides_by_id[row[0]];row[1]=props['name'];row[5]=props['code']
        # Rebuild only affected paths; unchanged shapes keep their compact SVG.
        if row[0] in geometry and (row[0] in overrides_by_id or row[0] in changed):
            row[2]=svg_path(geometry[row[0]])
        row[1]=profile_name(row[0],enabled) or row[1]
        countries.append(row)
    known={row[0] for row in countries}
    for props in metadata():
        if props['key'] not in enabled or props['id'] in known:continue
        polygon=shape(geometry[props['id']]);point=polygon.representative_point();x,y=project(point.x,point.y)
        countries.append([props['id'],props['name'],svg_path(geometry[props['id']]),x,y,props['code']])
    codes={p[0]:p[5] for p in countries};names={p[0]:p[1] for p in countries}
    cities=[]
    for raw in raw_records()['miasto']:
        row=list(raw)
        if row[5]:
            lon,lat=unproject(row[2],row[3]);identifier=resolve(code_ids().get(row[5]),lon,lat,enabled)
            if row[0] in capital_origins():identifier=resolve(capital_origins()[row[0]],enabled=enabled,split=False)
            if identifier in codes:row[5]=codes[identifier];row[6]=names[identifier]
        cities.append(row)
    overrides=[{'id':id,'code':code,'name':name,'english':profile_name(id,enabled,'en'),
                'key':'variant','parent':code,'regions':[]} for code,id in code_ids().items()
               if (name:=profile_name(id,enabled))]
    return {**raw_records(),'panstwo':countries,'miasto':cities,'optionalTerritories':overrides+metadata(),
            'countryRedirects':{**merge_targets(enabled),**{p['id']:resolve(p['id'],enabled=enabled,split=False)
                for p in metadata() if not visible(p['id'],enabled)}}}


def all_records():
    # Startup only needs country identity. Build geometry for the active profile on demand.
    rows={r[0]:r for r in raw_records()['panstwo']}
    for props in metadata():
        identifier = props['id']
        x, y = project(*props['position'])
        rows[identifier] = [identifier, props['name'], '', x, y, props['code']]
    return {**raw_records(),'panstwo':list(rows.values())}


def country_names(language='pl'):
    result={p['code']:p['english' if language=='en' else 'name'] for p in metadata()}
    result.update({code:name for code,id in code_ids().items() if (name:=profile_name(id,signature(),language))})
    return result


def region_features(features, enabled=None):
    enabled=signature() if enabled is None else enabled
    ids=code_ids();codes={value:key for key,value in ids.items()}
    codes.update({p['id']:p['code'] for p in metadata()})
    hidden={id for p in metadata() if p['key'] in enabled and p['key'] in ('scotland','bougainville') for id in p['regions']}
    result=[]
    for feature in features:
        props=feature['properties']
        if props['id'] in hidden:continue
        identifier=resolve(ids.get(props['country']),props.get('lon'),props.get('lat'),enabled)
        code=codes.get(identifier,props['country'])
        result.append(feature if code==props['country'] else {**feature,'properties':{**props,'country':code}})
    return result


def region_index(index):
    transformed={f['properties']['id']:f for f in region_features([f for f,_ in index])}
    return [(transformed[f['properties']['id']],bounds) for f,bounds in index if f['properties']['id'] in transformed]


def display_rows(rows,server,diary=False):
    enabled=signature()
    from .atlas import read_settings
    language=read_settings()[2]['language']
    lifted={id for p in metadata() if p['key'] in enabled and p['key'] in ('scotland','bougainville') for id in p['regions']}
    result=[]
    for row in rows:
        if (name:=place_name(row['id'],language)):row={**row,'nazwa':name}
        if row['kategoria']=='panstwo':
            if not visible(row['id'],enabled):
                if not diary:continue
                parent=resolve(row['id'],enabled=enabled,split=False)
                row={**row,'nazwa':server.countries[parent]['nazwa'],'panstwo_id':parent}
                row['country_code']=next((code for code,id in server.country_codes.items() if id==parent),'')
            elif row['id'] in by_id():row={**row,'nazwa':by_id()[row['id']]['name']}
            row={**row,'nazwa':profile_name(row.get('panstwo_id') or row['id'],enabled) or row['nazwa']}
        elif row['kategoria'] in ('miasto','rejon'):
            if not diary and row['kategoria']=='rejon' and row['id'] in lifted:continue
            identifier=row_country(row,row.get('panstwo_id') or server.places.get((row['kategoria'],row['id']),{}).get('panstwo_id'))
            if identifier:row={**row,'panstwo_id':identifier}
        result.append(row)
    return result


def invalidate(server):
    from . import focus_map,atlas
    for fn in (focus_map.local_features,focus_map.focus_area,focus_map.area_counts,atlas.country_shapes):fn.cache_clear()
    server._linked_version=None
    server._territory_index_key=None
    _settings_signature.cache_clear()


def geography_file(filename):
    enabled=signature()
    if filename=='mapa.json':return records(enabled)
    if filename in ('podklad.json.gz','panstwa-lekkie.json.gz','panstwa-proste.json.gz'):
        return geography(enabled,{'podklad.json.gz':'detail','panstwa-lekkie.json.gz':'overview','panstwa-proste.json.gz':'simple'}[filename])
    raise ValueError('Unsupported geography file')


def source_codes(code):
    props=next((p for p in metadata() if p['code']==code),None)
    result={code,props['parent']} if props else {code}
    result.update(p['code'] for p in metadata() if p['key'] not in signature() and p['parent']==code)
    result.update(c for c,id in code_ids().items() if merge_targets(signature()).get(id)==code_ids().get(code))
    result.update(source for source,target,_ in active_transfers(signature()) if target==code)
    return sorted(result)


def unproject(x,y):
    south,north=-85,85
    for _ in range(24):
        mid=(south+north)/2
        if project(0,mid)[1]>y:south=mid
        else:north=mid
    lat=(south+north)/2
    return (x-500)/(project(1,lat)[0]-500),lat


def place_features(data):
    enabled=signature();ids=code_ids();codes={value:key for key,value in ids.items()}
    codes.update({p['id']:p['code'] for p in metadata()})
    features=[]
    for feature in data['features']:
        props=feature['properties'];lon,lat=props.get('lon'),props.get('lat')
        if lon is None or lat is None:
            geometry=feature.get('geometry')
            if not geometry:features.append(feature);continue
            if geometry['type']=='Point':lon,lat=geometry['coordinates'][:2]
            else:
                from shapely.geometry import shape
                point=shape(geometry).representative_point();lon,lat=point.x,point.y
        identifier=resolve(ids.get(props.get('country','')),lon,lat,enabled)
        # Keep explicit capital assignments across coarse disputed borders,
        # while still applying country unions and optional-country switches.
        capital=capital_origins().get(props.get('legacy_id')) or capital_origins().get(props.get('division_id'))
        if capital:identifier=resolve(capital,enabled=enabled,split=False)
        code=codes.get(identifier,props.get('country',''))
        features.append(feature if code==props.get('country') else {**feature,'properties':{**props,'country':code}})
    return {**data,'features':features}
