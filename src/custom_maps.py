"""Data-only special maps. No access to the atlas progress or its integrations."""
import csv
import io
import json
import math
import os
import re
import tempfile
import time
from pathlib import Path
from urllib.parse import urlsplit

AREA_TYPES = {'world', 'continent', 'country', 'region', 'subregion', 'city', 'village', 'custom'}
SYMBOLS = {'circle', 'pin', 'star', 'flag', 'castle', 'diamond'}
PROGRESS_FIELDS = ('pin', 'completed', 'checks')


def identifier(value, maximum=64):
    return (isinstance(value, str) and len(value) <= maximum
            and re.fullmatch(r'[a-z][a-z0-9-]*', value) is not None)


def text(value, maximum=2000, required=False):
    return (isinstance(value, str) and len(value) <= maximum and (not required or bool(value.strip()))
            and not any((ord(c) < 32 and c not in '\n\t') or ord(c) == 127 or 0xD800 <= ord(c) <= 0xDFFF for c in value))


def fields(value, required, optional=()):
    if not isinstance(value, dict) or not set(required) <= value.keys() or value.keys() - set(required) - set(optional):
        raise ValueError('Unsupported special map fields')


def number(value, low, high):
    return type(value) in (int, float) and math.isfinite(value) and low <= value <= high


def items(value, maximum, minimum=0):
    if not isinstance(value, list) or not minimum <= len(value) <= maximum:
        raise ValueError('Invalid item count')


def language_code(value):
    return isinstance(value, str) and len(value) <= 35 and re.fullmatch(r'[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*', value) is not None


def validate_map(data):
    fields(data, ('format', 'version', 'id', 'name', 'views', 'markers', 'pins'), ('description', 'author', 'icon', 'sources', 'language'))
    if (data['format'] != 'ike-travel-tracker-map' or type(data['version']) is not int or data['version'] != 1
            or not identifier(data['id']) or not text(data['name'], 150, True)
            or not text(data.get('description', ''), 4000) or not text(data.get('author', ''), 150)):
        raise ValueError('Invalid map metadata')
    if 'language' in data:
        fields(data['language'], ('code', 'name'))
        if not language_code(data['language']['code']) or not text(data['language']['name'], 100, True):
            raise ValueError('Invalid map language: use a language code (e.g. en, pl) and name')
    if 'icon' in data:
        fields(data['icon'], ('emoji', 'color'))
        validate_card_preferences(data['icon'])
    sources = data.get('sources', [])
    items(sources, 100)
    for index, source in enumerate(sources):
        fields(source, ('name',), ('url',))
        if not text(source['name'], 500, True):
            raise ValueError(f'Invalid source name at sources[{index}]')
        if 'url' in source:
            if not text(source['url'], 4000, True) or any(c.isspace() or ord(c) < 32 for c in source['url']):
                raise ValueError(f'Invalid source URL at sources[{index}]')
            try:
                address = urlsplit(source['url'])
                valid = (address.scheme in ('http', 'https') and address.hostname
                         and address.username is None and address.password is None)
                address.port
            except ValueError:
                valid = False
            if not valid:
                raise ValueError(f'Invalid source URL at sources[{index}]: use an http or https address')
    items(data['views'], 20, 1)
    items(data['markers'], 32, 1)
    items(data['pins'], 2000)
    view_ids, marker_ids, pin_ids = set(), set(), set()
    for view in data['views']:
        fields(view, ('id', 'name', 'area', 'details'))
        area = view['area']
        fields(area, ('type', 'name', 'bounds'))
        bounds = area['bounds']
        if (not identifier(view['id'], 256) or view['id'] in view_ids or not text(view['name'], 100, True)
                or type(view['details']) is not bool or not isinstance(area['type'], str) or area['type'] not in AREA_TYPES
                or not text(area['name'], 150, True) or not isinstance(bounds, list) or len(bounds) != 4
                or not all(number(bounds[i], -180 if i % 2 == 0 else -85, 180 if i % 2 == 0 else 85) for i in range(4))
                or bounds[0] >= bounds[2] or bounds[1] >= bounds[3]):
            raise ValueError('Invalid map view')
        view_ids.add(view['id'])
    for marker in data['markers']:
        fields(marker, ('id', 'name', 'color', 'symbol'))
        if (not identifier(marker['id'], 256) or marker['id'] in marker_ids or not text(marker['name'], 100, True)
                or not isinstance(marker['color'], str) or not re.fullmatch(r'#[0-9a-fA-F]{6}', marker['color'])
                or not isinstance(marker['symbol'], str) or marker['symbol'] not in SYMBOLS):
            raise ValueError('Invalid marker category')
        marker_ids.add(marker['id'])
    for pin in data['pins']:
        fields(pin, ('id', 'name', 'position', 'marker', 'views'), ('description', 'requirements', 'requiredChecks', 'photo'))
        if 'photo' in pin:
            fields(pin['photo'], ('url',), ('caption',))
            photo = pin['photo']
            try:
                address = urlsplit(photo['url'])
                valid = (text(photo['url'], 4000, True) and address.scheme == 'https' and address.hostname
                         and address.username is None and address.password is None
                         and not any(c.isspace() for c in photo['url'])
                         and text(photo.get('caption', ''), 500))
                address.port
            except (TypeError, ValueError):
                valid = False
            if not valid:
                raise ValueError('Invalid photo: use an HTTPS image URL and optional caption')
        position, views, requirements = pin['position'], pin['views'], pin.get('requirements', [])
        items(views, 20, 1)
        items(requirements, 100)
        required = pin.get('requiredChecks', 1 if requirements else 0)
        if not identifier(pin['id'], 256):
            raise ValueError(f"Pin {pin['name']!r}: ID must start with a lowercase letter and contain only lowercase letters, digits or hyphens (maximum 256 characters)")
        if pin['id'] in pin_ids:
            raise ValueError(f"Duplicate pin ID: {pin['id']}")
        if (not text(pin['name'], 150, True)
                or not text(pin.get('description', ''), 8000) or not isinstance(pin['marker'], str) or pin['marker'] not in marker_ids
                or not isinstance(position, list) or len(position) != 2 or not number(position[0], -180, 180)
                or not number(position[1], -85, 85) or not all(isinstance(v, str) and v in view_ids for v in views)
                or len(set(views)) != len(views) or type(required) is not int or not 0 <= required <= len(requirements)):
            raise ValueError(f"Pin {pin['name']!r} ({pin['id']}): check the name, description, coordinates, marker, views and requiredChecks")
        check_ids = set()
        for requirement in requirements:
            fields(requirement, ('id', 'label'))
            if (not identifier(requirement['id'], 256) or requirement['id'] in check_ids
                    or not text(requirement['label'], 500, True)):
                raise ValueError('Invalid requirement')
            check_ids.add(requirement['id'])
        pin_ids.add(pin['id'])
    return data


