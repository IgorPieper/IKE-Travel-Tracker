import json,tempfile,threading,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.request import Request,urlopen
from src import atlas

class LinkedParentRenewalTests(unittest.TestCase):
 def setUp(self):
  self.country={'kategoria':'panstwo','id':'pl','nazwa':'Polska'}
  self.continent={'kategoria':'kontynent','id':'eu','nazwa':'Europa'}
  self.region={'kategoria':'rejon','id':'pomorze','nazwa':'Pomorskie','panstwo_id':'pl'}
  self.county={**self.region,'id':'wejherowski','nazwa':'Powiat wejherowski'}
  self.city={'kategoria':'miasto','id':'wejherowo','nazwa':'Wejherowo','panstwo_id':'pl'}
  self.server=SimpleNamespace(places={(r['kategoria'],r['id']):r for r in [self.country,self.continent,self.region,self.county,self.city]},
   countries={'pl':self.country},country_codes={'PL':'pl'},city_codes={},continents_by_country={'pl':'eu'},continent_territories={},
   region_parents={'wejherowski':'pomorze'},region_shapes={})
  self.hidden={**self.country,'tryb':atlas.SKIP_LINKED}
 def test_new_visit_renews_only_its_suppressed_ancestors(self):
  for place in [self.region,self.county,self.city]:
   with self.subTest(place=place['id']):
    unrelated={'kategoria':'panstwo','id':'other','tryb':atlas.SKIP_LINKED}
    rows=[{**place,'tryb':'','notatka':'Keep me'},self.hidden,unrelated]
    result=atlas.add_linked_visits(rows,self.server,renew_from=(place['kategoria'],place['id']))
    by_key={(r['kategoria'],r['id']):r for r in result}
    self.assertEqual(by_key['panstwo','pl']['tryb'],'auto')
    self.assertEqual(by_key['panstwo','other']['tryb'],atlas.SKIP_LINKED)
    self.assertEqual(by_key[place['kategoria'],place['id']]['notatka'],'Keep me')
    self.assertEqual(len(result),len(by_key))
    self.assertEqual(atlas.add_linked_visits(result,self.server),result)
 def test_loading_or_planning_does_not_cancel_explicit_removal(self):
  rows=[{**self.region,'tryb':''},self.hidden]
  self.assertIn(self.hidden,atlas.add_linked_visits(rows,self.server))
  result=atlas.add_linked_visits([{**self.region,'tryb':'plan'},self.hidden],self.server,renew_from=('rejon','pomorze'))
  self.assertIn(self.hidden,result)
 def test_reselecting_auto_region_makes_it_explicit_and_renews_country(self):
  result=atlas.add_linked_visits([{**self.region,'tryb':'auto'},self.hidden],self.server,renew_from=('rejon','pomorze'))
  self.assertEqual(next(r for r in result if r['id']=='pomorze')['tryb'],'')
  self.assertEqual(next(r for r in result if r['id']=='pl')['tryb'],'auto')
 def test_http_create_only_restores_parent_and_persists_it(self):
  with tempfile.TemporaryDirectory() as folder, patch.object(atlas, 'CSV', Path(folder) / 'visits.csv'), patch.object(atlas, 'SETTINGS', Path(folder) / 'settings.csv'), patch.dict(atlas.DEFAULT_LAYOUT, hide_auto_marks='off'):
   atlas.write_visits([{**self.region,'tryb':'auto'},self.hidden])
   with atlas.AtlasServer(('127.0.0.1',0),atlas.App) as server:
    server.__dict__.update(self.server.__dict__)
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    address=f'http://127.0.0.1:{server.server_port}'
    try:
     request=Request(address+'/api/odwiedzone',data=json.dumps({'kategoria':'rejon','id':'pomorze','odwiedzone':True,'tylko_nowe':True}).encode(),headers={'Origin':address,'Content-Type':'application/json'})
     with urlopen(request) as response:result=json.load(response)
     self.assertEqual(next(r for r in result if r['id']=='pl')['tryb'],'auto')
     saved=atlas.read_visits()
     self.assertEqual(next(r for r in saved if r['id']=='pl')['tryb'],'auto')
     self.assertFalse(any(r['tryb']==atlas.SKIP_LINKED for r in saved))
    finally:server.shutdown();thread.join()
if __name__=='__main__':unittest.main()
