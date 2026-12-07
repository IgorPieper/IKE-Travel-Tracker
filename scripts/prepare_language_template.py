"""Collect English interface phrases into an editable language-pack template."""
import ast
import csv
import gzip
import json
import re
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LITERAL = r'''(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)'''


def english_literal(value):
    if value.startswith('`'):
        text = value[1:-1]
        # Preserve every interpolated value without evaluating JavaScript.
        def placeholder(match):
            expression = match[1].strip()
            name = expression.replace('.', '_') if re.fullmatch(r'\w+(?:\.\w+)*', expression) else f'value{match.start()}'
            return '{' + name + '}'
        text = re.sub(r'\$\{([^{}]*)\}', placeholder, text)
        return None if '${' in text else text
    try:
        return ast.literal_eval(value)
    except (ValueError, SyntaxError):
        return None


def collect_phrases():
    phrases = set()

    def add(text):
        if isinstance(text, str) and text.strip():
            phrases.add(text)

    class Markup(HTMLParser):
        def handle_starttag(self, tag, attributes):
            for key, value in attributes:
                if key in ('data-en', 'data-en-title', 'data-en-label'):
                    add(value)

    for path in (ROOT / 'web').glob('*.html'):
        Markup().feed(path.read_text(encoding='utf-8-sig'))
    for path in (ROOT / 'web/js').glob('*.js'):
        source = path.read_text(encoding='utf-8-sig')
        for match in re.finditer(r'tr\(\s*' + LITERAL + r'\s*,\s*(' + LITERAL + ')', source):
            add(english_literal(match[1]))
        for match in re.finditer(r'\bsettingsToggle\(\s*[^,]+,\s*' + LITERAL + r'\s*,\s*' + LITERAL + r'\s*,\s*(' + LITERAL + ')',source):
            add(english_literal(match[1]))
        # Include tuples such as [id, Polish, English], not just pairs.
        for match in re.finditer(r'\[\s*(' + LITERAL + r'(?:\s*,\s*' + LITERAL + r')+)\s*\]', source):
            values = [english_literal(token[0]) for token in re.finditer('(' + LITERAL + ')', match[1])]
            if len(values) == 2:
                add(values[1])
            elif len(values) >= 3:
                add(values[2])
                if len(values) == 4:
                    add(values[3])
        for match in re.finditer(r'\b(?:card|category|achievementGroup)\(\s*(' + LITERAL + r'(?:\s*,\s*' + LITERAL + r')+)', source):
            values = [english_literal(token[0]) for token in re.finditer('(' + LITERAL + ')', match[1])]
            if not source[match.start():].startswith('card('):
                for index in (2, 4):
                    if index < len(values): add(values[index])
            elif len(values) >= 2:
                add(values[1])
        for match in re.finditer(r'\benglish\s*:\s*(' + LITERAL + ')', source):
            add(english_literal(match[1]))
    with (ROOT / 'config/osiagniecia.csv').open(encoding='utf-8-sig', newline='') as file:
        for row in csv.DictReader(file, delimiter=';'):
            for key in ('nazwa_en', 'wymog_en', 'opis_en', 'poziom_en'):
                add(row.get(key))
    # Challenge descriptions and park checklists also reach tr() at runtime.
    def catalogue_phrases(value):
        if isinstance(value, dict):
            for key, item in value.items():
                if (key == 'english' or key.endswith('_en')) and isinstance(item, str):
                    add(item)
                elif key not in ('geometry', 'coordinates', 'offline_map', 'offline_map_source'):
                    catalogue_phrases(item)
        elif isinstance(value, list):
            if len(value) == 4 and all(isinstance(v, str) for v in value) and value[3] in ('place', 'animal', 'plant'):
                add(value[2])
            else:
                for item in value: catalogue_phrases(item)
    for path in (ROOT / 'data/challenges').iterdir():
        # Lighthouse names are proper names, not interface phrases.
        if path.name == 'latarnie-wyzwanie.json.gz': continue
        if path.suffix not in ('.json', '.gz'): continue
        data = gzip.decompress(path.read_bytes()) if path.suffix == '.gz' else path.read_bytes()
        catalogue_phrases(json.loads(data))
    return phrases


def main():
    phrases = collect_phrases()
    pack = {'format': 'ike-travel-tracker-language', 'version': 1, 'code': 'xx',
            'name': 'Your language', 'translations': {key: key for key in sorted(phrases)}}
    path = ROOT / 'data/locales/language-template.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Language template: {len(phrases)} phrases')


if __name__ == '__main__':
    main()