def map_folder(user_data, map_id):
    if not identifier(map_id):
        raise ValueError('Invalid map ID')
    user_data = Path(user_data).resolve()
    base = user_data / 'special-maps'
    folder = base / map_id
    if not base.resolve().is_relative_to(user_data) or not folder.resolve().is_relative_to(base.resolve()):
        raise ValueError('Invalid map folder')
    return folder


def atomic_write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode='wb', dir=path.parent, suffix='.tmp', delete=False) as file:
            temporary = Path(file.name)
            file.write(content)
        # Windows scanners and sync clients can briefly hold the destination.
        for attempt in range(5):
            try:
                os.replace(temporary, path)
                break
            except PermissionError:
                if attempt == 4:raise
                time.sleep(.025 * 2 ** attempt)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def load_map(user_data, map_id):
    folder = map_folder(user_data, map_id)
    path = folder / 'map.json'
    if not path.resolve().is_relative_to(folder.resolve()):
        raise ValueError('Invalid map file')
    data = validate_map(json.loads(path.read_text(encoding='utf-8-sig')))
    if data['id'] != map_id:
        raise ValueError('Mismatched map ID')
    return data


def load_progress(user_data, data):
    pins = {p['id']: p for p in data['pins']}
    result = {}
    folder = map_folder(user_data, data['id'])
    path = folder / 'progress.csv'
    if not path.exists():
        return result
    if not path.resolve().is_relative_to(folder.resolve()):
        raise ValueError('Invalid progress file')
    with path.open(encoding='utf-8-sig', newline='') as file:
        for row in csv.DictReader(file):
            pin = pins.get(row.get('pin'))
            if not pin:
                continue
            try:
                checks = json.loads(row.get('checks') or '[]')
                allowed = {r['id'] for r in pin.get('requirements', [])}
                if not isinstance(checks, list): continue
                checks = sorted({c for c in checks if isinstance(c, str) and c in allowed})
            except (ValueError, TypeError):
                continue
            required = pin.get('requiredChecks', 1 if allowed else 0)
            result[pin['id']] = {'completed': row.get('completed') == '1' and len(checks) >= required, 'checks': checks}
    return result


