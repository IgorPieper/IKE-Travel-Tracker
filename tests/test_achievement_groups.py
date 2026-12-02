import unittest
from src.atlas import read_achievements
from src.focus_map import administrative_features


class AchievementGroupTests(unittest.TestCase):
    def test_corrected_copy_and_two_city_secret_definition(self):
        definitions={d['id']:d for d in read_achievements()}
        self.assertEqual(definitions['raft']['levels'][-1]['goal'][0].split(':')[0]+'.','Odwiedź wszystkie 46 państw wyspiarskich.')
        self.assertEqual(definitions['myanmar']['levels'][0]['description'][0],'Miau Miau Miau')
        self.assertEqual(definitions['vatican']['title'],['Papabile','Papabile'])
        self.assertEqual(definitions['vatican']['levels'][0]['description'][0],'Wszystkie drogi prowadzą do Włoch')
        secret=definitions['hiroshima-nagasaki']
        self.assertTrue(secret['secret'])
        self.assertEqual(secret['levels'][0]['target'],2)
        self.assertEqual(secret['title'][0],'Bombowy Człowiek')
        self.assertEqual(secret['levels'][0]['description'][0],'Tsutomu Yamaguchi byłby dumny')

    def test_raft_counts_only_its_island_countries_with_selected_tiers_and_a_final_completion(self):
        import json
        from src import atlas
        definition=next(d for d in read_achievements() if d['id']=='raft')
        members=definition['rule'].removeprefix('panstwo:').split('|')
        self.assertEqual(len(members),46)
        self.assertEqual(len(set(members)),46)
        countries={row[5] for row in json.loads(atlas.static_bytes('mapa.json'))['panstwo']}
        self.assertTrue(set(members)<=countries)
        self.assertEqual([tier['target'] for tier in definition['levels']],[5,10,20,30,40,46])
        self.assertEqual(definition['title'],['Raft','Raft'])
        self.assertTrue({'JP','ID','GB','IE','CY','PG','TL'}<=set(members))
        self.assertFalse({'AU','GL','FR','CK','NU'}&set(members))

    def test_new_achievement_lists_resolve_to_real_distinct_map_places(self):
        import json
        from src import atlas
        definitions = {d['id']:d for d in read_achievements()}
        countries = {row[5] for row in json.loads(atlas.static_bytes('mapa.json'))['panstwo']}
        regions = {f['properties']['id'] for f in administrative_features()}
        for identifier, target, catalogue in [('nato',32,countries),('biblical-countries',24,countries),('kashubia',11,regions)]:
            with self.subTest(id=identifier):
                definition = definitions[identifier]
                members = definition['rule'].split(':',1)[1].split('|')
                self.assertEqual(len(members),target)
                self.assertEqual(len(set(members)),target)
                self.assertTrue(set(members) <= catalogue)
                self.assertEqual(definition['levels'][0]['target'],target)
                self.assertFalse(definition['secret'])
        self.assertTrue({'FI','SE','MK'} <= set(definitions['nato']['rule'].split(':',1)[1].split('|')))


if __name__ == '__main__':unittest.main()
