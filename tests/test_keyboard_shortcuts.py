import tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from src import atlas

class KeyboardShortcutSettingsTests(unittest.TestCase):
 def test_defaults_validation_and_independent_local_persistence(self):
  with tempfile.TemporaryDirectory() as folder,patch.object(atlas,'SETTINGS',Path(folder)/'settings.csv'):
   ranges,visibility,layout=atlas.read_settings()
   for action,key in atlas.SHORTCUT_DEFAULTS.items():
    self.assertEqual(layout['shortcut_'+action],key)
    self.assertEqual(layout['shortcut_'+action+'_enabled'],'on')
   for key in ('q','0','Escape','F12'):self.assertTrue(atlas.valid_layout_value('shortcut_focus',key))
   for key in ('Ctrl+F','ArrowLeft','<script>','F13',''):self.assertFalse(atlas.valid_layout_value('shortcut_focus',key))
   layout['shortcut_focus']='g';layout['shortcut_close_enabled']='off'
   atlas.write_settings(ranges,visibility,layout);saved=atlas.read_settings()[2]
   self.assertEqual(saved['shortcut_focus'],'g');self.assertEqual(saved['shortcut_close_enabled'],'off');self.assertEqual(saved['shortcut_pin'],'p')
