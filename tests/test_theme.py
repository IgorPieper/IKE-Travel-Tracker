import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from src import atlas


class ThemeTests(unittest.TestCase):
    def test_accessible_appearance_defaults_validation_and_csv_round_trip(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(atlas,'SETTINGS',Path(folder)/'settings.csv'):
            ranges,visibility,layout=atlas.read_settings()
            self.assertEqual(layout['high_contrast'],'off')
            self.assertEqual(layout['colorblind_mode'],'off')
            self.assertEqual(layout['colorblind_type'],'deuteranopia')
            layout.update(high_contrast='on',colorblind_mode='on',colorblind_type='tritanopia',visited_color='#123456')
            atlas.write_settings(ranges,visibility,layout)
            restored=atlas.read_settings()[2]
            for key in ('high_contrast','colorblind_mode','colorblind_type','visited_color'):
                self.assertEqual(restored[key],layout[key])
            for key in ('high_contrast','colorblind_mode','colorblind_type'):
                self.assertFalse(atlas.valid_layout_value(key,'invalid'))

    def test_theme_defaults_to_dark_and_keeps_an_explicit_light_preference(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(atlas,'SETTINGS',Path(folder)/'settings.csv'):
            ranges,visibility,layout=atlas.read_settings()
            self.assertEqual(layout['dark_mode'],'on')
            self.assertTrue(atlas.valid_layout_value('dark_mode','on'))
            self.assertFalse(atlas.valid_layout_value('dark_mode','invalid'))
            layout['dark_mode']='off';atlas.write_settings(ranges,visibility,layout)
            self.assertEqual(atlas.read_settings()[2]['dark_mode'],'off')

    def test_theme_assets_are_packaged_and_loaded_before_the_maps(self):
        for asset in ('/theme.js','/theme.css'):
            self.assertTrue((atlas.ROOT/atlas.ASSETS[asset][0]).is_file())
        html=(atlas.ROOT/'web/index.html').read_text(encoding='utf-8')
        self.assertLess(html.index('src="./theme.js"'),html.index('src="./mapa.js"'))
        self.assertIn('🌳',html)


if __name__=='__main__':unittest.main()
