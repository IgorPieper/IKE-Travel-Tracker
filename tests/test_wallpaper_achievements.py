import unittest
from src import atlas
from src.focus_map import administrative_features

class WallpaperAchievementTests(unittest.TestCase):
 def test_two_hidden_achievements_match_the_correct_subregions(self):
  definitions={d['id']:d for d in atlas.read_achievements()}
  regions={f['properties']['id']:f['properties'] for f in administrative_features()}
  for key,country,name in [('windows-xp-wallpaper','US','Sonoma'),('windows-10-wallpaper','NZ','Tasman District')]:
   definition=definitions[key]
   self.assertTrue(definition['secret']);self.assertEqual(definition['levels'][0]['target'],1)
   region=regions[definition['rule'].removeprefix('rejony:')]
   self.assertEqual(region['country'],country);self.assertEqual(region['name'],name);self.assertEqual(region['level'],'subregion')
   self.assertTrue(all(definition['title']));self.assertTrue(all(definition['levels'][0]['description']))
