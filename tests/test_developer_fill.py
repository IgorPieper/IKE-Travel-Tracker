import json
import random
import tempfile
import threading
import unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.request import Request, urlopen

from src import atlas


class DeveloperFillTests(unittest.TestCase):
    def setUp(self):
        self.candidates = [{"kategoria": "panstwo", "id": str(index), "nazwa": f"Country {index}"} for index in range(10)]
        self.today = date(2026, 11, 19)

    def test_capitals_catalogue_excludes_other_cities(self):
        server = SimpleNamespace(static_cities={"not-capital": {"properties": {"division_id": "not-capital"}}},
                                 country_codes={"PL":"poland"})
        candidates = atlas.developer_candidates(server, "capital-cities")
        ids = {item['id'] for item in candidates}
        self.assertIn('prg:146501_1', ids)
        self.assertNotIn('not-capital', ids)
        # Warsaw's older point ID is represented by its precise outline.
        self.assertNotIn('1159151299', ids)
        self.assertGreater(len(candidates), 190)
        self.assertTrue(all(item['kategoria'] == 'miasto' for item in candidates))

    def fill(self, rows, percentage, status):
        return atlas.fill_map_progress(rows, self.candidates, percentage, status,
                                       today=self.today, rng=random.Random(3))

    def assert_calendar(self, rows):
        intervals=sorted((date.fromisoformat(v['data']),date.fromisoformat(v.get('data_konca') or v['data']))
                         for v in atlas.diary_visits(rows,include_planned=True).values() if v.get('data'))
        for previous,current in zip(intervals,intervals[1:]):self.assertLess(previous[1],current[0])

    def test_each_click_fills_a_percentage_of_the_remaining_empty_pool(self):
        rows=[]
        for pool,target in [(10,2),(8,2),(6,2),(4,1)]:
            rows,result=self.fill(rows,20,'visited')
            self.assertEqual((result['pool'],result['target'],result['added']),(pool,target,target))
        self.assertEqual(len(rows),7)
        self.assert_calendar(rows)

    def test_defaults_use_thirty_years_back_and_departures_are_one_to_seven_days_later(self):
        for status in ('visited','planned'):
            rows,result=self.fill([],100,status)
            self.assertEqual(result['added'],10)
            for row in rows:
                arrival=date.fromisoformat(row['data']);departure=date.fromisoformat(row['data_konca'])
                self.assertLessEqual(self.today.replace(year=1996),arrival)
                self.assertLessEqual(arrival,self.today)
                self.assertLessEqual(1,(departure-arrival).days);self.assertLessEqual((departure-arrival).days,7)
                self.assertEqual(row['tryb'],'plan' if status=='planned' else '')
            self.assert_calendar(rows)

    def test_existing_statuses_and_details_are_not_overwritten_without_repeats(self):
        existing=[{**place,'data':'2000-01-01','ocena':'9.5','notatka':'Keep this','tryb':'plan' if i%2 else ''} for i,place in enumerate(self.candidates[:5])]
        updated,result=self.fill(existing,20,'planned')
        self.assertEqual((result['pool'],result['added']),(5,1))
        self.assertEqual(updated[:5],existing)
        self.assertEqual(self.fill(updated,100,'planned')[1]['added'],4)

    def test_custom_arrival_and_stay_ranges_do_not_overlap_existing_places_pins_or_repeat_visits(self):
        existing=[{**self.candidates[0],'data':'2020-07-07','data_konca':'2020-07-10'},
                  {'kategoria':'pinezka','id':'pin','nazwa':'Pin','data':'2020-07-14','data_konca':'2020-07-15',
                   'kolejne_wizyty':json.dumps([{'id':'12345678-1234-4234-8234-123456789012','data':'2020-07-20','data_konca':'2020-07-22','tryb':'plan'}])}]
        updated,result=atlas.fill_map_progress(existing,self.candidates,100,'visited',arrival_from='2020-07-01',arrival_until='2020-07-31',stay_min=2,stay_max=4,rng=random.Random(3))
        self.assertGreater(result['added'],0);self.assert_calendar(updated)
        for row in updated[len(existing):]:
            self.assertTrue('2020-07-01'<=row['data']<='2020-07-31')
            self.assertTrue(2<=(date.fromisoformat(row['data_konca'])-date.fromisoformat(row['data'])).days<=4)

    def test_departure_can_fall_after_the_arrival_range_and_calendar_shortage_is_reported(self):
        rows,result=atlas.fill_map_progress([],self.candidates,100,'visited',arrival_from='2020-01-01',arrival_until='2020-01-01',stay_min=7,stay_max=7,rng=random.Random(1))
        self.assertEqual(result['added'],1);self.assertTrue(result['dates_exhausted']);self.assertEqual(result['missing_dates'],9)
        self.assertEqual((rows[0]['data'],rows[0]['data_konca']),('2020-01-01','2020-01-08'))
        again,next_result=atlas.fill_map_progress(rows,self.candidates,100,'visited',arrival_from='2020-01-01',arrival_until='2020-01-01')
        self.assertEqual(again,rows);self.assertEqual(next_result['added'],0);self.assertTrue(next_result['dates_exhausted'])

    def test_repeats_draw_from_all_places_and_preserve_existing_visits(self):
        existing=[{**p,'data':'2000-01-01','notatka':'Preserve'} for p in self.candidates]
        updated,result=atlas.fill_map_progress(existing,self.candidates,20,'planned',today=self.today,rng=random.Random(3),allow_repeats=True)
        self.assertEqual((result['pool'],result['added'],result['repeat_visits']),(10,2,2))
        self.assertEqual(len(updated),10)
        for row in updated:
            self.assertEqual(row['data'],'2000-01-01');self.assertEqual(row['notatka'],'Preserve');self.assertNotEqual(row.get('tryb'),'plan')
        plans=[v for v in atlas.diary_visits(updated,include_planned=True).values() if v.get('tryb')=='plan']
        self.assertEqual(len(plans),2)
        self.assertEqual(len(atlas.diary_visits(updated)),10)
        again,result=atlas.fill_map_progress(updated,self.candidates,20,'planned',today=self.today,rng=random.Random(3),allow_repeats=True)
        self.assertEqual(result['added'],2)
        self.assertEqual(sum(len(atlas.additional_visits(r)) for r in again),4)

    def test_a_real_visit_is_primary_and_previous_plan_and_trip_membership_are_preserved(self):
        old={**self.candidates[0],'tryb':'plan','data':'2030-01-01','data_konca':'2030-01-07','notatka':'Keep this'}
        trip={'kategoria':'wycieczka','id':'trip','nazwa':'Trip','miejsca':json.dumps(['panstwo:0'])}
        rows,result=atlas.fill_map_progress([old,trip],self.candidates[:1],100,'visited',today=self.today,allow_repeats=True,rng=random.Random(3))
        self.assertEqual(rows[0]['tryb'],'');self.assertEqual(rows[0]['notatka'],'Keep this')
        plan=atlas.additional_visits(rows[0])[0]
        self.assertEqual((plan['data'],plan['data_konca'],plan['tryb']),('2030-01-01','2030-01-07','plan'))
        self.assertEqual(atlas.trip_members(rows[1]),['panstwo:0:visit:'+plan['id']])
        self.assertEqual(result['moved_visits'],{'panstwo:0':'panstwo:0:visit:'+plan['id']})

    def test_invalid_ranges_and_parameters_are_rejected(self):
        for options in [dict(arrival_from='2026-01-02',arrival_until='2026-01-01'),dict(stay_min=0),dict(stay_min=4,stay_max=3),dict(stay_max=True),dict(allow_repeats='yes'),dict(arrival_from='not-a-date')]:
            with self.subTest(options=options),self.assertRaises((ValueError,TypeError)):
                atlas.fill_map_progress([],self.candidates,20,'visited',**options)
        self.assertEqual(self.fill([],0,'visited')[1]['added'],0)

    def test_leap_day_defaults_and_end_of_calendar_do_not_overflow(self):
        from src.developer_fill import default_dates
        self.assertEqual(default_dates(date(2024,2,29)),(date(1994,2,28),date(2024,2,29)))
        rows,result=atlas.fill_map_progress([],self.candidates,100,'visited',arrival_from='9999-12-31',arrival_until='9999-12-31')
        self.assertEqual(rows,[]);self.assertTrue(result['dates_exhausted'])

    def test_undated_plan_survives_promotion_and_repeat_modes_round_trip(self):
        old={**self.candidates[0],'tryb':'plan','data':''}
        rows,result=atlas.fill_map_progress([old],self.candidates[:1],100,'visited',allow_repeats=True)
        visits=atlas.additional_visits(rows[0])
        self.assertEqual((visits[0]['data'],visits[0]['tryb']),('','plan'))
        details=atlas.visit_details({'kolejne_wizyty':visits})
        self.assertEqual(json.loads(details['kolejne_wizyty']),visits)
        self.assertEqual(len(atlas.diary_visits(rows)),1)
        self.assertEqual(len(atlas.diary_visits(rows,include_planned=True)),2)

    def test_endpoint_preserves_old_plan_tags_and_trip_when_a_visit_becomes_primary(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(atlas,'CSV',Path(folder)/'progress.csv'), patch.object(atlas,'SETTINGS',Path(folder)/'settings.csv'), patch.object(atlas,'USER_DATA',Path(folder)):
            place=self.candidates[0]
            atlas.write_visits([{**place,'tryb':'plan','data':'2030-01-01'},
                {'kategoria':'wycieczka','id':'trip','nazwa':'Old trip','miejsca':json.dumps(['panstwo:0'])}])
            tag={'id':'11111111-1111-4111-8111-111111111111','name':'Old plan','color':''}
            atlas.journal_tags.write_tags(Path(folder),{'panstwo:0':[tag]})
            ranges,visibility,layout=atlas.read_settings();layout['developer_panel']='on'
            atlas.write_settings(ranges,visibility,layout)
            with atlas.AtlasServer(('127.0.0.1',0),atlas.App) as server:
                server.places={('panstwo','0'):place};server.continents_by_country={};server.continent_territories={}
                thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
                address=f'http://127.0.0.1:{server.server_port}'
                try:
                    payload={'preset':'countries','percentage':100,'status':'visited','allow_repeats':True,
                        'arrival_from':'2020-07-07','arrival_until':'2020-07-07','stay_min':3,'stay_max':3}
                    req=Request(address+'/api/developer/fill-map',data=json.dumps(payload).encode(),headers={'Origin':address,'Content-Type':'application/json'})
                    with urlopen(req) as response:self.assertEqual(json.load(response)['repeat_visits'],1)
                    saved=atlas.read_visits();visit=saved[0];plan=atlas.additional_visits(visit)[0]
                    self.assertEqual((visit['tryb'],visit['data'],visit['data_konca']),('','2020-07-07','2020-07-10'))
                    plan_key='panstwo:0:visit:'+plan['id']
                    self.assertEqual(atlas.trip_members(saved[1]),[plan_key])
                    self.assertEqual(atlas.journal_tags.read_tags(Path(folder)),{plan_key:[tag]})
                    self.assertEqual(len(atlas.diary_visits(saved)),1)
                finally:server.shutdown();thread.join()

    def test_suppressed_places_are_empty_and_unrelated_presets_do_not_count(self):
        rows=[{**self.candidates[0],'tryb':atlas.SKIP_LINKED},{'kategoria':'miasto','id':'0','nazwa':'Unrelated','tryb':'plan'}]
        updated,result=self.fill(rows,100,'planned')
        self.assertEqual((result['pool'],result['added']),(10,10));self.assertEqual(len(updated),11)
        self.assertFalse(any(row.get('tryb')==atlas.SKIP_LINKED for row in updated))

    def test_endpoint_writes_plans_without_overwriting_visits(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(atlas, "CSV", Path(folder)/"progress.csv"), patch.object(atlas, "SETTINGS", Path(folder)/"settings.csv"), patch.object(atlas,"USER_DATA",Path(folder)):
            existing = [{**place, "data": "2020-01-01"} for place in self.candidates[:5]]
            atlas.write_visits(existing)
            ranges, visibility, layout = atlas.read_settings()
            layout["developer_panel"] = "on"
            layout["date_auto_update"]="off";layout["current_date"]="2010-02-28"
            atlas.write_settings(ranges, visibility, layout)
            with atlas.AtlasServer(("127.0.0.1", 0), atlas.App) as server:
                server.places = {(place["kategoria"], place["id"]): place for place in self.candidates}
                server.continents_by_country, server.continent_territories = {}, {}
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                address = f"http://127.0.0.1:{server.server_port}"
                try:
                    data = json.dumps({"preset": "countries", "percentage": 50, "status": "planned"}).encode()
                    request = Request(address+"/api/developer/fill-map", data=data,
                                      headers={"Origin": address, "Content-Type": "application/json"})
                    with urlopen(request) as response:
                        self.assertEqual(json.load(response)["added"], 3)
                    saved = atlas.read_visits()
                    self.assertEqual(sum(row["tryb"] == "plan" for row in saved), 3)
                    self.assertEqual(sum(row["tryb"] != "plan" for row in saved), 5)
                    self.assertEqual([row["data"] for row in saved[:5]], ["2020-01-01"] * 5)
                    self.assertTrue(all("1980-02-28"<=row["data"]<="2010-02-28" for row in saved[5:]))
                finally:
                    server.shutdown()
                    thread.join()


if __name__ == "__main__":
    unittest.main()
