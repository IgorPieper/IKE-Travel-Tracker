import base64
import io
import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from unittest.mock import patch
from PIL import Image
from src import atlas, photos, journal_tags

TAG='11111111-1111-4111-8111-111111111111'
TRIP='22222222-2222-4222-8222-222222222222'

class DataToolsTests(unittest.TestCase):
    def setUp(self):
        temporary=tempfile.TemporaryDirectory();self.addCleanup(temporary.cleanup);self.root=Path(temporary.name)
        for name,value in [('USER_DATA',self.root),('CSV',self.root/'odwiedzone.csv')]:
            patcher=patch.object(atlas,name,value);patcher.start();self.addCleanup(patcher.stop)
        self.ids=[]
        for color in ('red','blue'):
            output=io.BytesIO();Image.new('RGB',(32,32),color).save(output,'JPEG')
            self.ids.append(photos.store_photo(base64.b64encode(output.getvalue()).decode())['id'])
        self.rows=[{'kategoria':'panstwo','id':country,'nazwa':country,'zdjecia':photos.encoded_refs([{'id':identifier,'caption':'Caption'}])}
                   for country,identifier in zip(('POL','DEU'),self.ids)]
        self.rows.append({'kategoria':'wycieczka','id':TRIP,'nazwa':'Family trip','miejsca':json.dumps(['panstwo:POL','panstwo:DEU'])})
        atlas.write_visits(self.rows)
        metadata={identifier:{'id':identifier,'title':'','taken':'','description':'Caption','tags':json.dumps(['Holiday','Keep'])} for identifier in self.ids}
        photos.write_metadata(metadata)
        allowed=atlas.diary_visits(self.rows)
        for key in allowed:journal_tags.update_tags(self.root,{'visit':key,'tags':[{'id':TAG,'name':'Holiday','color':'#123456'}]},allowed)

    def test_removing_journal_tag_detaches_every_entry_and_preserves_photo_tags(self):
        journal_tags.remove_tag(self.root,TAG,atlas.diary_visits(self.rows))
        self.assertEqual(journal_tags.read_tags(self.root),{})
        self.assertTrue(all('Holiday' in photo['manualTags'] for photo in photos.gallery(self.rows)['photos']))

    def test_gallery_removes_manual_and_trip_tags_globally_without_removing_photos_or_trip(self):
        photos.remove_gallery_tag(self.rows,'manual:holiday')
        self.assertTrue(all(photo['manualTags']==['Keep'] for photo in photos.gallery(self.rows)['photos']))
        photos.remove_gallery_tag(self.rows,'trip:'+TRIP)
        result=photos.gallery(self.rows)['photos']
        self.assertEqual(len(result),2)
        self.assertTrue(all(not any(tag['kind']=='trip' for tag in photo['tags']) for photo in result))
        self.assertTrue(all('trip:'+TRIP in photo['tripIds'] for photo in result))
        self.assertEqual(len(atlas.read_visits()),3)
        self.assertTrue(journal_tags.read_tags(self.root))

    def test_remove_all_photos_clears_references_and_trash_preserves_visits_and_unrelated_files(self):
        folder=photos.photo_dir();trash=folder/'.trash';trash.mkdir()
        photos.photo_path(self.ids[1]).replace(trash/(self.ids[1]+'.jpg'))
        (trash/(self.ids[1]+'.json')).write_text('[]')
        unrelated=folder/'my-notes.txt';unrelated.write_text('keep')
        self.assertEqual(photos.remove_all_photos(self.rows),2)
        self.assertTrue(unrelated.exists());self.assertEqual(list(trash.iterdir()),[])
        self.assertFalse((folder/'opisy.csv').exists())
        rows=atlas.read_visits();self.assertEqual(len(rows),3)
        self.assertTrue(all(not row.get('zdjecia') for row in rows))
        self.assertTrue(journal_tags.read_tags(self.root))

    def test_data_api_requires_confirmation_before_global_removal(self):
        with atlas.AtlasServer(('127.0.0.1',0),atlas.App) as server:
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();origin=f'http://127.0.0.1:{server.server_port}'
            def post(value):
                with urlopen(Request(origin+'/api/dane',json.dumps(value).encode(),{'Origin':origin,'Content-Type':'application/json'})) as response:return json.load(response)
            try:
                with urlopen(origin+'/api/dane') as response: info=json.load(response)
                self.assertEqual(info['photoCount'],2);self.assertEqual(len(info['journalTags']),1)
                with self.assertRaises(HTTPError):post({'action':'remove-photos','confirm':False})
                self.assertEqual(len(photos.gallery(self.rows)['photos']),2)
                self.assertEqual(post({'action':'remove-journal-tag','id':TAG,'confirm':True})['journalTags'],[])
                result=post({'action':'remove-gallery-tag','id':'manual:holiday','confirm':True})
                self.assertFalse(any(tag['id']=='manual:holiday' for tag in result['galleryTags']))
                self.assertEqual(post({'action':'remove-photos','confirm':True})['photoCount'],0)
            finally:server.shutdown();thread.join()
