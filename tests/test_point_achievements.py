import json,math,unittest
from src import atlas

class PointAchievementTests(unittest.TestCase):
 def test_new_rules_and_rounded_underground_thresholds(self):
  definitions={d['id']:d for d in atlas.read_achievements()}
  data=json.loads(atlas.static_bytes('underground-wyzwanie.json'))['features']
  for rule,predicate in [('underground-polish-mines',lambda p:p['scope']=='poland' and p['group']=='mine'),('underground-poland',lambda p:p['scope']=='poland'),('underground-world',lambda p:p['scope']=='world')]:
   definition=definitions[rule];self.assertEqual(definition['rule'],rule)
   self.assertEqual(definition['levels'][0]['target'],math.ceil(sum(predicate(f['properties']) for f in data)*.9))
   self.assertFalse(definition['secret'])
  self.assertEqual(definitions['boars']['levels'][0]['target'],5)
  self.assertEqual(definitions['calvary']['levels'][0]['target'],26)
 def test_dwarf_and_eight_thousander_tiers_are_consecutive_and_translated(self):
  definitions={d['id']:d for d in atlas.read_achievements()}
  for key,targets in [('dwarfs',[25,100,250,500,1000,1177]),('mountains-eight-thousand',[1,4,12])]:
   definition=definitions[key];self.assertEqual([level['target'] for level in definition['levels']],targets)
   self.assertFalse(definition['secret'])
   for level in definition['levels']:
    self.assertTrue(all(level['goal']));self.assertTrue(all(level['description']))
