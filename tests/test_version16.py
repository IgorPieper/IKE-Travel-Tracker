import json,tempfile,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from src import atlas,journal_tags,personal_places
from src.date_input import parse_date
from src.challenge_pins import catalogue,sync_pins
from src.journal_export import date_label

REPEAT='11111111-1111-4111-8111-111111111111'
TAG='22222222-2222-4222-8222-222222222222'

class Version16Tests(unittest.TestCase):
 def test_global_city_search_includes_the_local_ustka_record(self):
  import gzip
  features = json.loads(gzip.decompress(atlas.static_bytes('miasta-polska.json.gz')))['features']
  cities = {feature['properties']['division_id']:feature for feature in features}
  matches = atlas.read_settlements({'q':['Ustka']}, world=True, static_cities=cities)
  self.assertEqual(matches[0]['name'], 'Ustka')
  self.assertEqual(matches[0]['id'], 'prg:221201_1')
  self.assertEqual(matches[0]['country'], 'PL')

 def test_repeat_visits_have_their_own_attractions_and_legacy_pin_defaults_follow_map(self):
  row = {'kategoria':'miasto','id':'simc:0170653',**atlas.visit_details({
   'atrakcje':['Molo'], 'kolejne_wizyty':[{'id':REPEAT,'data':'2026-12-17','atrakcje':['Pałac']}]})}
  self.assertEqual([json.loads(visit['atrakcje']) for visit in atlas.diary_visits([row]).values()], [['Molo'],['Pałac']])
  pin = {'kategoria':'pinezka','kolor':'#d62f45'}
  atlas.use_default_pin_colour(pin)
  self.assertEqual(pin['kolor'],'')
  pin.update(kolor='#d62f45', pin_color_mode='custom')
  atlas.use_default_pin_colour(pin)
  self.assertEqual(pin['kolor'],'#d62f45')

 def test_attractions_survive_progress_export_and_import(self):
  names = [' Muzeum Morskie ', 'Latarnia', 'LATARNIA']
  pin = atlas.pin_record({'nazwa':'Gdańsk','opis_dlugi':'','kolor':'#123456',
                         'pozycja':[18.6,54.3],'atrakcje':names}, REPEAT)
  place = {'kategoria':'miasto','id':'simc:0170653','nazwa':'Rzucewo',
           **atlas.visit_details({'atrakcje':names})}
  server = SimpleNamespace(places={}, countries={})
  for file_format in ('csv','json'):
   data, _, _ = atlas.export_progress([pin, place], file_format, server)
   restored = atlas.import_progress(data.decode('utf-8-sig'), file_format, server)
   self.assertEqual([json.loads(row['atrakcje']) for row in restored],
                    [['Muzeum Morskie','Latarnia'], ['Muzeum Morskie','Latarnia']])
  self.assertEqual(atlas.visit_details({'atrakcje':[]})['atrakcje'], '')
  with self.assertRaises(ValueError):
   atlas.visit_details({'atrakcje':['\x00']})

 def test_polish_month_abbreviations_and_compact_export(self):
  for value,expected in [('10 lis 2025','2025-11-10'),('2026 maj 24','2026-05-24'),('24-maj-2026','2026-05-24'),('lis. 10, 2025','2025-11-10')]:
   self.assertEqual(parse_date(value),expected)
  self.assertEqual(date_label({'date':'2026-05-24'},{'language':'en'}),'24/05/2026')
  self.assertEqual(date_label({'date':'2026-05-24'},{'language':'en','date_order':'mdy'}),'05/24/2026')

 def test_backfill_http_endpoint_adds_czolpino_and_preserves_existing_progress(self):
  import threading
  from urllib.request import Request,urlopen
  with tempfile.TemporaryDirectory() as folder,patch.object(atlas,'USER_DATA',Path(folder)),patch.object(atlas,'CSV',Path(folder)/'visits.csv'),patch.object(atlas,'SETTINGS',Path(folder)/'settings.csv'):
   atlas.write_visits([{'kategoria':'latarnia','id':'Q11320229','nazwa':'Czołpino'}])
   with atlas.AtlasServer(('127.0.0.1',0),atlas.App) as server:
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();origin=f'http://127.0.0.1:{server.server_port}'
    try:
     with urlopen(Request(origin+'/api/challenge-pins-sync',b'{}',{'Origin':origin,'Content-Type':'application/json'}),timeout=10) as response:pins=json.load(response)
     self.assertEqual(len(pins),1);self.assertEqual(pins[0]['source_challenge'],'latarnia:Q11320229')
     self.assertEqual(float(pins[0]['lon']),17.24136);self.assertEqual(len(atlas.read_visits()),2)
    finally:server.shutdown();thread.join()

 def test_atomic_save_retries_a_transient_windows_file_lock(self):
  from src import custom_maps
  with tempfile.TemporaryDirectory() as folder:
   target=Path(folder)/'tags.csv';replace=custom_maps.os.replace;calls=[]
   def locked_once(source,destination):
    calls.append(destination)
    if len(calls)==1:raise PermissionError('Scanner temporarily holds the file')
    return replace(source,destination)
   with patch.object(custom_maps.os,'replace',side_effect=locked_once),patch.object(custom_maps.time,'sleep'):
    custom_maps.atomic_write(target,b'new tags')
   self.assertEqual(target.read_bytes(),b'new tags');self.assertEqual(len(calls),2)

 def test_dates_parse_formats_and_reject_impossible_days(self):
  for value in ('2026-12-16','16.12.2026','16/12/2026','12/16/2026','16-12-2026','16 grudnia 2026','December 16, 2026','16 Dec 2026'):
   self.assertEqual(parse_date(value),'2026-12-16',value)
  for value in ('31.02.2026','2026-02-29','01/02/26','tomorrow','2026-13-01'):
   with self.assertRaises(ValueError,msg=value):parse_date(value)
  self.assertEqual(parse_date('29.02.2024'),'2024-02-29')
  self.assertEqual(parse_date('01/02/2026'),'2026-02-01')

 def test_frequent_place_enters_journal_only_when_dated(self):
  row={'kategoria':'miasto','id':'osm:test','frequent':'1','data':'','kolejne_wizyty':json.dumps([{'id':REPEAT,'data':'2026-12-16'}])}
  self.assertEqual(list(atlas.diary_visits([row])),['miasto:osm:test:visit:'+REPEAT])
  self.assertEqual(len(atlas.diary_visits([{**row,'data':'2026-12-01'}])),2)
  self.assertEqual(date_label({'kind':'trip','date':'2026-12-16','end':''},{'language':'en'}),'16/12/2026')

 def test_challenge_pins_are_stable_isolated_and_reversible(self):
  identifier=next(iter(catalogue('zamek')))
  rows=[{'kategoria':'zamek','id':identifier},{'kategoria':'morze','id':'sea'},{'kategoria':'wyspa_grecka','id':'island'}]
  first=sync_pins(rows,True);pins=[r for r in first if r['kategoria']=='pinezka']
  self.assertEqual(len(pins),1);self.assertEqual(pins[0]['source_challenge'],'zamek:'+identifier)
  self.assertEqual(len(sync_pins(first,True)),len(first))
  self.assertEqual(sync_pins(rows,False),rows)
  self.assertFalse(any(r['kategoria']=='pinezka' for r in sync_pins([r for r in first if r['kategoria']!='zamek'],True)))
  edited=[{**r,'data':'2026-12-16','opis_dlugi':'My note'} if r['kategoria']=='pinezka' else r for r in first]
  self.assertEqual(next(r for r in sync_pins(edited,True) if r['kategoria']=='pinezka')['opis_dlugi'],'My note')

 def test_repeated_visit_tags_stay_independent_and_trips_inherit_them(self):
  with tempfile.TemporaryDirectory() as directory,patch.object(atlas,'USER_DATA',Path(directory)),patch.object(atlas,'SETTINGS',Path(directory)/'settings.csv'):
   base='panstwo:POL';repeat=base+':visit:'+REPEAT
   rows=[{'kategoria':'panstwo','id':'POL','nazwa':'Polska','data':'2026-12-01','kolejne_wizyty':json.dumps([{'id':REPEAT,'data':'2026-12-16'}])},
         {'kategoria':'wycieczka','id':REPEAT,'nazwa':'Trip','miejsca':json.dumps([repeat])}]
   tag={'id':TAG,'name':'Family','color':'#ff0000'}
   journal_tags.update_tags(directory,{'visit':repeat,'tags':[tag]},atlas.journal_entry_keys(rows))
   app=object.__new__(atlas.App);app.server=SimpleNamespace(countries={},country_codes={},places={});captured=[]
   app.send_data=lambda data,*args:captured.append(json.loads(data))
   app.send_diary(rows);result=captured[-1]
   self.assertEqual(result['visits'][base]['tags'],[])
   self.assertEqual(result['visits'][repeat]['tags'],[tag])
   self.assertEqual(result['trips'][0]['tags'],[tag]);self.assertEqual(result['trips'][0]['own_tags'],[])

 def test_hiding_ancestors_does_not_remove_their_progress(self):
  with tempfile.TemporaryDirectory() as directory,patch.object(atlas,'SETTINGS',Path(directory)/'settings.csv'):
   rows=[{'kategoria':'panstwo','id':'POL','nazwa':'Polska','tryb':'auto'},{'kategoria':'miasto','id':'osm:one','nazwa':'Test','tryb':''}]
   app=object.__new__(atlas.App);app.server=SimpleNamespace(subregion_ids=set(),places={});captured=[]
   app.send_data=lambda data,*args:captured.append(json.loads(data))
   app.send_visits(rows);self.assertEqual([r['id'] for r in captured[-1]],['osm:one'])
   ranges,visibility,layout=atlas.read_settings();layout['hide_auto_marks']='off';atlas.write_settings(ranges,visibility,layout)
   app.send_visits(rows);self.assertEqual(len(captured[-1]),2);self.assertEqual(len(rows),2)

 def test_accommodation_role_round_trips_alongside_existing_roles(self):
  with tempfile.TemporaryDirectory() as directory:
   values={'birth':False,'residence':{'enabled':False,'from':'','to':''},'important':{'enabled':False,'from':'','to':'','reason':''},'lodging':{'enabled':True,'from':'16.12.2026','to':''}}
   personal_places.save(directory,{'kategoria':'miasto','id':'one','nazwa':'Hotel'},values)
   record=personal_places.read(directory)['places']['miasto:one']
   self.assertEqual(record['lodging']['from'],'2026-12-16')
   personal_places.clear_visit_roles(directory,{'miasto:one'})
   self.assertTrue(personal_places.read(directory)['places']['miasto:one']['lodging']['enabled'])
