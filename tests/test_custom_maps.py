import copy
import csv
import hashlib
import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from unittest.mock import patch
from src import atlas, custom_maps


class CustomMapTests(unittest.TestCase):
    def test_optional_photos_accept_https_images_and_reject_executable_or_local_urls(self):
        for address in ('https://example.org/photo.webp', 'https://example.org/a.jpg?size=640'):
            data=self.sample();data['pins'][0]['photo']={'url':address,'caption':'Example'}
            self.assertEqual(custom_maps.validate_map(data)['pins'][0]['photo']['url'],address)
        for address in ('javascript:alert(1)', 'file:///C:/private.jpg', '/photos/private.jpg',
                        'https://name:password@example.org/a.jpg', 'data:image/svg+xml,<svg/>'):
            data=self.sample();data['pins'][0]['photo']={'url':address}
            with self.assertRaises(ValueError):custom_maps.validate_map(data)

    def sample(self):
        return json.loads((atlas.ROOT / 'data/templates/custom-map-template.json').read_text(encoding='utf-8'))

    def large_sample(self):
        data = self.sample()
        data['pins'].extend({**data['pins'][1], 'id': f'large-{i}', 'description': 'x'*7000} for i in range(650))
        self.assertGreater(len(json.dumps(data).encode()), 4*1024*1024)
        return data

    def test_template_supports_all_area_levels_and_colored_categories(self):
        data = self.sample()
        for area_type in custom_maps.AREA_TYPES:
            candidate = copy.deepcopy(data)
            candidate['views'][0]['area']['type'] = area_type
            self.assertEqual(custom_maps.validate_map(candidate), candidate)
        for symbol in custom_maps.SYMBOLS:
            candidate = copy.deepcopy(data)
            candidate['markers'][0]['symbol'] = symbol
            custom_maps.validate_map(candidate)

    def test_rejects_commands_external_resources_paths_and_invalid_geometry(self):
        mutations = [
            lambda d: d.update(id='../odwiedzone'),
            lambda d: d.update(achievements={'unlock':'all'}),
            lambda d: d.update(script='alert(1)'),
            lambda d: d.update(journal=[]),
            lambda d: d['views'][0].update(tiles=['https://example.com/{z}/{x}/{y}']),
            lambda d: d['pins'][0].update(photo='/photos/private.jpg'),
            lambda d: d['pins'][0].update(position=[18, float('nan')]),
            lambda d: d['pins'][0].update(position=[18, 91]),
            lambda d: d['pins'][0].update(geometry={'type':'Polygon'}),
            lambda d: d['pins'][0].update(marker='missing'),
            lambda d: d['pins'][0].update(views=['missing']),
            lambda d: d['pins'][0].update(requiredChecks=3),
            lambda d: d['pins'][0].update(requiredChecks=True),
            lambda d: d['markers'][0].update(color='url(https://example.com/image)'),
            lambda d: d['markers'][0].update(symbol='<img onerror=alert(1)>'),
            lambda d: d['views'][0]['area'].update(bounds=[20,54,19,55]),
            lambda d: d['pins'].append(copy.deepcopy(d['pins'][0])),
        ]
        for mutate in mutations:
            data = self.sample();mutate(data)
            with self.subTest(data=data.get('id')), self.assertRaises(ValueError):
                custom_maps.validate_map(data)

    def test_optional_sources_are_data_only_and_survive_import(self):
        data = self.sample()
        data['sources'] = [{'name':'Local archive, volume 2'}, {'name':'City register', 'url':'https://example.org/register?q=city'}]
        with tempfile.TemporaryDirectory() as folder:
            custom_maps.import_map(folder,data)
            self.assertEqual(custom_maps.load_map(folder,data['id'])['sources'],data['sources'])
        for address in ['javascript:alert(1)', 'file:///private', 'data:text/html,hello',
                        'https://user:password@example.org/', 'https://', 'https://example.org/\n',
                        'https://example.org:bad/']:
            with self.subTest(address=address), self.assertRaises(ValueError):
                custom_maps.validate_map({**data,'sources':[{'name':'Bad link','url':address}]})
        for source in [{}, {'name':''}, {'name':'Source','script':'alert(1)'}, {'name':'Source','url':123}]:
            with self.subTest(source=source), self.assertRaises(ValueError):
                custom_maps.validate_map({**data,'sources':[source]})
        custom_maps.validate_map({**data,'sources':[]})

    def test_map_languages_share_progress_remember_choice_and_reject_changed_rules(self):
        data = self.sample()
        translated = copy.deepcopy(data)
        translated['language'] = {'code':'pl','name':'Polski'}
        translated['name'] = 'Moja mapa Gdańska'
        translated['pins'][0]['name'] = 'Fontanna Neptuna'
        translated['pins'][0]['requirements'][0]['label'] = 'Znajdź fontannę'
        with tempfile.TemporaryDirectory() as folder:
            custom_maps.import_map(folder,data)
            custom_maps.update_progress(folder,{'map':data['id'],'pin':'neptune','checks':['fountain'],'completed':True})
            result = custom_maps.import_map(folder,translated)
            self.assertEqual(len(result['languages']),2)
            self.assertEqual(len(custom_maps.map_list(folder)),1)
            self.assertEqual(custom_maps.load_map(folder,data['id']),data)
            result = custom_maps.select_language(folder,{'map':data['id'],'language':'pl'})
            self.assertEqual(result['map']['pins'][0]['name'],'Fontanna Neptuna')
            self.assertTrue(result['progress']['neptune']['completed'])
            self.assertEqual(custom_maps.map_payload(folder,data)['selectedLanguage'],'pl')
            translated['name'] = 'Zaktualizowana mapa'
            self.assertEqual(custom_maps.import_map(folder,translated)['map']['name'],'Zaktualizowana mapa')
            invalid = copy.deepcopy(translated);invalid['pins'][0]['position'][0] += .1
            with self.assertRaises(ValueError): custom_maps.import_map(folder,invalid)
            self.assertEqual(custom_maps.map_payload(folder,data)['map']['name'],'Zaktualizowana mapa')
            for code in ['../outside','en/../../atlas','original']:
                with self.assertRaises(ValueError): custom_maps.select_language(folder,{'map':data['id'],'language':code})
            custom_maps.remove_map(folder,data['id'])
            self.assertFalse((Path(folder)/'special-maps'/data['id']).exists())
        legacy = copy.deepcopy(data);legacy.pop('language')
        with tempfile.TemporaryDirectory() as folder:
            custom_maps.import_map(folder,legacy)
            self.assertEqual(len(custom_maps.import_map(folder,translated)['languages']),2)

    def test_progress_backup_restores_checks_and_is_atomic_and_isolated(self):
        data = self.sample()
        with tempfile.TemporaryDirectory() as folder:
            custom_maps.import_map(folder,data)
            other = {**data,'id':'other-map'};custom_maps.import_map(folder,other)
            custom_maps.update_progress(folder,{'map':data['id'],'pin':'neptune','checks':['fountain'],'completed':True})
            backup = custom_maps.export_progress(folder,data['id'])
            custom_maps.update_progress(folder,{'map':data['id'],'pin':'neptune','checks':[],'completed':False})
            self.assertEqual(custom_maps.import_progress(folder,backup),backup['progress'])
            self.assertEqual(custom_maps.load_progress(folder,other),{})
            for state in [{'unknown':{'checks':[],'completed':True}},
                          {'neptune':{'checks':['not-real'],'completed':True}},
                          {'neptune':{'checks':[],'completed':True}},
                          {'neptune':{'checks':[],'completed':'true'}}]:
                with self.assertRaises(ValueError): custom_maps.import_progress(folder,{**backup,'progress':state})
                self.assertEqual(custom_maps.export_progress(folder,data['id']),backup)
            self.assertEqual(custom_maps.import_progress(folder,{**backup,'progress':{}}),{})

    def test_long_pin_ids_import_and_preserve_progress(self):
        data = self.sample()
        pin_id = 'cmentarz-zolnierzy-radzieckich-na-skowroniej-gorze-wroclaw-a8a5792'
        data['pins'][1]['id'] = pin_id
        with tempfile.TemporaryDirectory() as folder:
            custom_maps.import_map(folder, data)
            custom_maps.update_progress(folder, {'map':data['id'], 'pin':pin_id, 'checks':[], 'completed':True})
            self.assertTrue(custom_maps.import_map(folder, data)['progress'][pin_id]['completed'])
        data['pins'][1]['id'] = 'a' * 257
        with self.assertRaisesRegex(ValueError, 'maximum 256 characters'):
            custom_maps.validate_map(data)
        data['pins'][1]['id'] = '../outside'
        with self.assertRaises(ValueError): custom_maps.validate_map(data)
        data['id'] = 'a' * 65
        with self.assertRaises(ValueError): custom_maps.validate_map(data)

    def test_checklist_gates_completion_and_reimport_preserves_matching_progress(self):
        with tempfile.TemporaryDirectory() as folder:
            data = self.sample();custom_maps.import_map(folder, data)
            change = {'map':data['id'],'pin':'neptune','checks':[],'completed':True}
            with self.assertRaises(ValueError): custom_maps.update_progress(folder, change)
            change['checks'] = ['fountain']
            custom_maps.update_progress(folder, change)
            result = custom_maps.import_map(folder, {**data,'name':'Updated map'})
            self.assertTrue(result['progress']['neptune']['completed'])
            revised = copy.deepcopy(data);revised['pins'][0]['requirements'] = [{'id':'new-check','label':'New check'}]
            result = custom_maps.import_map(folder, revised)
            self.assertEqual(result['progress']['neptune'], {'checks':[],'completed':False})
            with self.assertRaises(ValueError):
                custom_maps.update_progress(folder, {**change,'checks':['not-on-this-pin']})
            with self.assertRaises(ValueError):
                custom_maps.update_progress(folder, {**change,'pin':'outside-map'})
            with self.assertRaises(ValueError):
                custom_maps.update_progress(folder, {**change,'map':'../another-map'})

    def test_identical_pin_ids_are_isolated_between_maps(self):
        with tempfile.TemporaryDirectory() as folder:
            first = self.sample();second = {**first,'id':'second-map'}
            custom_maps.import_map(folder,first);custom_maps.import_map(folder,second)
            custom_maps.update_progress(folder, {'map':first['id'],'pin':'crane','checks':[],'completed':True})
            self.assertTrue(custom_maps.load_progress(folder,first)['crane']['completed'])
            self.assertEqual(custom_maps.load_progress(folder,second), {})
            summaries = {item['id']:item for item in custom_maps.map_list(folder)}
            self.assertNotIn('completed',summaries[first['id']])
            self.assertNotIn('total',summaries[second['id']])
            with (Path(folder)/'special-maps'/first['id']/'progress.csv').open(encoding='utf-8-sig',newline='') as file:
                self.assertEqual(next(csv.DictReader(file))['pin'],'crane')

    def test_invalid_import_does_not_replace_existing_definition_or_progress(self):
        with tempfile.TemporaryDirectory() as folder:
            data = self.sample();custom_maps.import_map(folder,data)
            paths = list(Path(folder).rglob('*.*'))
            before = {path:path.read_bytes() for path in paths}
            with self.assertRaises(ValueError):
                custom_maps.import_map(folder,{**data,'execute':'reset all'})
            self.assertEqual(before,{path:path.read_bytes() for path in paths})

    def test_maps_larger_than_four_megabytes_import_and_reload(self):
        data = self.large_sample()
        with tempfile.TemporaryDirectory() as folder:
            custom_maps.import_map(folder,data)
            self.assertEqual(custom_maps.load_map(folder,data['id']),data)

    def test_card_preferences_are_local_persistent_and_keep_completed_favourites_first(self):
        with tempfile.TemporaryDirectory() as folder:
            first = {**self.sample(),'name':'Z Completed'};second = {**first,'id':'second-map','name':'A Unfinished'}
            custom_maps.import_map(folder,first);custom_maps.import_map(folder,second)
            custom_maps.update_progress(folder,{'map':first['id'],'pin':'neptune','checks':['fountain'],'completed':True})
            custom_maps.update_progress(folder,{'map':first['id'],'pin':'crane','checks':[],'completed':True})
            custom_maps.update_card(folder,{'id':first['id'],'preferences':{'favorite':True}})
            (Path(folder)/'special-maps'/first['id']/'card.json').write_text(json.dumps({'favorite':True,'emoji':'🏰','color':'#123abc'}),encoding='utf-8')
            custom_maps.import_map(folder,first)
            summaries = custom_maps.map_list(folder)
            self.assertEqual(summaries[0]['id'],first['id'])
            self.assertTrue(summaries[0]['favorite'])
            self.assertEqual(summaries[0]['icon'],first['icon'])
            self.assertFalse(summaries[1]['favorite'])
            self.assertEqual(custom_maps.load_map(folder,first['id'])['icon'],first['icon'])
            for invalid in ({'favorite':1},{'emoji':''},{'emoji':'a b'},{'color':'url(x)'},{'script':'reset'}):
                with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                    custom_maps.update_card(folder,{'id':first['id'],'preferences':invalid})

    def test_clearing_map_data_keeps_definitions_languages_and_other_maps(self):
        data = self.sample()
        translated = copy.deepcopy(data);translated['language'] = {'code':'pl','name':'Polski'}
        with tempfile.TemporaryDirectory() as folder:
            custom_maps.import_map(folder,data)
            custom_maps.import_map(folder,translated)
            other = {**data,'id':'other-map'};custom_maps.import_map(folder,other)
            for item in (data,other):
                custom_maps.update_progress(folder,{'map':item['id'],'pin':'crane','checks':[],'completed':True})
            custom_maps.select_language(folder,{'map':data['id'],'language':'pl'})
            custom_maps.update_card(folder,{'id':data['id'],'preferences':{'favorite':True}})
            result = custom_maps.clear_map_data(folder,{'map':data['id']})
            self.assertEqual(result['progress'],{})
            self.assertEqual(result['selectedLanguage'],'pl')
            self.assertEqual(len(result['languages']),2)
            self.assertEqual(custom_maps.load_map(folder,data['id']),data)
            self.assertTrue(custom_maps.load_progress(folder,other)['crane']['completed'])
            self.assertTrue(custom_maps.card_preferences(folder,data)['favorite'])
            with self.assertRaises(ValueError): custom_maps.clear_map_data(folder,{'map':'../outside'})
            with self.assertRaises(ValueError): custom_maps.update_card(folder,{'id':data['id'],'preferences':{'emoji':'🌊'}})

    def test_removal_only_deletes_the_selected_maps_definition_and_progress(self):
        with tempfile.TemporaryDirectory() as folder:
            first = self.sample();second = {**first,'id':'keep-this-map'}
            custom_maps.import_map(folder,first);custom_maps.import_map(folder,second)
            custom_maps.update_card(folder,{'id':first['id'],'preferences':{'favorite':True}})
            keep = Path(folder)/'special-maps'/first['id']/'my-notes.txt';keep.write_text('Keep this unrelated file')
            with self.assertRaises(ValueError): custom_maps.remove_map(folder,'../keep-this-map')
            custom_maps.remove_map(folder,first['id'])
            self.assertTrue(keep.exists())
            self.assertFalse(keep.with_name('map.json').exists())
            self.assertFalse(keep.with_name('progress.csv').exists())
            self.assertFalse(keep.with_name('card.json').exists())
            self.assertEqual(custom_maps.load_map(folder,second['id']),second)
            self.assertEqual([m['id'] for m in custom_maps.map_list(folder)],[second['id']])

    def test_api_is_separate_from_all_atlas_data_and_requires_origin(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(atlas,'USER_DATA',Path(folder)):
            user = Path(folder)
            for name in ('odwiedzone.csv','ustawienia.csv','achievements.csv','photos/keep.jpg'):
                path = user/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(b'untouched')
            before = {path:hashlib.sha256(path.read_bytes()).hexdigest() for path in user.rglob('*') if path.is_file()}
            with atlas.AtlasServer(('127.0.0.1',0),atlas.App) as server:
                thread = threading.Thread(target=server.serve_forever,daemon=True);thread.start()
                origin = f'http://127.0.0.1:{server.server_port}'
                def post(path, data, with_origin=True):
                    headers = {'Content-Type':'application/json'}
                    if with_origin: headers['Origin'] = origin
                    with urlopen(Request(origin+path,json.dumps(data).encode(),headers)) as response:
                        return json.load(response)
                try:
                    data = self.large_sample()
                    with self.assertRaises(HTTPError) as error: post('/api/mapy-specjalne',data,False)
                    self.assertEqual(error.exception.code,403)
                    self.assertEqual(post('/api/mapy-specjalne',data)['map'],data)
                    post('/api/mapy-specjalne/postep',{'map':data['id'],'pin':'crane','checks':[],'completed':True})
                    with urlopen(origin+'/api/mapy-specjalne/'+data['id']) as response:
                        self.assertTrue(json.load(response)['progress']['crane']['completed'])
                    with urlopen(origin+'/api/mapy-specjalne') as response:
                        self.assertNotIn('completed',json.load(response)[0])
                    with urlopen(origin+'/api/mapy-specjalne/'+data['id']+'/postep.json') as response:
                        backup = json.load(response)
                        self.assertIn('-markings.json',response.headers['Content-Disposition'])
                    post('/api/mapy-specjalne/import-postepu',backup)
                    translated = copy.deepcopy(data)
                    translated['language'] = {'code':'pl','name':'Polski'}
                    translated['name'] = 'Mapa po polsku'
                    post('/api/mapy-specjalne',translated)
                    localized = post('/api/mapy-specjalne/jezyk',{'map':data['id'],'language':'pl'})
                    self.assertEqual(localized['map']['name'],'Mapa po polsku')
                    self.assertTrue(localized['progress']['crane']['completed'])
                    appearance = post('/api/mapy-specjalne/wyglad',{'id':data['id'],'preferences':{'favorite':True}})
                    self.assertTrue(appearance[0]['favorite'])
                    self.assertEqual(appearance[0]['icon'],data['icon'])
                    with self.assertRaises(HTTPError) as error:
                        post('/api/mapy-specjalne',{**data,'atlas':{'reset':True}})
                    self.assertEqual(error.exception.code,400)
                    self.assertEqual(json.load(error.exception)['error'], 'Unsupported special map fields')
                    self.assertEqual(before,{path:hashlib.sha256(path.read_bytes()).hexdigest() for path in before})
                    self.assertEqual(post('/api/mapy-specjalne/wyczysc',{'map':data['id']})['progress'],{})
                    post('/api/mapy-specjalne/usun',{'id':data['id']})
                    with urlopen(origin+'/api/mapy-specjalne') as response:
                        self.assertEqual(json.load(response),[])
                    self.assertEqual(before,{path:hashlib.sha256(path.read_bytes()).hexdigest() for path in before})
                    for item in (self.sample(),{**self.sample(),'id':'second-map'}):
                        post('/api/mapy-specjalne',item)
                    for bad in ({},{'confirm':False},{'confirm':1}):
                        with self.assertRaises(HTTPError): post('/api/mapy-specjalne/usun-wszystkie',bad)
                        self.assertEqual(len(custom_maps.map_list(user)),2)
                    self.assertEqual(post('/api/mapy-specjalne/usun-wszystkie',{'confirm':True})['removed'],2)
                    self.assertEqual(custom_maps.map_list(user),[])
                    self.assertEqual(before,{path:hashlib.sha256(path.read_bytes()).hexdigest() for path in before})
                finally:
                    server.shutdown();thread.join()