def save_progress(user_data, data, progress):
    output = io.StringIO(newline='')
    writer = csv.DictWriter(output, PROGRESS_FIELDS)
    writer.writeheader()
    for pin, state in sorted(progress.items()):
        writer.writerow({'pin': pin, 'completed': int(state['completed']), 'checks': json.dumps(state['checks'])})
    atomic_write(map_folder(user_data, data['id']) / 'progress.csv', output.getvalue().encode('utf-8-sig'))


def map_structure(data):
    # Translations may change text, never the locations or checklist rules.
    return {
        'views': {v['id']: (v['area']['type'], v['area']['bounds'], v['details']) for v in data['views']},
        'markers': {m['id']: (m['color'], m['symbol']) for m in data['markers']},
        'pins': {p['id']: (p['position'], p['marker'], sorted(p['views']),
                          sorted(r['id'] for r in p.get('requirements', [])),
                          p.get('requiredChecks', 1 if p.get('requirements') else 0)) for p in data['pins']},
    }


def language_variants(user_data, data):
    result = {data.get('language', {}).get('code', 'original'): data}
    folder = map_folder(user_data, data['id'])
    translations = folder / 'languages'
    if not translations.resolve().is_relative_to(folder.resolve()):
        return result
    structure = map_structure(data)
    for path in sorted(translations.glob('*.json')):
        if not language_code(path.stem) or not path.resolve().is_relative_to(translations.resolve()): continue
        try:
            value = validate_map(json.loads(path.read_text(encoding='utf-8-sig')))
            if (value['id'] == data['id'] and value.get('language', {}).get('code') == path.stem
                    and path.stem not in result and map_structure(value) == structure):
                result[path.stem] = value
        except (ValueError, OSError, TypeError, RecursionError):
            continue
    return result


def map_payload(user_data, data, preferred=None):
    variants = language_variants(user_data, data)
    if preferred is None:
        path = map_folder(user_data, data['id']) / 'language.json'
        try:
            if not path.resolve().is_relative_to(path.parent.resolve()): raise ValueError()
            preferred = json.loads(path.read_text(encoding='utf-8')).get('code')
        except (OSError, ValueError, AttributeError):
            preferred = None
    code = preferred if isinstance(preferred, str) and preferred in variants else next(iter(variants))
    return {'map': variants[code], 'progress': load_progress(user_data, data), 'selectedLanguage': code,
            'languages': [{'code': key, 'name': value.get('language', {}).get('name', 'Original')}
                          for key, value in variants.items()]}


def select_language(user_data, change):
    fields(change, ('map', 'language'))
    data = load_map(user_data, change['map'])
    if not isinstance(change['language'], str) or change['language'] not in language_variants(user_data, data):
        raise ValueError('Map language is not installed')
    atomic_write(map_folder(user_data, data['id']) / 'language.json', json.dumps({'code': change['language']}).encode())
    return map_payload(user_data, data, change['language'])


def import_map(user_data, data):
    data = validate_map(data)
    folder = map_folder(user_data, data['id'])
    if (folder / 'map.json').exists():
        original = load_map(user_data, data['id'])
        code = data.get('language', {}).get('code', 'original')
        if code != original.get('language', {}).get('code', 'original'):
            if not language_code(code) or map_structure(data) != map_structure(original):
                raise ValueError('Map translation must keep the same view, marker, pin and requirement IDs, coordinates and rules')
            directory = folder / 'languages'
            path = directory / (code + '.json')
            if not path.resolve().is_relative_to(folder.resolve()): raise ValueError('Invalid language folder')
            atomic_write(path, json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode())
            return map_payload(user_data, original)
    # Existing pin IDs preserve progress; removed checks are discarded on read.
    progress = load_progress(user_data, data)
    atomic_write(folder / 'map.json', json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode())
    save_progress(user_data, data, progress)
    return map_payload(user_data, data)


def export_progress(user_data, map_id):
    data = load_map(user_data, map_id)
    return {'format': 'ike-special-map-progress', 'version': 1, 'map': map_id,
            'progress': load_progress(user_data, data)}


def import_progress(user_data, change):
    fields(change, ('format', 'version', 'map', 'progress'))
    if change['format'] != 'ike-special-map-progress' or type(change['version']) is not int or change['version'] != 1:
        raise ValueError('Invalid special-map progress format')
    data = load_map(user_data, change['map'])
    if not isinstance(change['progress'], dict): raise ValueError('Invalid progress')
    pins = {pin['id']: pin for pin in data['pins']}
    result = {}
    for pin_id, state in change['progress'].items():
        if pin_id not in pins: raise ValueError('Progress contains a pin from another map')
        fields(state, ('completed', 'checks'))
        items(state['checks'], 100)
        allowed = {r['id'] for r in pins[pin_id].get('requirements', [])}
        if (type(state['completed']) is not bool
                or not all(isinstance(c, str) and c in allowed for c in state['checks'])
                or len(set(state['checks'])) != len(state['checks'])
                or state['completed'] and len(state['checks']) < pins[pin_id].get('requiredChecks', 1 if allowed else 0)):
            raise ValueError('Invalid checklist progress')
        result[pin_id] = {'completed': state['completed'], 'checks': sorted(state['checks'])}
    save_progress(user_data, data, result)
    return result


