import json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from shapely.geometry import shape,Point
from src import atlas

class CityChallengeTests(unittest.TestCase):
 def test_city_maps_bundle_exact_boundaries_and_mask_only_the_outside(self):
  cities=json.loads(atlas.static_bytes('miasta-wyzwan.json'))['cities']
  self.assertEqual(set(cities),{'boars','calvary','dwarfs','hewelion'})
  for key,city in cities.items():
   land=shape(city['boundary']['geometry']);mask=shape(city['mask']['geometry'])
   self.assertTrue(land.is_valid and mask.is_valid)
   self.assertFalse(mask.contains(land.representative_point()))
   self.assertTrue(mask.contains(Point(-120,0)))
   file='heweliony.json' if key=='hewelion' else key+'-wyzwanie.json'
   for feature in json.loads(atlas.static_bytes(file))['features']:
    if key=='dwarfs' and feature['properties'].get('scope')=='outside':continue
    self.assertTrue(land.covers(Point(feature['geometry']['coordinates'])),(key,feature['properties']['id']))
 def test_city_detail_options_are_independent_and_persist_locally(self):
  with tempfile.TemporaryDirectory() as folder,patch.object(atlas,'SETTINGS',Path(folder)/'settings.csv'):
   ranges,visibility,layout=atlas.read_settings()
   for key in ('boars','calvary','dwarfs','hewelion'):
    self.assertEqual(layout['detail_'+key],'off')
   layout['detail_boars']='on';atlas.write_settings(ranges,visibility,layout)
   restored=atlas.read_settings()[2]
   self.assertEqual(restored['detail_boars'],'on');self.assertEqual(restored['detail_dwarfs'],'off')
 def test_detail_control_is_in_the_map_heading_below_the_description(self):
  html=(atlas.ROOT/'web/index.html').read_text(encoding='utf-8')
  start=html.index('<p id="challenge-hint"');control=html.index('id="challenge-detail-map"');stage=html.index('id="challenge-map-stage"')
  self.assertLess(start,control);self.assertLess(control,stage)
  self.assertIn('Dziki Krynicy Morskiej',html)
  self.assertNotIn('Dziki Mierzei Wiślanej',html)

 def test_districts_are_valid_and_stay_inside_their_city(self):
  cities=json.loads(atlas.static_bytes('miasta-wyzwan.json'))['cities']
  for key,count in [('dwarfs',48),('calvary',5)]:
   city=cities[key];land=shape(city['boundary']['geometry'])
   self.assertEqual(len(city['districts']['features']),count)
   for district in city['districts']['features']:
    polygon=shape(district['geometry'])
    self.assertTrue(polygon.is_valid)
    self.assertLess(polygon.difference(land).area,1e-8)
    self.assertTrue(district['properties']['name'])
