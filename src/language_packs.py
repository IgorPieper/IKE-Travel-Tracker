"""Validated, device-local JSON interface translations."""
import json
import os
import re
import tempfile
from pathlib import Path

MAX_BYTES = 2 * 1024 * 1024


def valid_text(value, maximum):
    return (isinstance(value, str) and len(value) <= maximum
            and not any((ord(c) < 32 and c not in '\n\t') or ord(c) == 127
                        or 0xD800 <= ord(c) <= 0xDFFF for c in value))


def validate_pack(pack):
    if not isinstance(pack, dict) or set(pack) != {'format', 'version', 'code', 'name', 'translations'}:
        raise ValueError('Invalid language pack fields')
    code, name, translations = pack['code'], pack['name'], pack['translations']
    if (pack['format'] != 'ike-travel-tracker-language' or type(pack['version']) is not int or pack['version'] != 1
            or not isinstance(code, str) or not re.fullmatch(r'[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}', code)
            or code in ('pl', 'en') or not valid_text(name, 80) or not name.strip() or '\n' in name or '\t' in name
            or not isinstance(translations, dict) or not 1 <= len(translations) <= 10000
            or any(not valid_text(key, 8000) or not key or not valid_text(value, 8000)
                   for key, value in translations.items())):
        raise ValueError('Invalid language pack')
    if len(json.dumps(pack, ensure_ascii=False).encode('utf-8')) > MAX_BYTES:
        raise ValueError('Language pack too large')
    return {**pack, 'name': name.strip()}


def read_packs(user_data):
    packs = []
    for path in sorted((Path(user_data) / 'languages').glob('*.json')):
        try:
            if path.stat().st_size > MAX_BYTES:
                continue
            pack = validate_pack(json.loads(path.read_text(encoding='utf-8-sig')))
            if path.stem == pack['code']:
                packs.append(pack)
        except (OSError, ValueError, TypeError, RecursionError):
            continue
    return packs


def store_pack(user_data, pack):
    pack = validate_pack(pack)
    folder = Path(user_data) / 'languages'
    folder.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=folder, suffix='.tmp', delete=False) as file:
            temporary = Path(file.name)
            json.dump(pack, file, ensure_ascii=False, indent=2)
        os.replace(temporary, folder / (pack['code'] + '.json'))
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return pack


def remove_pack(user_data, code):
    if not isinstance(code, str) or code in ('pl', 'en') or not any(pack['code'] == code for pack in read_packs(user_data)):
        raise ValueError('Only imported languages can be removed')
    (Path(user_data) / 'languages' / (code + '.json')).unlink()


def remove_all_packs(user_data):
    user_data = Path(user_data).resolve()
    if not (user_data / 'languages').resolve().is_relative_to(user_data):
        raise ValueError('Invalid language folder')
    packs = read_packs(user_data)
    for pack in packs:
        remove_pack(user_data, pack['code'])
    return len(packs)
