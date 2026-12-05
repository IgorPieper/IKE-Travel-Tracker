import io,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from PIL import Image
from src import atlas
from src.journal_export import cover_map

class JournalCoverMapTests(unittest.TestCase):
 def test_export_contains_complete_antarctica_with_white_padding_and_can_hide_it(self):
  antarctica=next(row[0] for row in __import__('json').loads(atlas.static_bytes('mapa.json'))['panstwo'] if row[5]=='AQ')
  model={'country_ids':{antarctica}}
  def coloured_south(data):
   with Image.open(io.BytesIO(data)) as image:
    self.assertEqual(image.size,(1600,780))
    self.assertEqual(image.getpixel((800,779)),(255,255,255))
    colours=image.crop((0,600,1600,780)).getcolors(1600*180)
    return sum(count for count,colour in colours if colour==(150,113,200))
  self.assertGreater(coloured_south(cover_map(model,atlas.country_shapes())),10000)
  self.assertEqual(coloured_south(cover_map({**model,'hide_antarctica':True},atlas.country_shapes())),0)
 def test_setting_is_off_by_default_and_persisted_without_changing_progress(self):
  with tempfile.TemporaryDirectory() as folder,patch.object(atlas,'SETTINGS',Path(folder)/'settings.csv'):
   ranges,visibility,layout=atlas.read_settings();self.assertEqual(layout['hide_antarctica'],'off')
   layout['hide_antarctica']='on';atlas.write_settings(ranges,visibility,layout)
   self.assertEqual(atlas.read_settings()[2]['hide_antarctica'],'on')
