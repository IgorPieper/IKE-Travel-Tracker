import json
import tempfile
import unittest
from collections import Counter
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from src import atlas


class BuildingsChallengeTests(unittest.TestCase):
    def test_curated_landmarks_have_three_periods_sources_and_valid_points(self):
        features=json.loads(atlas.static_bytes('ikony-architektury.json'))['features']
        self.assertEqual(len(features),66)
        ids={f['properties']['id'] for f in features}
        self.assertEqual(len(ids),66)
        self.assertTrue({'sphinx','stonehenge','louvre','machu-picchu','potala','kailasa','himeji','bagan','shwedagon','big-ben','terracotta-army','moai','bucharest-parliament','budapest-parliament','neuschwanstein','arc-triomphe','brandenburg-gate','malbork','versailles','itsukushima-torii','bran','ksiaz','tower-bridge','sphere','mount-rushmore','las-lajas','sanctuary-truth','wat-rong-khun','statue-unity','milan-cathedral','prambanan'} <= ids)
        self.assertFalse({'casa-batllo','casa-mila','villa-savoye','guggenheim-bilbao','guggenheim-ny','cordoba','atomium','pantheon','hephaestus','karnak','brasilia-cathedral','fallingwater','tikal'} & ids)
        self.assertEqual(Counter(f['properties']['group'] for f in features),{'ancient':13,'historic':38,'modern':15})
        for feature in features:
            p=feature['properties'];lon,lat=feature['geometry']['coordinates']
            self.assertTrue(-180<=lon<=180 and -85<=lat<=85)
            self.assertTrue(p['name'] and p['english'] and p['description'] and p['description_en'])
            self.assertTrue(p['source'].startswith('https://'))
            self.assertEqual(p['group'],'ancient' if p['year']<1000 else 'historic' if p['year']<1900 else 'modern')

    def test_progress_round_trips_and_developer_completion_stays_isolated(self):
        original=[{'kategoria':'panstwo','id':'PL','nazwa':'Polska'}]
        rows,added=atlas.update_developer_challenges(original,'buildings','complete')
        self.assertEqual(added,66)
        restored,removed=atlas.update_developer_challenges(rows,'buildings','reset')
        self.assertEqual(restored,original);self.assertEqual(removed,66)
        sample=[{'kategoria':'budowla','id':'giza','nazwa':'Wielka Piramida w Gizie','lon':'31.1342','lat':'29.9792'}]
        server=SimpleNamespace(places={},countries={})
        for format in ('csv','json'):
            raw,_,_=atlas.export_progress(sample,format,server)
            self.assertEqual(atlas.import_progress(raw.decode('utf-8-sig'),format,server)[0]['id'],'giza')

    def test_cards_and_achievement_use_the_new_catalogue(self):
        summaries=json.loads(atlas.challenge_summaries())
        self.assertEqual(len(summaries['buildings']['data']['features']),66)
        definition=next(d for d in atlas.read_achievements() if d['id']=='buildings')
        self.assertEqual(definition['levels'][0]['target'],66)
        self.assertIn('giza',atlas.challenge_places('budowla'))

    def test_all_illustrations_are_small_offline_assets_from_supplied_sheet(self):
        from PIL import Image
        folder=atlas.ROOT/'data/challenges/building-photos'
        credits=json.loads((folder/'credits.json').read_text(encoding='utf-8'))
        active=set(atlas.challenge_places('budowla'))
        self.assertEqual({item['id'] for item in credits},active)
        total=0
        for item in credits:
            path=folder/(item['id']+'.webp');total+=path.stat().st_size
            self.assertEqual(atlas.ASSETS['/building-photo-'+item['id']+'.webp'][0],path.relative_to(atlas.ROOT).as_posix())
            self.assertEqual(item['source'],'user-provided')
            self.assertIn(item['source_file'],('sheet.webp','great-wall.webp','terracotta-army.webp','sheet-2.webp','sheet-3.webp'))
            if item['id']=='badaling':self.assertEqual(item['source_file'],'great-wall.webp')
            with Image.open(path) as photo:
                self.assertEqual(photo.format,'WEBP');self.assertLessEqual(photo.width,640);self.assertLessEqual(photo.height,480)
        self.assertLess(total,400*1024)

    def test_retired_buildings_remain_importable_without_counting_towards_completion(self):
        self.assertNotIn('villa-savoye',atlas.challenge_places('budowla'))
        self.assertIn('villa-savoye',atlas.challenge_places('budowla',include_retired=True))
