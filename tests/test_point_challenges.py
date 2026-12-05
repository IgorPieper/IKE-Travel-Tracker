import json
import unittest
from types import SimpleNamespace
from src import atlas


class PointChallengeTests(unittest.TestCase):
    def test_catalogues_have_unique_real_coordinates_and_scoped_underground_routes(self):
        for key,category in [('boars','dzik'),('calvary','kaplica'),('dwarfs','krasnal'),('underground','podziemie')]:
            data=json.loads(atlas.static_bytes(key+'-wyzwanie.json'))
            ids=[f['properties']['id'] for f in data['features']]
            self.assertEqual(len(ids),len(set(ids)))
            self.assertEqual(set(ids),set(atlas.challenge_places(category)))
            for f in data['features']:
                lon,lat=f['geometry']['coordinates']
                self.assertTrue(-180<=lon<=180 and -85<=lat<=85)
            if key=='calvary':self.assertEqual(len(ids),26)
            if key=='dwarfs':
                self.assertEqual(len(ids),1177)
                for f in data['features']:
                    lon,lat=f['geometry']['coordinates']
                    if f['properties']['scope']=='wroclaw':self.assertTrue(16.80<=lon<=17.20 and 51.02<=lat<=51.23)
            if key=='underground':
                self.assertEqual({f['properties']['scope'] for f in data['features']},{'poland','world'})
                self.assertEqual({f['properties']['group'] for f in data['features']},{'mine','cave'})
                self.assertIn('wieliczka',ids)
                world=[f for f in data['features'] if f['properties']['scope']=='world']
                self.assertEqual(len(world),60)
                self.assertEqual(len(data['features'])-len(world),23)
                self.assertGreaterEqual(len({f['properties']['country'] for f in world}),25)
                self.assertTrue({'son-doong','sado','bex','marble-caves','nemocon'}.issubset(ids))
                self.assertNotIn('lascaux-iv',ids)

    def test_progress_export_import_and_developer_reset_stay_in_their_categories(self):
        existing=[{'kategoria':'panstwo','id':'PL','nazwa':'Polska'}]
        server=SimpleNamespace(places={('panstwo','PL'):{}},countries={'PL':{}})
        for key,category in [('boars','dzik'),('calvary','kaplica'),('dwarfs','krasnal'),('underground','podziemie')]:
            rows,added=atlas.update_developer_challenges(existing,key,'complete')
            self.assertGreater(added,0)
            self.assertEqual(rows[0],existing[0])
            raw,_,_=atlas.export_progress(rows,'json',server)
            restored=atlas.import_progress(raw.decode('utf-8-sig'),'json',server)
            self.assertEqual(sum(r['kategoria']==category for r in restored),added)
            reset,removed=atlas.update_developer_challenges(rows,key,'reset')
            self.assertEqual(reset,existing);self.assertEqual(removed,added)
