import json,unittest
from pathlib import Path
from shapely.geometry import shape,Point
from src import atlas
from PIL import Image

class DwarfCatalogueTests(unittest.TestCase):
 def test_full_catalogue_has_disjoint_city_and_outside_maps(self):
  data=json.loads(atlas.static_bytes('dwarfs-wyzwanie.json'));features=data['features']
  self.assertEqual(len(features),1177)
  self.assertTrue(all(f['properties'].get('description')!='Wrocławski krasnal' for f in features))
  city=shape(json.loads(atlas.static_bytes('miasta-wyzwan.json'))['cities']['dwarfs']['boundary']['geometry'])
  for f in features:self.assertEqual(city.covers(Point(*f['geometry']['coordinates'])),f['properties']['scope']=='wroclaw')
  self.assertEqual(sum(f['properties']['country']=='LT' for f in features),2)
 def test_legacy_group_progress_expands_once_and_unknown_progress_survives(self):
  aliases,features=atlas.dwarf_aliases();legacy,targets=next((k,v) for k,v in aliases.items() if len(v)>1)
  rows=[{'kategoria':'panstwo','id':'PL'},{'kategoria':'krasnal','id':legacy},{'kategoria':'krasnal','id':targets[0]},{'kategoria':'krasnal','id':'unknown-legacy'}]
  migrated=atlas.migrate_challenge_visits(rows)
  self.assertEqual({r['id'] for r in migrated},{'PL','unknown-legacy',*targets})
  self.assertEqual(len(migrated),len(targets)+2)
  self.assertEqual(atlas.migrate_challenge_visits(migrated),migrated)
 def test_relief_is_local_transparent_and_bounded_in_size(self):
  data=json.loads((atlas.ROOT/'data/challenges/mountain-relief/manifest.json').read_text())
  self.assertEqual(data['maxzoom'],4);self.assertLess(data['bytes'],4*1024*1024)
  for path,media in atlas.ASSETS.values():
   if 'mountain-relief' in path:self.assertTrue((atlas.ROOT/path).exists())
  with Image.open(atlas.ROOT/'data/challenges/mountain-relief/empty.webp') as image:self.assertEqual(image.getchannel('A').getextrema(),(0,0))
