"""Private personal place flags, separate from visits, challenges and journal tags."""
import json
from pathlib import Path
from .custom_maps import atomic_write, fields, text


def read(user_data):
    path=Path(user_data)/'personal-places.json'
    if not path.exists(): return {'birth':None,'places':{}}
    value=json.loads(path.read_text(encoding='utf-8-sig'))
    fields(value,('birth','places'))
    if not isinstance(value['places'],dict):raise ValueError('Invalid personal places')
    return value


def write(user_data,value):
    atomic_write(Path(user_data)/'personal-places.json',json.dumps(value,ensure_ascii=False,separators=(',',':')).encode())


def save(user_data,record,values):
    from .atlas import validate_date
    fields(values,('birth','residence','important'),('lodging',))
    values={**values,'lodging':values.get('lodging',{'enabled':False,'from':'','to':''})}
    if type(values['birth']) is not bool:raise ValueError('Invalid birthplace flag')
    for role in ('residence','important','lodging'):
        item=values[role];fields(item,('enabled','from','to'),('reason',) if role=='important' else ())
        if type(item['enabled']) is not bool:raise ValueError('Invalid personal place flag')
        first,last=validate_date(item['from']),validate_date(item['to'])
        if first and last and first>last:raise ValueError('End date must not precede start date')
        item['from'],item['to']=first,last
        if role=='important' and not text(item.get('reason',''),2000):raise ValueError('Invalid reason')
    data=read(user_data);key=record['kategoria']+':'+record['id']
    if values['birth']:
        if data['birth'] and data['birth']['key']!=key:raise ValueError('Birthplace is already set; remove it in User settings first')
        if not data['birth']:data['birth']={'key':key,'hidden':False}
    position=None
    try:position=[float(record['lon']),float(record['lat'])]
    except (ValueError,TypeError,KeyError):pass
    data['places'][key]={'category':record['kategoria'],'id':record['id'],'name':record['nazwa'],'position':position,
                         'residence':values['residence'],'important':values['important'],'lodging':values['lodging']}
    if not any(values[role]['enabled'] for role in ('residence','important','lodging')) and (not data['birth'] or data['birth']['key']!=key):
        data['places'].pop(key,None)
    write(user_data,data)
    return data


def clear_visit_roles(user_data, keys):
    """Removing the last visit clears birth/residence, preserving important places."""
    if not keys or not (Path(user_data)/'personal-places.json').exists():return
    data=read(user_data);changed=False
    for key in keys:
        if data['birth'] and data['birth']['key']==key:
            data['birth']=None;changed=True
        place=data['places'].get(key)
        if not place:continue
        if place['residence']['enabled']:
            place['residence']={'enabled':False,'from':'','to':''};changed=True
        if not any(place.get(role,{}).get('enabled') for role in ('important','lodging')):
            data['places'].pop(key);changed=True
    if changed:write(user_data,data)


def manage_birth(user_data,change):
    data=read(user_data)
    if change.get('action')=='hide-birth':
        fields(change,('action','hidden'))
        if type(change['hidden']) is not bool or not data['birth']:raise ValueError('No birthplace')
        data['birth']['hidden']=change['hidden']
    elif change.get('action')=='remove-birth':
        fields(change,('action','confirm'))
        if change['confirm'] is not True:raise ValueError('Confirmation required')
        old_key=data['birth']['key'] if data['birth'] else None
        data['birth']=None
        if old_key in data['places'] and not any(data['places'][old_key].get(role,{}).get('enabled') for role in ('residence','important','lodging')):
            data['places'].pop(old_key)
    else:raise ValueError('Unknown birthplace action')
    write(user_data,data)
    return data


def features(data,server,reference_date):
    from .atlas import read_visited_outlines
    from .focus_map import local_features
    cities={value['id'] for value in data['places'].values() if value['category']=='miasto'}
    city_geometry={f['properties']['division_id']:f['geometry'] for f in read_visited_outlines(getattr(server,'static_cities',{}),cities)['features']} if cities else {}
    result=[]
    for key,place in data['places'].items():
        roles=[]
        if data['birth'] and data['birth']['key']==key:roles.append(('birth','#d5a522',False))
        for role,color in [('residence','#2682d9'),('important','#26985c'),('lodging','#b56ad9')]:
            value=place.get(role,{'enabled':False})
            if value['enabled']:roles.append((role,color,bool(value['to'] and value['to']<reference_date)))
        if not roles:continue
        category=place['category'];geometry=None
        if category=='miasto':geometry=city_geometry.get(place['id'])
        elif category in ('panstwo','kontynent','rejon'):
            filename={'panstwo':'panstwa-lekkie.json.gz','kontynent':'kontynenty-obrysy.json.gz','rejon':'rejony.json.gz'}[category]
            attribute='country_id' if category=='panstwo' else 'id'
            feature=next((f for f in local_features(filename) if f['properties'].get(attribute)==place['id']),None)
            if feature:geometry=feature['geometry']
            if feature and geometry is None and category=='rejon':
                from .admin_boundaries import boundary_geometry
                geometry=boundary_geometry(place['id'])
        if geometry is None and place['position']:geometry={'type':'Point','coordinates':place['position']}
        if not geometry:continue
        for index,(role,color,past) in enumerate(roles):
            result.append({'type':'Feature','geometry':geometry,'properties':{'key':key,'category':category,'role':role,'color':color,'past':past,'offset':index*3,'name':place['name']}})
    return {'type':'FeatureCollection','features':result}
