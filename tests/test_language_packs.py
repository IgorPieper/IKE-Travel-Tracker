import json
import tempfile
import unittest
import threading
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from pathlib import Path
from unittest.mock import patch
from src import atlas
from src.language_packs import read_packs, store_pack, validate_pack, remove_pack


class LanguagePackTests(unittest.TestCase):
    def pack(self, **changes):
        return {'format': 'ike-travel-tracker-language', 'version': 1, 'code': 'de',
                'name': 'Deutsch', 'translations': {'Map': 'Karte'}, **changes}

    def test_import_survives_restart_and_updates_without_changing_other_languages(self):
        with tempfile.TemporaryDirectory() as folder:
            store_pack(folder, self.pack())
            store_pack(folder, self.pack(code='fr', name='Français'))
            store_pack(folder, self.pack(translations={'Map': 'Neue Karte'}))
            self.assertEqual([p['code'] for p in read_packs(folder)], ['de', 'fr'])
            self.assertEqual(read_packs(folder)[0]['translations']['Map'], 'Neue Karte')
            with self.assertRaises(ValueError):
                store_pack(folder, self.pack(translations={'Map': 42}))
            self.assertEqual(read_packs(folder)[0]['translations']['Map'], 'Neue Karte')
            self.assertEqual(len(list((Path(folder)/'languages').glob('*'))), 2)

    def test_malformed_files_and_unsafe_names_are_rejected(self):
        for changes in ({'code':'../de'}, {'code':'en'}, {'code':'pl'}, {'code':123}, {'code':'de/evil'},
                        {'translations':[]}, {'translations':{}}, {'translations':{'Map':'x'*8001}},
                        {'translations':{'Map':'\ud800'}}, {'name':''}, {'version':True}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                validate_pack(self.pack(**changes))
        with tempfile.TemporaryDirectory() as folder:
            store_pack(folder, self.pack())
            (Path(folder)/'languages'/'broken.json').write_text('{')
            self.assertEqual(len(read_packs(folder)), 1)

    def test_selected_imported_language_persists_and_missing_pack_falls_back(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(atlas, 'USER_DATA', Path(folder)), \
                patch.object(atlas, 'SETTINGS', Path(folder)/'settings.csv'):
            self.assertFalse(atlas.valid_layout_value('language', 'de'))
            store_pack(folder, self.pack())
            self.assertTrue(atlas.valid_layout_value('language', 'de'))
            ranges, visibility, layout = atlas.read_settings()
            atlas.write_settings(ranges, visibility, {**layout, 'language':'de'})
            self.assertEqual(atlas.read_settings()[2]['language'], 'de')
            (Path(folder)/'languages'/'de.json').unlink()
            self.assertEqual(atlas.read_settings()[2]['language'], 'en')

    def test_template_is_valid_and_contains_core_navigation(self):
        pack = validate_pack(json.loads((atlas.ROOT/'data/locales/language-template.json').read_text(encoding='utf-8')))
        for key in ('Map', 'Settings', 'Language', 'Save', 'Import language', 'Map outlines', 'Layout',
                    'Progress backup', 'Trips and pins', 'Brown bear', 'Deprecated',
                    '{visiblePhotos_length} of {data_photos_length}',
                    'Check row {config_value_line} in osiagniecia.csv.'):
            self.assertIn(key, pack['translations'])

    def test_deletion_only_accepts_imported_languages(self):
        with tempfile.TemporaryDirectory() as folder:
            store_pack(folder, self.pack())
            store_pack(folder, self.pack(code='fr', name='Français'))
            for code in ('pl', 'en', '../de', 'missing', None):
                with self.subTest(code=code), self.assertRaises(ValueError):
                    remove_pack(folder, code)
            remove_pack(folder, 'de')
            self.assertEqual([p['code'] for p in read_packs(folder)], ['fr'])

    def test_http_import_requires_local_origin_and_accepts_full_templates(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(atlas, 'USER_DATA', Path(folder)), \
                patch.object(atlas, 'SETTINGS', Path(folder)/'settings.csv'):
            with atlas.AtlasServer(('127.0.0.1', 0), atlas.App) as server:
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    origin = f'http://127.0.0.1:{server.server_port}'
                    pack = self.pack(translations={f'Phrase {i}':f'Text {i}' for i in range(200)})
                    body = json.dumps(pack).encode()
                    with self.assertRaises(HTTPError) as error:
                        urlopen(Request(origin+'/api/jezyki', body))
                    self.assertEqual(error.exception.code, 403)
                    with urlopen(Request(origin+'/api/jezyki', body,
                                         {'Origin': origin, 'Content-Type':'application/json'})) as response:
                        self.assertEqual(json.load(response), pack)
                    with urlopen(origin+'/api/jezyki') as response:
                        self.assertEqual(json.load(response), [pack])
                    update = json.dumps({'layout':{'language':'de'}}).encode()
                    with urlopen(Request(origin+'/api/ustawienia', update,
                                         {'Origin':origin,'Content-Type':'application/json'})) as response:
                        self.assertEqual(json.load(response)['layout']['language'], 'de')
                    for code in ('pl', 'en'):
                        with self.assertRaises(HTTPError) as error:
                            urlopen(Request(origin+'/api/usun-jezyk', json.dumps({'code':code}).encode(),
                                            {'Origin':origin,'Content-Type':'application/json'}))
                        self.assertEqual(error.exception.code, 400)
                    with urlopen(Request(origin+'/api/usun-jezyk', json.dumps({'code':'de'}).encode(),
                                         {'Origin':origin,'Content-Type':'application/json'})) as response:
                        self.assertEqual(json.load(response), {'language':'en', 'languages':[]})
                    self.assertEqual(atlas.read_settings()[2]['language'], 'en')
                    store_pack(folder,self.pack());store_pack(folder,self.pack(code='fr',name='Français'))
                    atlas.write_settings(atlas.DEFAULT_ZOOMS,atlas.DEFAULT_VISIBILITY,{**atlas.DEFAULT_LAYOUT,'language':'fr'})
                    for bad in ({},{'confirm':False},{'confirm':1}):
                        with self.assertRaises(HTTPError):
                            urlopen(Request(origin+'/api/usun-wszystkie-jezyki',json.dumps(bad).encode(),{'Origin':origin,'Content-Type':'application/json'}))
                        self.assertEqual(len(read_packs(folder)),2)
                    with urlopen(Request(origin+'/api/usun-wszystkie-jezyki',json.dumps({'confirm':True}).encode(),{'Origin':origin,'Content-Type':'application/json'})) as response:
                        self.assertEqual(json.load(response),{'removed':2,'language':'en','languages':[]})
                    self.assertEqual(atlas.read_settings()[2]['language'],'en')
                    self.assertEqual(read_packs(folder),[])
                finally:
                    server.shutdown()
                    thread.join()
