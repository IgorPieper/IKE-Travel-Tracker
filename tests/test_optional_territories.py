import json,tempfile,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from shapely.geometry import Point,shape
from src import atlas,optional_territories as territories
from src.focus_map import focus_area


class OptionalTerritoriesTests(unittest.TestCase):
 def setUp(self):
  self.folder=tempfile.TemporaryDirectory()
  self.settings=patch.object(atlas,'SETTINGS',Path(self.folder.name)/'settings.csv');self.settings.start()
  rows=territories.all_records()['panstwo']
  countries={p[0]:{'kategoria':'panstwo','id':p[0],'nazwa':p[1]} for p in rows}
  continents=json.loads(atlas.static_bytes('kontynenty.json'))
  codes={code:c['id'] for c in continents for code in c['codes'].split()}
  optional={p['id']:p['continent'] for p in territories.metadata()}
  places={('panstwo',id):p for id,p in countries.items()}
  places.update({('kontynent',p['id']):{'kategoria':'kontynent','id':p['id'],'nazwa':p['name']} for p in continents})
  self.server=SimpleNamespace(countries=countries,places=places,country_codes={p[5]:p[0] for p in rows},city_codes={},
   continents_by_country={p[0]:optional.get(p[0]) or codes[p[5] or p[0]] for p in rows},continent_territories={},
   region_shapes={},subregion_shapes={},region_parents={})
  self.enable(())
 def tearDown(self):
  self.settings.stop();self.folder.cleanup();territories.invalidate(self.server)
 def enable(self,keys):
  ranges,visible,layout=atlas.read_settings()
  layout.update({'territory_'+key:'on' if key in keys else 'off' for key in territories.KEYS})
  atlas.write_settings(ranges,visible,layout);territories.invalidate(self.server)
 def test_defaults_and_settings_round_trip(self):
  self.assertEqual(territories.signature(),('northern_cyprus',))
  self.assertEqual(set(territories.signature({})),{'kosovo','taiwan','northern_cyprus'})
  for key in territories.KEYS:
   self.assertEqual(atlas.DEFAULT_LAYOUT['territory_'+key],territories.defaults()['territory_'+key])
   self.assertFalse(atlas.valid_layout_value('territory_'+key,'invalid'))
  self.enable(('scotland','sealand'))
  self.assertEqual(set(territories.signature()),{'scotland','sealand','northern_cyprus'})
 def test_each_switch_adds_only_its_country_and_parent_has_no_overlap(self):
  baseline={row[0] for row in territories.records(())['panstwo']}
  for props in territories.metadata():
   with self.subTest(territory=props['key']):
    enabled=(props['key'],)
    countries={row[0] for row in territories.records(enabled)['panstwo']}
    self.assertEqual(countries-baseline,{props['id']})
    self.assertEqual(baseline-countries,{territories.code_ids()[c] for c in territories.EAC} if props['key']=='east_african_federation' else set())
    polygons={f['properties']['country_id']:shape(f['geometry']) for f in territories.geography(enabled)['features']}
    point=Point(props['position'])
    self.assertTrue(polygons[props['id']].covers(point))
    parent=polygons.get(territories.parent_id(props['id']))
    if parent is not None:self.assertFalse(parent.contains(point))
    self.assertEqual(territories.resolve(territories.parent_id(props['id']),*props['position'],enabled),props['id'])
 def test_focus_changes_country_and_preserves_a_precise_small_boundary(self):
  self.enable(('scotland','sealand','greenland'))
  scotland=focus_area('panstwo','optional:scotland')
  self.assertEqual(scotland['country'],'XY')
  self.assertTrue(shape(scotland['feature']['geometry']).covers(Point(-3.1883,55.9533)))
  self.assertFalse(shape(focus_area('panstwo',territories.code_ids()['GB'])['feature']['geometry']).contains(Point(-3.1883,55.9533)))
  sealand=focus_area('panstwo','optional:sealand')
  self.assertLess(sealand['bounds'][2]-sealand['bounds'][0],.001)
  self.assertGreater(focus_area('panstwo',territories.code_ids()['DK'])['bounds'][0],0)
  self.enable(())
  self.assertLess(focus_area('panstwo',territories.code_ids()['DK'])['bounds'][0],-40)
 def test_city_ancestors_follow_switches_without_mutating_visit_details(self):
  row={'kategoria':'miasto','id':'test-city','nazwa':'Edinburgh','lon':-3.1883,'lat':55.9533,
   'panstwo_id':territories.code_ids()['GB'],'data':'2024-06-03','data_konca':'2024-06-08',
   'kolejne_wizyty':'[{"data":"2025-01-02","tryb":"plan"}]','notatka':'Memory'}
  before=json.dumps(row,sort_keys=True)
  self.enable(('scotland',))
  rows=atlas.add_linked_visits([row],self.server)
  self.assertIn(('panstwo','optional:scotland'),{(r['kategoria'],r['id']) for r in rows})
  self.assertNotIn(('panstwo',territories.code_ids()['GB']),{(r['kategoria'],r['id']) for r in rows})
  self.enable(())
  rows=atlas.add_linked_visits(rows,self.server)
  self.assertIn(('panstwo',territories.code_ids()['GB']),{(r['kategoria'],r['id']) for r in rows})
  self.assertEqual(json.dumps(row,sort_keys=True),before)

 def test_unions_and_siachen_are_effective_countries_without_losing_source_ids(self):
  ids=territories.code_ids()
  enabled=('united_romania','united_ireland','israel_palestine:palestine','east_african_federation')
  rows=territories.records(enabled)['panstwo'];active={r[0] for r in rows}
  self.assertNotIn(territories.SIACHEN,active)
  self.assertEqual(territories.resolve(territories.SIACHEN,enabled=enabled),ids['IN'])
  self.assertNotIn(ids['MD'],active);self.assertNotIn(ids['IL'],active)
  self.assertEqual(territories.resolve(ids['MD'],enabled=enabled),ids['RO'])
  self.assertEqual(territories.resolve(ids['GB'],-5.93,54.60,enabled),ids['IE'])
  self.assertEqual(territories.resolve(ids['GB'],-.12,51.5,enabled),ids['GB'])
  self.assertEqual(territories.resolve(ids['RO'],28.83,47.02,()),ids['MD'])
  self.assertEqual(territories.resolve(ids['IE'],-5.93,54.60,()),ids['GB'])
  self.assertEqual(territories.resolve('optional:east_african_federation',32.58,.32,()),ids['UG'])
  for code in territories.EAC:self.assertEqual(territories.resolve(ids[code],enabled=enabled),'optional:east_african_federation')
  self.assertIn(ids['MD'],{r[0] for r in territories.all_records()['panstwo']})
  polygons={f['properties']['country_id']:shape(f['geometry']) for f in territories.geography(enabled)['features']}
  self.assertTrue(polygons[ids['IE']].covers(Point(-5.93,54.60)))
  self.assertFalse(polygons[ids['GB']].covers(Point(-5.93,54.60)))

 def test_japan_ranges_and_cyprus_inverse(self):
  ids=territories.code_ids()
  for enabled in [('expanded_japan:northern',),('expanded_japan:all',)]:
   self.assertEqual(territories.resolve(ids['RU'],147.7,45.1,enabled),ids['JP'])
   self.assertEqual(territories.resolve(ids['RU'],37.6,55.75,enabled),ids['RU'])
  self.assertEqual(territories.resolve(ids['RU'],142.75,47,('expanded_japan:northern',)),ids['RU'])
  self.assertEqual(territories.resolve(ids['RU'],142.75,47,('expanded_japan:all',)),ids['JP'])
  self.assertEqual(territories.resolve(ids['JP'],142.75,47,()),ids['RU'])
  self.assertIn('northern_cyprus',territories.signature({}))
  self.assertNotIn('northern_cyprus',territories.signature({'territory_united_cyprus':'on'}))

 def test_union_profiles_keep_country_names_and_transfer_all_northern_irish_land(self):
  ids=territories.code_ids()
  enabled=('united_ireland','united_romania','united_cyprus','expanded_japan:all')
  names={r[0]:r[1] for r in territories.raw_records()['panstwo']}
  for row in territories.records(enabled)['panstwo']:
   if row[5] in ('IE','RO','CY','JP'):self.assertEqual(row[1],names[row[0]])
  from shapely.ops import unary_union
  for level in ('detail','overview','simple'):
   baseline=territories.geography((),level)
   british=shape(next(f['geometry'] for f in baseline['features'] if f['properties']['country_id']==ids['GB']))
   northern=unary_union([p for p in british.geoms if -9<p.representative_point().x<-5.2 and 53.8<p.representative_point().y<55.6])
   profile=territories.geography(('united_ireland',),level)
   result={f['properties']['country_id']:shape(f['geometry']) for f in profile['features']}
   self.assertLess(result[ids['GB']].intersection(northern).area,1e-10)
   self.assertLess(northern.difference(result[ids['IE']]).area,1e-10)

 def test_transfers_use_one_partition_at_every_detail_level(self):
  from shapely.ops import unary_union
  ids=territories.code_ids()
  for level in ('detail','overview','simple'):
   for profile,codes in [(('united_ireland',),('GB','IE')),(('expanded_japan:all',),('RU','JP')),
                         (('scotland',),('GB','XY')),(('bougainville',),('PG','XQ')),(('iraqi_kurdistan',),('IQ','XR'))]:
    before={f['properties']['country_id']:shape(f['geometry']) for f in territories.geography((),level)['features']}
    after={f['properties']['country_id']:shape(f['geometry']) for f in territories.geography(profile,level)['features']}
    original=unary_union([before[ids[c]] for c in codes if ids[c] in before])
    changed=[after[ids[c]] for c in codes]
    self.assertLess(changed[0].intersection(changed[1]).area,1e-9,(level,profile))
    self.assertLess(original.symmetric_difference(unary_union(changed)).area,1e-9,(level,profile))
 def test_disabled_country_stays_editable_in_diary_and_trip_membership(self):
  row={'kategoria':'panstwo','id':'optional:scotland','nazwa':'Szkocja','data':'2024-06-03','notatka':'Keep me','tryb':''}
  before=json.dumps(row,sort_keys=True)
  linked=atlas.add_linked_visits([row],self.server)
  mapped=territories.display_rows(linked,self.server)
  self.assertNotIn('optional:scotland',[r['id'] for r in mapped])
  diary=territories.display_rows([row],self.server,diary=True)[0]
  self.assertEqual(diary['id'],row['id']);self.assertEqual(diary['data'],row['data'])
  self.assertEqual(diary['country_code'],'GB');self.assertEqual(diary['nazwa'],'Wielka Brytania')
  self.enable(('scotland',))
  self.assertEqual(territories.display_rows([row],self.server,diary=True)[0],row)
  self.assertEqual(json.dumps(row,sort_keys=True),before)


if __name__=='__main__':unittest.main()
