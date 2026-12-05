import math,unittest
from scripts.prepare_region_holes import remove_unlabeled_round_holes
from src.focus_map import local_features,contains

class RegionHoleTests(unittest.TestCase):
 def test_kyzylorda_no_longer_contains_an_unlabelled_circular_gap(self):
  feature=next(f for f in local_features('rejony.json.gz') if f['properties']['id']=='ne:KAZ-3197')
  self.assertTrue(contains(feature['geometry'],63.38,45.98))
 def test_real_named_enclave_is_preserved_and_unlabelled_round_placeholder_is_removed(self):
  ring=[[math.cos(i*math.tau/64),math.sin(i*math.tau/64)] for i in range(65)]
  def feature(id,rings):return {'properties':{'id':id,'level':'region'},'geometry':{'type':'Polygon','coordinates':rings}}
  outer=[[-5,-5],[5,-5],[5,5],[-5,5],[-5,-5]]
  parent=feature('parent',[outer,ring]);data={'features':[parent,feature('enclave',[ring])]}
  self.assertEqual(remove_unlabeled_round_holes(data),[]);self.assertEqual(len(parent['geometry']['coordinates']),2)
  data['features'].pop();self.assertEqual(remove_unlabeled_round_holes(data),['parent']);self.assertEqual(parent['geometry']['coordinates'],[outer])
