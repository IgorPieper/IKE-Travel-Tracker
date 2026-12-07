import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from src import atlas


class SidebarTileSettingsTests(unittest.TestCase):
    def test_footer_buttons_default_to_visible_and_persist_independently(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(atlas,'SETTINGS',Path(folder)/'settings.csv'):
            ranges,visibility,layout=atlas.read_settings()
            keys=['footer_customize','footer_legend','footer_shortcuts']
            self.assertEqual([layout[key] for key in keys],['on']*3)
            layout['footer_customize']='off';layout['footer_shortcuts']='off'
            atlas.write_settings(ranges,visibility,layout)
            restored=atlas.read_settings()[2]
            self.assertEqual([restored[key] for key in keys],['off','on','off'])

    def test_sidebar_tiles_default_to_visible_and_persist_independently(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(atlas,'SETTINGS',Path(folder)/'settings.csv'):
            ranges,visibility,layout=atlas.read_settings()
            keys=['sidebar_link_apps','sidebar_link_feedback','sidebar_link_support']
            self.assertTrue(all(layout[key]=='on' for key in keys))
            self.assertTrue(all(atlas.valid_layout_value(key,'off') for key in keys))
            layout['sidebar_link_feedback']='off'
            atlas.write_settings(ranges,visibility,layout)
            restored=atlas.read_settings()[2]
            self.assertEqual([restored[key] for key in keys],['on','off','on'])
