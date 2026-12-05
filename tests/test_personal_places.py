import copy
import json
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from src import atlas,personal_places


def values(birth=False,residence=False,important=False,end=''):
    return {'birth':birth,'residence':{'enabled':residence,'from':'','to':end},
            'important':{'enabled':important,'from':'','to':end,'reason':'Parents live here'}}

class PersonalPlaceTests(unittest.TestCase):
    def test_removing_last_visit_clears_birth_and_residence_but_preserves_important(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(atlas,'CSV',Path(folder)/'odwiedzone.csv'):
            record={field:'' for field in atlas.FIELDS}
            record.update(kategoria='pinezka',id='one',nazwa='One',lon='18',lat='54')
            atlas.write_visits([record])
            personal_places.save(folder,record,values(birth=True,residence=True,important=True,end='2020-12-31'))
            atlas.write_visits([{**record,'tryb':'plan'}])
            self.assertTrue(personal_places.read(folder)['places']['pinezka:one']['residence']['enabled'])
            atlas.write_visits([])
            state=personal_places.read(folder)
            self.assertIsNone(state['birth'])
            self.assertEqual(state['places']['pinezka:one']['residence'],{'enabled':False,'from':'','to':''})
            self.assertEqual(state['places']['pinezka:one']['important'],values(important=True,end='2020-12-31')['important'])

    def test_map_colour_preferences_are_validated_and_saved_locally(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(atlas,'SETTINGS',Path(folder)/'settings.csv'):
            ranges,visibility,layout=atlas.read_settings()
            self.assertEqual(layout['mixed_visits_planned_color'],'off')
            self.assertEqual(layout['visited_color'],'#b695e5')
            self.assertEqual(layout['planned_color'],'#f5c689')
            for key in ('visited_color','planned_color'):
                self.assertTrue(atlas.valid_layout_value(key,'#abcdef'))
                self.assertFalse(atlas.valid_layout_value(key,'invalid'))
                layout[key]='#abcdef'
            for role in ('birth','residence','important','capital'):
                key=role+'_border_color'
                self.assertTrue(atlas.valid_layout_value(key,'#12AbEF'))
                for invalid in ('red','#fff','#12345678',None,42):
                    self.assertFalse(atlas.valid_layout_value(key,invalid))
                layout[key]='#12AbEF'
            layout['mixed_visits_planned_color']='on'
            atlas.write_settings(ranges,visibility,layout)
            saved=atlas.read_settings()[2]
            self.assertEqual(saved['visited_color'],'#abcdef')
            self.assertEqual(saved['planned_color'],'#abcdef')
            self.assertEqual(saved['mixed_visits_planned_color'],'on')
            for role in ('birth','residence','important','capital'):
                self.assertEqual(saved[role+'_border_color'],'#12AbEF')

    def test_birthplace_is_unique_and_locked_until_removed_in_user_settings(self):
        with tempfile.TemporaryDirectory() as folder:
            record={'kategoria':'panstwo','id':'one','nazwa':'One','lon':'18','lat':'54'}
            personal_places.save(folder,record,values(birth=True))
            personal_places.save(folder,record,values())
            self.assertEqual(personal_places.read(folder)['birth']['key'],'panstwo:one')
            before=(Path(folder)/'personal-places.json').read_bytes()
            with self.assertRaises(ValueError):personal_places.save(folder,{**record,'id':'two'},values(birth=True))
            self.assertEqual((Path(folder)/'personal-places.json').read_bytes(),before)
            hidden=personal_places.manage_birth(folder,{'action':'hide-birth','hidden':True})
            self.assertTrue(hidden['birth']['hidden'])
            personal_places.manage_birth(folder,{'action':'remove-birth','confirm':True})
            self.assertIsNone(personal_places.read(folder)['birth'])
            self.assertEqual(personal_places.save(folder,{**record,'id':'two'},values(birth=True))['birth']['key'],'panstwo:two')

    def test_multiple_residences_and_important_places_have_past_flags_and_optional_dates(self):
        with tempfile.TemporaryDirectory() as folder:
            for id in ('one','two'):
                personal_places.save(folder,{'kategoria':'pinezka','id':id,'nazwa':id,'lon':'18','lat':'54'},values(residence=True,important=True,end='2020-12-31'))
            data=personal_places.read(folder)
            features=personal_places.features(data,SimpleNamespace(),'2026-12-02')['features']
            self.assertEqual(len(features),4)
            self.assertEqual({f['properties']['color'] for f in features},{'#2682d9','#26985c'})
            self.assertTrue(all(f['properties']['past'] for f in features))
            self.assertTrue(all(f['geometry']['type']=='Point' for f in features))
            bad=values(residence=True);bad['residence'].update({'from':'2026-01-02','to':'2025-01-01'})
            with self.assertRaises(ValueError):personal_places.save(folder,{'kategoria':'pinezka','id':'one','nazwa':'One'},bad)

    def test_api_flags_do_not_modify_visit_dates_and_require_existing_place(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(atlas,'USER_DATA',Path(folder)),patch.object(atlas,'CSV',Path(folder)/'odwiedzone.csv'),patch.object(atlas,'SETTINGS',Path(folder)/'ustawienia.csv'):
            atlas.write_visits([{'kategoria':'panstwo','id':'one','nazwa':'One','lon':'18','lat':'54','data':'2001-01-01'}]);before=atlas.CSV.read_bytes()
            with atlas.AtlasServer(('127.0.0.1',0),atlas.App) as server:
                thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();origin=f'http://127.0.0.1:{server.server_port}'
                def post(change):
                    with urlopen(Request(origin+'/api/osobiste',json.dumps(change).encode(),{'Origin':origin,'Content-Type':'application/json'})) as response:return json.load(response)
                try:
                    result=post({'action':'save','category':'panstwo','id':'one','values':values(birth=True)})
                    self.assertEqual(result['birth']['key'],'panstwo:one');self.assertEqual(len(result['features']['features']),1)
                    self.assertEqual(atlas.CSV.read_bytes(),before)
                    with self.assertRaises(HTTPError):post({'action':'save','category':'panstwo','id':'missing','values':values()})
                finally:server.shutdown();thread.join()
