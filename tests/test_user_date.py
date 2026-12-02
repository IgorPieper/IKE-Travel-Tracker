import json
import tempfile
import threading
import unittest
from datetime import date
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from unittest.mock import patch
from src import atlas

class UserDateTests(unittest.TestCase):
    def test_startup_refreshes_only_when_automatic_updates_are_enabled(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(atlas,'SETTINGS',Path(folder)/'settings.csv'):
            layout={**atlas.DEFAULT_LAYOUT,'current_date':'2001-01-01','date_auto_update':'on'}
            atlas.write_settings(atlas.DEFAULT_ZOOMS,atlas.DEFAULT_VISIBILITY,layout)
            self.assertEqual(atlas.refresh_current_date(date(2026,12,2)),'2026-12-02')
            layout=atlas.read_settings()[2];layout['date_auto_update']='off'
            atlas.write_settings(atlas.DEFAULT_ZOOMS,atlas.DEFAULT_VISIBILITY,layout)
            before=atlas.SETTINGS.read_bytes()
            self.assertEqual(atlas.refresh_current_date(date(2027,1,1)),'2026-12-02')
            self.assertEqual(atlas.SETTINGS.read_bytes(),before)

    def test_date_validation_accepts_real_dates_and_rejects_empty_or_invalid_values(self):
        for value in ('0001-01-01','9999-12-31','2024-02-29'):
            self.assertTrue(atlas.valid_layout_value('current_date',value))
        for value in ('',None,'2026-02-29','2026-12-32','2026-1-2','today'):
            self.assertFalse(atlas.valid_layout_value('current_date',value))

    def test_manual_date_requires_pause_and_resuming_returns_to_today(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(atlas,'USER_DATA',Path(folder)),patch.object(atlas,'SETTINGS',Path(folder)/'settings.csv'):
            atlas.write_settings(atlas.DEFAULT_ZOOMS,atlas.DEFAULT_VISIBILITY,{**atlas.DEFAULT_LAYOUT,'current_date':'2001-01-01'})
            with atlas.AtlasServer(('127.0.0.1',0),atlas.App) as server:
                thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
                origin=f'http://127.0.0.1:{server.server_port}'
                def change(values):
                    with urlopen(Request(origin+'/api/ustawienia',json.dumps({'layout':values}).encode(),{'Origin':origin,'Content-Type':'application/json'})) as response:return json.load(response)['layout']
                try:
                    before=atlas.SETTINGS.read_bytes()
                    with self.assertRaises(HTTPError):change({'current_date':'2044-07-10'})
                    self.assertEqual(atlas.SETTINGS.read_bytes(),before)
                    self.assertEqual(change({'date_auto_update':'off'})['current_date'],'2001-01-01')
                    self.assertEqual(change({'current_date':'2044-07-10'})['current_date'],'2044-07-10')
                    self.assertEqual(atlas.refresh_current_date(date(2050,1,1)),'2044-07-10')
                    with urlopen(Request(origin+'/api/odswiez-date',b'{}',{'Origin':origin,'Content-Type':'application/json'})) as response:
                        self.assertEqual(json.load(response)['current_date'],'2044-07-10')
                    self.assertEqual(change({'date_auto_update':'on'})['current_date'],date.today().isoformat())
                finally:server.shutdown();thread.join()