def update_progress(user_data, change):
    fields(change, ('map', 'pin', 'checks', 'completed'))
    data = load_map(user_data, change['map'])
    pin = next((p for p in data['pins'] if p['id'] == change['pin']), None)
    checks = change['checks']
    if not pin or type(change['completed']) is not bool:
        raise ValueError('Invalid progress')
    items(checks, 100)
    allowed = {r['id'] for r in pin.get('requirements', [])}
    if (not all(isinstance(c, str) and c in allowed for c in checks) or len(set(checks)) != len(checks)
            or change['completed'] and len(checks) < pin.get('requiredChecks', 1 if allowed else 0)):
        raise ValueError('Requirements not met')
    progress = load_progress(user_data, data)
    progress[pin['id']] = {'completed': change['completed'], 'checks': sorted(checks)}
    save_progress(user_data, data, progress)
    return progress


def map_list(user_data):
    result = []
    for folder in (Path(user_data) / 'special-maps').glob('*'):
        if not identifier(folder.name): continue
        try:
            data = load_map(user_data, folder.name)
            preferences = card_preferences(user_data, data)
            result.append({'id': data['id'], 'name': data['name'], 'description': data.get('description', ''),
                           'author':data.get('author',''),'sources':data.get('sources',[]),'favorite': preferences['favorite'], 'icon': {key: preferences[key] for key in ('emoji', 'color')}})
        except (OSError, ValueError, TypeError, RecursionError):
            continue
    return sorted(result, key=lambda item: (not item['favorite'], item['name'].casefold()))


def validate_card_preferences(value):
    fields(value, (), ('favorite', 'emoji', 'color'))
    if ('favorite' in value and type(value['favorite']) is not bool
            or 'emoji' in value and (not text(value['emoji'], 32, True) or any(c.isspace() for c in value['emoji']))
            or 'color' in value and (not isinstance(value['color'], str) or not re.fullmatch(r'#[0-9a-fA-F]{6}', value['color']))):
        raise ValueError('Invalid card preferences')


def card_preferences(user_data, data):
    defaults = {'favorite': False, 'emoji': '🗺️', 'color': '#643cb5', **data.get('icon', {})}
    folder = map_folder(user_data, data['id'])
    path = folder / 'card.json'
    if not path.exists():
        return defaults
    try:
        if not path.resolve().is_relative_to(folder.resolve()):
            raise ValueError('Invalid card file')
        value = json.loads(path.read_text(encoding='utf-8'))
        validate_card_preferences(value)
        return {**defaults, 'favorite': value.get('favorite', False)}
    except (ValueError, OSError, TypeError):
        return defaults


def update_card(user_data, change):
    fields(change, ('id', 'preferences'))
    fields(change['preferences'], ('favorite',))
    validate_card_preferences(change['preferences'])
    data = load_map(user_data, change['id'])
    preferences = {'favorite': change['preferences']['favorite']}
    atomic_write(map_folder(user_data, data['id']) / 'card.json', json.dumps(preferences, ensure_ascii=False).encode())
    return map_list(user_data)


def clear_map_data(user_data, change):
    fields(change, ('map',))
    data = load_map(user_data, change['map'])
    save_progress(user_data, data, {})
    return map_payload(user_data, data)


def remove_map(user_data, map_id):
    load_map(user_data, map_id)
    folder = map_folder(user_data, map_id)
    (folder / 'map.json').unlink()
    (folder / 'progress.csv').unlink(missing_ok=True)
    (folder / 'card.json').unlink(missing_ok=True)
    (folder / 'language.json').unlink(missing_ok=True)
    directory = folder / 'languages'
    if directory.resolve().is_relative_to(folder.resolve()):
        for path in directory.glob('*.json'):
            if language_code(path.stem) and path.resolve().is_relative_to(directory.resolve()): path.unlink()
        try: directory.rmdir()
        except OSError: pass
    # Never recursively remove unexpected user files in the map's folder.
    try:
        folder.rmdir()
    except OSError:
        pass


def remove_all_maps(user_data):
    maps = map_list(user_data)
    for item in maps:
        remove_map(user_data, item['id'])
    return len(maps)
