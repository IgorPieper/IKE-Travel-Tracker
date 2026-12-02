"""Ordered, coloured journal tags, kept separate from map and photo metadata."""
import csv
import io
import re
from pathlib import Path
from .custom_maps import atomic_write

FIELDS = ('visit', 'tag', 'name', 'color', 'position')
UUID = r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'


def valid_tag(tag):
    return (isinstance(tag, dict) and set(tag) == {'id', 'name', 'color'}
            and isinstance(tag['id'], str) and re.fullmatch(UUID, tag['id'])
            and isinstance(tag['name'], str) and 0 < len(tag['name'].strip()) <= 60
            and not any(ord(c) < 32 or ord(c) == 127 or 0xD800 <= ord(c) <= 0xDFFF for c in tag['name'])
            and isinstance(tag['color'], str) and (tag['color'] == '' or re.fullmatch(r'#[0-9a-fA-F]{6}', tag['color'])))


def read_tags(user_data, allowed=None):
    path = Path(user_data) / 'journal-tags.csv'
    result = {}
    if not path.exists(): return result
    with path.open(encoding='utf-8-sig', newline='') as file:
        for row in csv.DictReader(file):
            key = row.get('visit', '')
            tag = {'id':row.get('tag'), 'name':row.get('name'), 'color':row.get('color')}
            if not key or allowed is not None and key not in allowed or not valid_tag(tag): continue
            try: position = int(row['position'])
            except (ValueError, KeyError): continue
            result.setdefault(key, []).append((position, tag))
    return {key:[tag for _,tag in sorted(values,key=lambda pair:pair[0])] for key,values in result.items()}


def write_tags(user_data, values):
    output = io.StringIO(newline='')
    writer = csv.DictWriter(output, FIELDS);writer.writeheader()
    for key, tags in values.items():
        for position, tag in enumerate(tags):
            writer.writerow({'visit':key, 'tag':tag['id'], 'name':tag['name'], 'color':tag['color'], 'position':position})
    atomic_write(Path(user_data)/'journal-tags.csv', output.getvalue().encode('utf-8-sig'))


def prepare_update(user_data, change, allowed):
    if (not isinstance(change, dict) or set(change) != {'visit', 'tags'}
            or not isinstance(change['visit'], str) or change['visit'] not in allowed
            or not isinstance(change['tags'], list) or len(change['tags']) > 50
            or not all(valid_tag(tag) for tag in change['tags'])):
        raise ValueError('Invalid journal tags')
    tags = [{**tag,'name':tag['name'].strip()} for tag in change['tags']]
    if len({tag['id'] for tag in tags}) != len(tags) or len({tag['name'].casefold() for tag in tags}) != len(tags):
        raise ValueError('Duplicate journal tag')
    values = read_tags(user_data, allowed)
    replacements = {tag['id']:tag for tag in tags}
    catalog = {tag['id']:tag for existing in values.values() for tag in existing}
    catalog.update(replacements)
    if len({tag['name'].casefold() for tag in catalog.values()}) != len(catalog):
        raise ValueError('A tag with this name already exists')
    values = {key:[replacements.get(tag['id'],tag) for tag in existing] for key,existing in values.items()}
    values[change['visit']] = tags
    return values


def update_tags(user_data, change, allowed):
    write_tags(user_data, prepare_update(user_data, change, allowed))


def tag_catalog(user_data, allowed):
    catalog = {}
    for tags in read_tags(user_data, allowed).values():
        for tag in tags:
            record = catalog.setdefault(tag['id'], {**tag, 'count': 0})
            record['count'] += 1
    return sorted(catalog.values(), key=lambda tag: tag['name'].casefold())


def remove_tag(user_data, tag_id, allowed):
    if not isinstance(tag_id, str) or not re.fullmatch(UUID, tag_id):
        raise ValueError('Invalid journal tag')
    values = read_tags(user_data, allowed)
    if not any(tag['id'] == tag_id for tags in values.values() for tag in tags):
        raise ValueError('Unknown journal tag')
    write_tags(user_data, {key: [tag for tag in tags if tag['id'] != tag_id] for key, tags in values.items()})
