import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.request import Request, urlopen
from src import atlas, journal_tags, smart_features


TAG = {'id': '12345678-1234-4234-8234-123456789012', 'name': 'Family', 'color': '#aabbcc'}
RULES = json.dumps([{'when': 'before', 'date': '2020-01-01', 'tag': TAG}])


class SmartFeatureTests(unittest.TestCase):
    def test_rules_validate_and_matching_is_strict_and_deduplicated(self):
        self.assertTrue(smart_features.valid_rules(RULES))
        for value in ('{}', '[null]', RULES.replace('before', 'invalid'), RULES.replace('2020-01-01', '2020-02-31')):
            self.assertFalse(smart_features.valid_rules(value))
        with tempfile.TemporaryDirectory() as folder:
            smart_features.apply_tags(folder, RULES, 'panstwo:a', '2020-01-01')
            self.assertEqual(journal_tags.read_tags(folder), {})
            smart_features.apply_tags(folder, RULES, 'panstwo:a', '2019-12-31')
            smart_features.apply_tags(folder, RULES, 'panstwo:a', '2019-12-31')
            self.assertEqual(journal_tags.read_tags(folder)['panstwo:a'], [TAG])
            after = RULES.replace('before', 'after')
            smart_features.apply_tags(folder, after, 'panstwo:b', '2020-01-02')
            self.assertEqual(journal_tags.read_tags(folder)['panstwo:b'], [TAG])

    def test_new_editor_date_applies_tags_but_existing_edits_do_not_restore_removed_tags(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(atlas, 'USER_DATA', Path(folder)), patch.object(atlas, 'CSV', Path(folder)/'visits.csv'), patch.object(atlas, 'SETTINGS', Path(folder)/'settings.csv'):
            atlas.write_settings(atlas.DEFAULT_ZOOMS, atlas.DEFAULT_VISIBILITY, {**atlas.DEFAULT_LAYOUT, 'smart_tag_rules': RULES})
            with atlas.AtlasServer(('127.0.0.1', 0), atlas.App) as server:
                server.places = {('panstwo', 'a'): {'kategoria': 'panstwo', 'id': 'a', 'nazwa': 'A'}}
                server.country_codes = {}
                server.continents_by_country = {}
                server.continent_territories = {}
                server.countries = {}
                thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
                origin = f'http://127.0.0.1:{server.server_port}'
                def post(path, body):
                    with urlopen(Request(origin+path, json.dumps(body).encode(), {'Origin': origin, 'Content-Type': 'application/json'})) as response:
                        return json.load(response)
                try:
                    change = {'kategoria': 'panstwo', 'id': 'a', 'odwiedzone': True}
                    post('/api/odwiedzone', {**change, 'tylko_nowe': True})
                    self.assertEqual(journal_tags.read_tags(folder), {})
                    post('/api/odwiedzone', {**change, 'data': '2010-01-01', 'smart_new': True})
                    self.assertEqual(journal_tags.read_tags(folder)['panstwo:a'], [TAG])
                    post('/api/dziennik-tagi', {'visit': 'panstwo:a', 'tags': []})
                    post('/api/odwiedzone', {**change, 'data': '2011-01-01'})
                    self.assertEqual(journal_tags.read_tags(folder).get('panstwo:a', []), [])
                finally:
                    server.shutdown(); thread.join()
