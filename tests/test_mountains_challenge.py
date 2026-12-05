import json
import tempfile
import threading
import unittest
from collections import Counter
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from src import atlas


class MountainsChallengeTests(unittest.TestCase):
    def test_curated_catalogue_has_unique_coordinates_scopes_and_descriptions(self):
        data=json.loads(atlas.static_bytes('gorskie-szczyty.json'))
        features=data['features']
        self.assertEqual(len(features),86)
        self.assertEqual(len({f['properties']['id'] for f in features}),86)
        self.assertEqual(Counter(f['properties']['scope'] for f in features),{'poland':41,'world':45})
        self.assertEqual(Counter(f['properties']['group'] for f in features),{'eight_thousand':12,'training':10,'scenic':23,'polish_peak':41})
        for feature in features:
            p=feature['properties'];lon,lat=feature['geometry']['coordinates']
            self.assertEqual(feature['geometry']['type'],'Point')
            self.assertTrue(-180<=lon<=180 and -85<=lat<=85)
            self.assertTrue(0<p['height']<9000)
            self.assertTrue(p['description'] and p['description_en'] and p['english'])
            if p['scope']=='poland':self.assertTrue(14<=lon<=24.3 and 49<=lat<=55)
            if p['group']=='eight_thousand':self.assertGreaterEqual(p['height'],8000)
            if p['scope']=='world':self.assertTrue(p['countries'])
            self.assertNotIn(' — ',p['name'])
        ids={f['properties']['id'] for f in features}
        self.assertTrue({'rysy','everest','fuji','rainier'}<=ids)
        self.assertFalse({'wiezyca','gosan'}&ids)
        self.assertFalse({'cho-oyu','shishapangma'}&ids)
        self.assertTrue(all(source['url'].startswith('https://') for source in data['sources']))

    def test_completion_and_reset_preserve_main_map_and_export_round_trip(self):
        existing=[{'kategoria':'panstwo','id':'keep','nazwa':'Keep'}]
        rows,added=atlas.update_developer_challenges(existing,'mountains','complete')
        self.assertEqual(added,86)
        self.assertEqual(atlas.update_developer_challenges(rows,'mountains','complete')[1],0)
        with tempfile.TemporaryDirectory() as folder,patch.object(atlas,'CSV',Path(folder)/'progress.csv'):
            atlas.write_visits(rows)
            saved=atlas.read_visits()
            server=SimpleNamespace(places={('panstwo','keep'):existing[0]},countries={})
            for format in ('csv','json'):
                encoded,_,_=atlas.export_progress(saved,format,server)
                restored=atlas.import_progress(encoded.decode('utf-8-sig'),format,server)
                self.assertEqual({r['id'] for r in restored if r['kategoria']=='szczyt'},set(atlas.challenge_places('szczyt')))
        reset,removed=atlas.update_developer_challenges(rows,'mountains','reset')
        self.assertEqual(removed,86);self.assertEqual(reset,existing)
        summaries=json.loads(atlas.challenge_summaries())
        self.assertEqual(len(summaries['mountains']['data']['features']),86)
        self.assertTrue(all('group' in f['properties'] for f in summaries['mountains']['data']['features']))
        self.assertEqual(atlas.DEFAULT_LAYOUT['pin_mountains'],'off')

    def test_removed_hills_stay_importable_without_returning_to_the_challenge(self):
        server=SimpleNamespace(places={},countries={})
        old=[{'kategoria':'szczyt','id':'wiezyca','nazwa':'Wieżyca','lon':'18.1275','lat':'54.2231'}]
        for format in ('csv','json'):
            data,_,_=atlas.export_progress(old,format,server)
            restored=atlas.import_progress(data.decode('utf-8-sig'),format,server)
            self.assertEqual(restored[0]['id'],'wiezyca')
        self.assertNotIn('wiezyca',atlas.challenge_places('szczyt'))

    def test_api_saves_and_removes_summits_and_rejects_unknown_ids(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(atlas,'CSV',Path(folder)/'progress.csv'):
            atlas.write_visits([])
            with atlas.AtlasServer(('127.0.0.1',0),atlas.App) as server:
                thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
                origin=f'http://127.0.0.1:{server.server_port}'
                def post(identifier,value):
                    request=Request(origin+'/api/wyzwania',data=json.dumps({'kategoria':'szczyt','id':identifier,'odwiedzone':value}).encode(),headers={'Origin':origin,'Content-Type':'application/json'})
                    with urlopen(request) as response:return json.load(response)
                try:
                    self.assertEqual(post('rysy',True)['szczyt'],['rysy'])
                    self.assertEqual(atlas.read_visits()[0]['nazwa'],'Rysy / polski wierzchołek')
                    self.assertEqual(post('rysy',False)['szczyt'],[])
                    with self.assertRaises(HTTPError):post('not-a-summit',True)
                    self.assertEqual(atlas.read_visits(),[])
                finally:server.shutdown();thread.join()


    def test_continental_high_points_and_category_achievements_match_the_catalogue(self):
        data=json.loads(atlas.static_bytes('gorskie-szczyty.json'))
        self.assertEqual({f['properties']['id'] for f in data['features'] if f['properties']['continental_top']},
            {'everest','mont-blanc','kilimanjaro','aconcagua','denali','vinson','puncak-jaya','kosciuszko'})
        definitions={d['id']:d for d in atlas.read_achievements()}
        self.assertEqual([level['target'] for level in definitions['mountains-eight-thousand']['levels']],[1,4,12])
        for rule,target in [('mountains-eight-thousand',1),('mountains-training',9),('mountains-scenic',21),('mountains-poland',37)]:
            self.assertEqual(definitions[rule]['levels'][0]['target'],target)
            self.assertFalse(definitions[rule]['secret'])


if __name__=='__main__':unittest.main()
