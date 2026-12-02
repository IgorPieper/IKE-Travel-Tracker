"""Opt-in date rules, applied once while creating a place, never retroactively."""
import json
from . import journal_tags


def valid_rules(value):
    from .atlas import validate_date
    try:
        rules = json.loads(value)
        return isinstance(rules, list) and all(
            isinstance(rule, dict) and set(rule) == {'when', 'date', 'tag'}
            and rule['when'] in ('before', 'after')
            and bool(validate_date(rule['date'])) and journal_tags.valid_tag(rule['tag'])
            for rule in rules)
    except (ValueError, TypeError, KeyError):
        return False


def apply_tags(user_data, rules_json, entry_key, arrival):
    if not arrival:
        return
    rules = json.loads(rules_json)
    values = journal_tags.read_tags(user_data)
    catalog = {tag['name'].casefold(): tag for tags in values.values() for tag in tags}
    tags = list(values.get(entry_key, []))
    for rule in rules:
        if not (arrival < rule['date'] if rule['when'] == 'before' else arrival > rule['date']):
            continue
        tag = catalog.setdefault(rule['tag']['name'].casefold(), rule['tag'])
        if not any(item['id'] == tag['id'] for item in tags):
            tags.append(tag)
    if tags != values.get(entry_key, []):
        values[entry_key] = tags
        journal_tags.write_tags(user_data, values)
