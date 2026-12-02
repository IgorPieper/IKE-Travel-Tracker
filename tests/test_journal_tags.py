import copy
import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from unittest.mock import patch
from src import atlas, journal_tags

A='11111111-1111-4111-8111-111111111111'
B='22222222-2222-4222-8222-222222222222'

class JournalTagTests(unittest.TestCase):
    def test_order_colour_global_edit_and_metadata_isolation(self):
        with tempfile.TemporaryDirectory() as folder:
            marker=Path(folder)/'odwiedzone.csv';marker.write_text('unchanged')
            allowed={'panstwo:POL','pinezka:one','panstwo:POL:visit:again'}
            tags=[{'id':A,'name':'Holiday','color':'#ff0000'},{'id':B,'name':'Summer','color':'#0000ff'}]
            for key in allowed: journal_tags.update_tags(folder,{'visit':key,'tags':tags},allowed)
            self.assertEqual(journal_tags.read_tags(folder)['panstwo:POL'],tags)
            reordered=[tags[1],{**tags[0],'name':'Family holiday','color':'#00ff00'}]
            journal_tags.update_tags(folder,{'visit':'panstwo:POL','tags':reordered},allowed)
            loaded=journal_tags.read_tags(folder)
            self.assertEqual(loaded['panstwo:POL'],reordered)
            self.assertEqual(loaded['pinezka:one'][0]['name'],'Family holiday')
            self.assertEqual(loaded['pinezka:one'][0]['color'],'#00ff00')
            self.assertEqual(marker.read_text(),'unchanged')
            journal_tags.update_tags(folder,{'visit':'panstwo:POL','tags':[]},allowed)
            self.assertNotIn('panstwo:POL',journal_tags.read_tags(folder))
            self.assertEqual(len(journal_tags.read_tags(folder)['pinezka:one']),2)

    def test_invalid_changes_never_overwrite_existing_tags(self):
        with tempfile.TemporaryDirectory() as folder:
            tag={'id':A,'name':'Holiday','color':'#ff0000'}
            allowed={'one'};good={'visit':'one','tags':[tag]}
            journal_tags.update_tags(folder,good,allowed)
            before=(Path(folder)/'journal-tags.csv').read_bytes()
            for change in [dict(good,visit='missing'),dict(good,tags=[tag,tag]),
                           dict(good,tags=[dict(tag,color='url(javascript:alert(1))')]),
                           dict(good,tags=[dict(tag,name='x'*61)]),dict(good,tags=[dict(tag,id='../file')]),
                           dict(good,tags=[dict(tag,name='bad\nname')])]:
                with self.subTest(change=change), self.assertRaises(ValueError): journal_tags.update_tags(folder,change,allowed)
                self.assertEqual((Path(folder)/'journal-tags.csv').read_bytes(),before)

    def test_trips_have_independent_tags_from_their_members(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(atlas,'USER_DATA',Path(folder)),patch.object(atlas,'CSV',Path(folder)/'odwiedzone.csv'):
            trip='33333333-3333-4333-8333-333333333333'
            rows=[{'kategoria':'panstwo','id':'POL','nazwa':'Polska'}, {'kategoria':'wycieczka','id':trip,'nazwa':'Trip','miejsca':'["panstwo:POL"]'}]
            allowed=atlas.journal_entry_keys(rows)
            tag={'id':A,'name':'Family','color':'#123456'}
            journal_tags.update_tags(folder,{'visit':'panstwo:POL','tags':[tag]},allowed)
            self.assertNotIn('wycieczka:'+trip,journal_tags.read_tags(folder))
            journal_tags.update_tags(folder,{'visit':'wycieczka:'+trip,'tags':[tag]},allowed)
            self.assertEqual(len(journal_tags.tag_catalog(folder,allowed)),1)
            self.assertEqual(journal_tags.tag_catalog(folder,allowed)[0]['count'],2)
            journal_tags.remove_tag(folder,A,allowed)
            self.assertEqual(journal_tags.read_tags(folder),{})

    def test_http_tags_round_trip_without_changing_map_visits(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(atlas,'USER_DATA',Path(folder)), patch.object(atlas,'CSV',Path(folder)/'odwiedzone.csv'):
            atlas.write_visits([{'kategoria':'panstwo','id':'POL','nazwa':'Polska','data':'2026-01-01'}])
            before=atlas.CSV.read_bytes()
            with atlas.AtlasServer(('127.0.0.1',0),atlas.App) as server:
                thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
                origin=f'http://127.0.0.1:{server.server_port}'
                body=json.dumps({'visit':'panstwo:POL','tags':[{'id':A,'name':'Holiday','color':'#123456'}]}).encode()
                try:
                    with self.assertRaises(HTTPError):urlopen(Request(origin+'/api/dziennik-tagi',body))
                    with urlopen(Request(origin+'/api/dziennik-tagi',body,{'Origin':origin,'Content-Type':'application/json'})) as response:
                        self.assertEqual(json.load(response)['visits']['panstwo:POL']['tags'][0]['color'],'#123456')
                    with urlopen(origin+'/api/dziennik') as response:
                        self.assertEqual(json.load(response)['visits']['panstwo:POL']['tags'][0]['name'],'Holiday')
                    self.assertEqual(atlas.CSV.read_bytes(),before)
                finally:server.shutdown();thread.join()
