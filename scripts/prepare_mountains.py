"""Build the small, offline summit catalogue used by the mountain challenge.

This is a curated list, not a complete gazetteer or a live access advisory.
Coordinates identify summits; route access and summit heights can differ by source.
"""
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
FEATURES=[]

def add(group,scope,rows):
    for identifier,name,english,height,lon,lat,description,description_en in rows:
        FEATURES.append({'type':'Feature','properties':{'id':identifier,'name':name,'english':english,
            'group':group,'scope':scope,'height':height,'description':description,'description_en':description_en},
            'geometry':{'type':'Point','coordinates':[lon,lat]}})

add('eight_thousand','world',[
 ('everest','Mount Everest','Mount Everest',8849,86.9250,27.9881,'Nepal / Chiny. Najwyższy szczyt Ziemi. Wejście od strony Nepalu wymaga pozwolenia.','Nepal / China. Earth’s highest summit. A Nepal-side ascent requires an expedition permit.'),
 ('k2','K2','K2',8611,76.5133,35.8808,'Pakistan / Chiny. Karakorum; techniczna wyprawa za pozwoleniem od strony Pakistanu.','Pakistan / China. Karakoram; a technical expedition requiring a Pakistan-side permit.'),
 ('kangchenjunga','Kanczendzonga','Kangchenjunga',8586,88.1475,27.7025,'Nepal / Indie. Wyprawy od strony Nepalu; strona indyjska jest zamknięta dla wspinaczki.','Nepal / India. Expeditions approach from Nepal; climbing from India is prohibited.'),
 ('lhotse','Lhotse','Lhotse',8516,86.9330,27.9617,'Nepal / Chiny. Sąsiad Everestu; wyprawa od strony Nepalu za pozwoleniem.','Nepal / China. Everest’s neighbour; Nepal-side expeditions require a permit.'),
 ('makalu','Makalu','Makalu',8485,87.0883,27.8897,'Nepal / Chiny. Wyraźna piramida Himalajów; pozwolenie na wyprawę z Nepalu.','Nepal / China. A distinctive Himalayan pyramid; permit required for expeditions from Nepal.'),
 ('dhaulagiri','Dhaulagiri I','Dhaulagiri I',8167,83.4875,28.6967,'Nepal. Samotny masyw nad doliną Kali Gandaki; wymagane pozwolenie.','Nepal. A great massif above the Kali Gandaki valley; expedition permit required.'),
 ('manaslu','Manaslu','Manaslu',8163,84.5617,28.5500,'Nepal. Popularny cel wypraw jesiennych; wymagane pozwolenie.','Nepal. A popular autumn expedition objective; permit required.'),
 ('nanga-parbat','Nanga Parbat','Nanga Parbat',8126,74.5892,35.2378,'Pakistan. Zachodni kraniec Himalajów; wyprawa za pozwoleniem.','Pakistan. The western Himalaya; expedition permit required.'),
 ('annapurna','Annapurna I','Annapurna I',8091,83.8203,28.5958,'Nepal. Rozległy masyw Himalajów; wymagane pozwolenie wyprawowe.','Nepal. A vast Himalayan massif; expedition permit required.'),
 ('gasherbrum-i','Gaszerbrum I','Gasherbrum I',8080,76.6961,35.7247,'Pakistan / Chiny. Karakorum, Hidden Peak; wejście z Pakistanu za pozwoleniem.','Pakistan / China. The Karakoram’s Hidden Peak; Pakistan-side permit required.'),
 ('broad-peak','Broad Peak','Broad Peak',8051,76.5650,35.8117,'Pakistan / Chiny. Długa grań w sąsiedztwie K2; pozwolenie od strony Pakistanu.','Pakistan / China. A long summit ridge near K2; Pakistan-side permit required.'),
 ('gasherbrum-ii','Gaszerbrum II','Gasherbrum II',8035,76.6533,35.7583,'Pakistan / Chiny. Ośmiotysięcznik Karakorum; pozwolenie od strony Pakistanu.','Pakistan / China. A Karakoram eight-thousander; Pakistan-side permit required.'),
])
add('training','world',[
 ('mont-blanc','Mont Blanc','Mont Blanc',4806,6.8650,45.8326,'Alpy. Aklimatyzacja i długi wysiłek na lodowcu; wymagane doświadczenie alpinistyczne.','Alps. Acclimatisation and long glacier ascents; mountaineering experience required.'),
 ('gran-paradiso','Gran Paradiso','Gran Paradiso',4061,7.2736,45.5181,'Włochy. Klasyczny cel szkolenia lodowcowego i pierwszych wejść na czterotysięcznik.','Italy. A classic glacier-training objective and first Alpine four-thousander.'),
 ('breithorn','Breithorn Zachodni','Breithorn (western summit)',4164,7.7472,45.9408,'Alpy. Nauka poruszania się w zespole linowym na lodowcu; szczeliny wymagają umiejętności.','Alps. Roped glacier travel practice; crevasses require appropriate skills.'),
 ('allalinhorn','Allalinhorn','Allalinhorn',4027,7.8947,46.0461,'Szwajcaria. Lodowcowy czterotysięcznik wykorzystywany podczas szkoleń alpejskich.','Switzerland. A glaciated four-thousander used for Alpine training.'),
 ('grossglockner','Grossglockner','Grossglockner',3798,12.6939,47.0742,'Austria. Lodowiec i eksponowana grań; ćwiczenie łączenia technik alpejskich.','Austria. Glacier travel and an exposed ridge combine several Alpine skills.'),
 ('rainier','Mount Rainier','Mount Rainier',4392,-121.7603,46.8523,'USA. Silnie zlodowacony wulkan; szkolenia linowe, lodowcowe i wysokościowe.','USA. A heavily glaciated volcano used for rope, glacier and altitude training.'),
 ('baker','Mount Baker','Mount Baker',3286,-121.8144,48.7767,'USA. Popularny teren kursów ratownictwa szczelinowego i turystyki lodowcowej.','USA. A popular setting for crevasse-rescue courses and glacier travel.'),
 ('mera','Mera Peak','Mera Peak',6476,86.9247,27.7092,'Nepal. Długi wysiłek wysokościowy i lodowiec; wymagane pozwolenie na szczyt.','Nepal. Altitude endurance and glacier travel; peak permit required.'),
 ('island-peak','Island Peak / Imja Tse','Island Peak / Imja Tse',6189,86.9375,27.9211,'Nepal. Lodowiec i strome odcinki z poręczówkami; trening wyprawowy, nie zwykły trekking.','Nepal. Glacier travel and steep fixed-rope sections; expedition practice, not an ordinary trek.'),
 ('lobuche-east','Lobuche East','Lobuche East',6119,86.7892,27.9589,'Nepal. Techniczny szczyt treningowy nad Khumbu; wymagane pozwolenie.','Nepal. A technical training peak above the Khumbu; permit required.'),
])
add('scenic','world',[
 ('fuji','Fudżi','Mount Fuji',3776,138.7274,35.3606,'Japonia. Wulkan i wschód słońca ponad chmurami; wejście w oficjalnym sezonie.','Japan. A volcano and sunrise above the clouds; climb during the official season.'),
 ('kilimanjaro','Kilimandżaro — Uhuru Peak','Kilimanjaro — Uhuru Peak',5895,37.3556,-3.0674,'Tanzania. Najwyższy punkt Afryki i zmieniające się piętra roślinności.','Tanzania. Africa’s highest point, with contrasting vegetation zones along the ascent.'),
 ('teide','Teide','Teide',3715,-16.6425,28.2723,'Teneryfa. Wulkaniczny krajobraz nad oceanem; na szczyt wymagane pozwolenie.','Tenerife. Volcanic scenery above the ocean; a summit permit is required.'),
 ('pico','Pico','Pico',2351,-28.3992,38.4689,'Azory. Wulkan wyrastający z Atlantyku; wejście podlega rejestracji i limitom.','Azores. A volcano rising from the Atlantic; registration and visitor limits apply.'),
 ('acatenango','Acatenango','Acatenango',3976,-90.8757,14.5017,'Gwatemala. Widok na sąsiedni, aktywny wulkan Fuego; respektuj strefy zamknięte.','Guatemala. Views towards active Fuego; respect closed volcanic exclusion zones.'),
 ('rinjani','Rinjani','Mount Rinjani',3726,116.4572,-8.4113,'Indonezja. Kaldera i jezioro Segara Anak; szlaki zamykane sezonowo.','Indonesia. A caldera and Lake Segara Anak; seasonal trail closures apply.'),
 ('kinabalu','Kinabalu — Low’s Peak','Kinabalu — Low’s Peak',4095,116.5589,6.0753,'Malezja. Granitowy szczyt Borneo; wejście z przewodnikiem i pozwoleniem.','Malaysia. Borneo’s granite summit; a guide and climbing permit are required.'),
 ('toubkal','Dżabal Tubkal','Jbel Toubkal',4167,-7.9189,31.0597,'Maroko. Najwyższy szczyt Atlasu i rozległe panoramy Afryki Północnej.','Morocco. The Atlas Mountains’ highest summit and wide North African panoramas.'),
 ('olympus','Olimp — Mytikas','Mount Olympus — Mytikas',2918,22.3586,40.0856,'Grecja. Mitologiczna siedziba bogów; finałowa grań wymaga wspinania w eksponowanym terenie.','Greece. The mythological home of the gods; the final ridge involves exposed scrambling.'),
 ('triglav','Triglav','Triglav',2864,13.8367,46.3783,'Słowenia. Symbol kraju i panorama Alp Julijskich; eksponowana droga z ubezpieczeniami.','Slovenia. A national symbol and Julian Alps panorama; the route has exposed protected sections.'),
 ('ben-nevis','Ben Nevis','Ben Nevis',1345,-5.0036,56.7969,'Szkocja. Najwyższy szczyt Wielkiej Brytanii; górski krajobraz ponad Fort William.','Scotland. Britain’s highest summit, above the Highland town of Fort William.'),
 ('snowdon','Yr Wyddfa / Snowdon','Yr Wyddfa / Snowdon',1085,-4.0763,53.0685,'Walia. Jeziora i granie Parku Narodowego Eryri.','Wales. Lakes and ridges in Eryri National Park.'),
 ('galdhopiggen','Galdhøpiggen','Galdhøpiggen',2469,8.3125,61.6364,'Norwegia. Najwyższy szczyt Skandynawii; trasa przez lodowiec wymaga zespołu i umiejętności.','Norway. Scandinavia’s highest summit; glacier routes require a suitably skilled rope team.'),
 ('zugspitze','Zugspitze','Zugspitze',2962,10.9853,47.4211,'Niemcy. Najwyższy szczyt kraju i panorama Alp; wybierz trasę odpowiednią do umiejętności.','Germany. The country’s highest summit and Alpine panoramas; choose a route suited to your skills.'),
 ('piz-boe','Piz Boè','Piz Boè',3152,11.8281,46.5086,'Włochy. Skalny płaskowyż masywu Sella i widoki na Dolomity.','Italy. The rocky Sella plateau and wide views over the Dolomites.'),
 ('aconcagua','Aconcagua','Aconcagua',6961,-70.0112,-32.6532,'Argentyna. Najwyższy szczyt Ameryk; wyprawa wysokościowa za pozwoleniem.','Argentina. The Americas’ highest summit; a high-altitude expedition requiring a permit.'),
 ('kosciuszko','Góra Kościuszki','Mount Kosciuszko',2228,148.2633,-36.4558,'Australia. Najwyższy szczyt kontynentalnej Australii i alpejskie łąki.','Australia. Mainland Australia’s highest summit and alpine meadows.'),
 ('table-mountain','Góra Stołowa','Table Mountain',1085,18.4254,-33.9628,'RPA. Skalny płaskowyż i widok na Kapsztad oraz Atlantyk.','South Africa. A rocky plateau overlooking Cape Town and the Atlantic.'),
 ('roys-peak','Roys Peak','Roys Peak',1578,169.0428,-44.6982,'Nowa Zelandia. Panorama jeziora Wānaka; szlak ma sezonowe zamknięcie na czas wykotów.','New Zealand. Lake Wānaka panoramas; the track closes seasonally during lambing.'),
 ('haleakala','Haleakalā — Puʻu ʻUlaʻula','Haleakalā — Puʻu ʻUlaʻula',3055,-156.2533,20.7097,'Hawaje. Wulkaniczny krajobraz Maui; wjazd na wschód słońca wymaga rezerwacji.','Hawaiʻi. Maui’s volcanic landscape; sunrise vehicle access requires a reservation.'),
])

# The traditional 28-peak KGP list is retained; heights reflect modern rounded
# measurements rather than using the list to claim geographic primacy.
KGP=[
 ('lysica','Łysica',614,20.8964,50.8908,'Góry Świętokrzyskie'),
 ('sleza','Ślęża',718,16.7086,50.8644,'Masyw Ślęży'),
 ('skopiec','Skopiec',724,15.8844,50.9433,'Góry Kaczawskie'),
 ('klodzka-gora','Kłodzka Góra',765,16.7553,50.4506,'Góry Bardzkie'),
 ('chelmiec','Chełmiec',851,16.2119,50.7797,'Góry Wałbrzyskie'),
 ('biskupia-kopa','Biskupia Kopa',890,17.4283,50.2569,'Góry Opawskie'),
 ('lubomir','Lubomir',904,20.0592,49.7661,'Beskid Makowski — wykaz KGP'),
 ('szczeliniec','Szczeliniec Wielki',919,16.3403,50.4847,'Góry Stołowe'),
 ('czupel','Czupel',930,19.1606,49.7678,'Beskid Mały'),
 ('waligora','Waligóra',936,16.2786,50.6861,'Góry Kamienne'),
 ('skalnik','Skalnik',945,15.9006,50.8086,'Rudawy Janowickie'),
 ('jagodna','Jagodna',977,16.5647,50.2522,'Góry Bystrzyckie'),
 ('kowadlo','Kowadło',989,17.0133,50.2644,'Góry Złote'),
 ('lackowa','Lackowa',997,21.0953,49.4256,'Beskid Niski'),
 ('wielka-sowa','Wielka Sowa',1015,16.4858,50.6803,'Góry Sowie'),
 ('wysoka','Wysoka / Wysokie Skałki',1050,20.5556,49.3803,'Pieniny'),
 ('orlica','Orlica',1084,16.3606,50.3536,'Góry Orlickie'),
 ('rudawiec','Rudawiec',1106,16.9761,50.2444,'Góry Bialskie'),
 ('wysoka-kopa','Wysoka Kopa',1126,15.4192,50.8503,'Góry Izerskie'),
 ('mogielica','Mogielica',1171,20.2761,49.6556,'Beskid Wyspowy'),
 ('skrzyczne','Skrzyczne',1257,19.0306,49.6842,'Beskid Śląski'),
 ('radziejowa','Radziejowa',1266,20.6039,49.4483,'Beskid Sądecki'),
 ('turbacz','Turbacz',1310,20.1119,49.5433,'Gorce'),
 ('tarnica','Tarnica',1346,22.7267,49.0747,'Bieszczady'),
 ('snieznik','Śnieżnik',1425,16.8475,50.2072,'Masyw Śnieżnika'),
 ('sniezka','Śnieżka',1603,15.7397,50.7358,'Karkonosze'),
 ('babia-gora','Babia Góra — Diablak',1725,19.5294,49.5731,'Beskid Żywiecki'),
 ('rysy','Rysy — polski wierzchołek',2499,20.0881,49.1794,'Tatry'),
]
for identifier,name,height,lon,lat,range_name in KGP:
    note=' Punkt KGP zaliczaj z legalnego szlaku; nie wchodź na zamknięty wierzchołek.' if identifier=='wysoka-kopa' else ''
    add('polish_peak','poland',[(identifier,name,name,height,lon,lat,
        range_name+'. Szczyt z tradycyjnej listy Korony Gór Polski.'+note,
        range_name+'. On the traditional Crown of Polish Mountains list.'+(' Use the approved trail checkpoint; do not enter the closed summit area.' if note else ''))])
add('polish_peak','poland',[
 ('giewont','Giewont','Giewont',1894,19.9344,49.2514,'Tatry. Charakterystyczny masyw z krzyżem; końcowy odcinek z łańcuchami.','Tatras. A distinctive cross-topped summit with chains on the final section.'),
 ('kasprowy','Kasprowy Wierch','Kasprowy Wierch',1987,19.9817,49.2317,'Tatry. Panorama Tatr Zachodnich i Wysokich.','Tatras. Panoramas of the Western and High Tatras.'),
 ('koscielec','Kościelec','Kościelec',2155,20.0144,49.2253,'Tatry. Granitowa piramida nad Czarnym Stawem Gąsienicowym; trudny szlak skalny.','Tatras. A granite pyramid above Czarny Staw Gąsienicowy; a demanding rocky trail.'),
 ('kozi-wierch','Kozi Wierch','Kozi Wierch',2291,20.0286,49.2181,'Tatry. Najwyższy szczyt leżący w całości w Polsce.','Tatras. The highest summit located entirely within Poland.'),
 ('swinica','Świnica','Świnica',2301,20.0092,49.2197,'Tatry. Eksponowany szczyt graniczny; odcinki z łańcuchami.','Tatras. An exposed border summit with chain-protected sections.'),
 ('trzy-korony','Trzy Korony — Okrąglica','Trzy Korony — Okrąglica',982,20.4147,49.4131,'Pieniny. Platforma widokowa ponad przełomem Dunajca.','Pieniny. A viewing platform above the Dunajec gorge.'),
 ('sokolica','Sokolica','Sokolica',747,20.4403,49.4186,'Pieniny. Skalny punkt widokowy nad zakolem Dunajca.','Pieniny. A rocky viewpoint above a bend in the Dunajec.'),
 ('smerek','Smerek','Smerek',1222,22.4750,49.1778,'Bieszczady. Panorama połonin i otaczających dolin.','Bieszczady. Open mountain-meadow and valley panoramas.'),
 ('polonina-wetlinska','Połonina Wetlińska — Osadzki Wierch','Połonina Wetlińska — Osadzki Wierch',1253,22.5436,49.1606,'Bieszczady. Szczyt na szlaku przez rozległą połoninę.','Bieszczady. A trail summit along a broad mountain meadow.'),
 ('lysa-gora','Łysa Góra — Święty Krzyż','Łysa Góra — Święty Krzyż',595,21.0522,50.8581,'Góry Świętokrzyskie. Gołoborza i zabytkowy klasztor.','Świętokrzyskie Mountains. Blockfields and a historic monastery.'),
 ('gora-parkowa','Góra Parkowa w Krynicy','Góra Parkowa, Krynica',742,20.9697,49.4128,'Beskid Sądecki. Łatwiej dostępny punkt widokowy nad uzdrowiskiem.','Beskid Sądecki. An accessible viewpoint above the spa town.'),
 ('szrenica','Szrenica','Szrenica',1362,15.5136,50.7928,'Karkonosze. Panorama ponad Szklarską Porębą i górską granicą lasu.','Karkonosze. Views above Szklarska Poręba and the mountain treeline.'),
 ('wysoki-kamien','Wysoki Kamień','Wysoki Kamień',1058,15.4964,50.8503,'Góry Izerskie. Skalny punkt widokowy na Karkonosze.','Izera Mountains. A rocky viewpoint overlooking the Karkonosze.'),
])
add('polish_hill','poland',[
 ('wiezyca','Wieżyca','Wieżyca',329,18.1275,54.2231,'Kaszuby. Najwyższe wzniesienie Pojezierza Kaszubskiego, z wieżą widokową.','Kashubia. The Kashubian Lakeland’s highest hill, with an observation tower.'),
 ('dylewska-gora','Dylewska Góra','Dylewska Góra',312,19.9394,53.5500,'Mazury. Punkt widokowy w krajobrazie polodowcowym Wzgórz Dylewskich.','Masuria. A viewpoint in the glacial landscape of the Dylewskie Hills.'),
 ('szeska-gora','Szeska Góra','Szeska Góra',309,22.0206,54.2300,'Mazury. Wzniesienie Szeskich Wzgórz i krajobraz dalekiej północy kraju.','Masuria. A summit in the Szeskie Hills in Poland’s far north.'),
 ('gosan','Gosań','Gosań',93,14.4883,53.9614,'Wolin. Wysoki klif z widokiem na Bałtyk.','Wolin. A high cliff overlooking the Baltic Sea.'),
 ('kawcza-gora','Kawcza Góra','Kawcza Góra',61,14.4589,53.9431,'Wolin. Nadmorski punkt widokowy w pobliżu Międzyzdrojów.','Wolin. A coastal viewpoint near Międzyzdroje.'),
 ('rowokol','Rowokół','Rowokół',115,17.2081,54.6544,'Pomorze. Wzgórze z panoramą jezior i Słowińskiego Parku Narodowego.','Pomerania. A hill overlooking lakes and Słowiński National Park.'),
 ('gora-chelmska','Góra Chełmska — Krzyżanka','Góra Chełmska — Krzyżanka',137,16.2267,54.2056,'Koszalin. Leśne wzgórze z wieżą widokową.','Koszalin. A wooded hill with an observation tower.'),
 ('dziewicza-gora','Dziewicza Góra','Dziewicza Góra',144,17.0114,52.4781,'Wielkopolska. Leśny punkt widokowy w Puszczy Zielonce.','Greater Poland. A wooded viewpoint in the Zielonka Forest.'),
 ('gora-kamiensk','Góra Kamieńsk','Góra Kamieńsk',386,19.4375,51.2214,'Łódzkie. Sztuczne, zrekultywowane wzniesienie ze szlakami rekreacyjnymi.','Łódź region. An artificial, reclaimed hill with recreational trails.'),
])

SOURCES=[
 {'title':'Seven Summits — lists and variants','url':'https://7summits.com/finishers/'},
 {'title':'US National Park Service — Denali','url':'https://www.nps.gov/dena/'},
 {'title':'Australian Antarctic Data Centre — Mount Vinson','url':'https://data.aad.gov.au/aadc/gaz/display_name.cfm?gaz_id=136397'},
 {'title':'Indonesia Travel — Puncak Jaya','url':'https://www.indonesia.travel/id/id/destination/maluku-papua/papua/gunung-carstensz-pyramid'},
 {'title':'Korona Gór Polski — wykaz szczytów','url':'https://kgp.info.pl/wykaz-szczytow/'},
 {'title':'Nepal Department of Tourism — mountaineering permits','url':'https://www.tourismdepartment.gov.np/pages/mountaineering-fee/'},
 {'title':'Pakistan Tourism Development Corporation — mountaineering','url':'https://tourism.gov.pk/advertisements/Mountaineering%20and%20Trekking%20in%20Pakistan%20PTDC.pdf'},
 {'title':'Mount Rainier National Park — climbing','url':'https://www.nps.gov/mora/planyourvisit/climbing.htm/index.htm'},
 {'title':'Mount Fuji — official climbing information','url':'https://www.fujisan-climb.jp/en/'},
 {'title':'Teide National Park — summit access','url':'https://www.gobiernodecanarias.org/parquesnacionales/teide/tramites/reservas/'},
 {'title':'Tatra National Park — visitor information','url':'https://tpn.gov.pl/'},
 {'title':'Cho Oyu / Shishapangma — 2026 closure report','url':'https://explorersweb.com/cho-oyu-and-shisha-pangma-closed-again/'},
]

add('scenic','world',[
 ('denali','Denali / Mount McKinley','Denali / Mount McKinley',6190,-151.0074,63.0695,'Alaska. Najwyższy szczyt Ameryki Północnej i wielka wyprawa lodowcowa.','Alaska. North America’s highest summit and a major glacier expedition.'),
 ('vinson','Masyw Vinsona / Mount Vinson','Mount Vinson / Vinson Massif',4892,-85.6171,-78.5255,'Antarktyda. Najwyższy szczyt kontynentu w Górach Ellswortha.','Antarctica. The continent’s highest summit in the Ellsworth Mountains.'),
 ('puncak-jaya','Puncak Jaya / Piramida Carstensza','Puncak Jaya / Carstensz Pyramid',4884,137.1583,-4.0786,'Indonezja. Najwyższy szczyt Oceanii, ze skalną wspinaczką ponad lasami Nowej Gwinei.','Indonesia. Oceania’s highest summit, with technical rock climbing above New Guinea’s forests.'),
])
COUNTRIES={
 'NP CN':'everest lhotse makalu', 'PK CN':'k2 gasherbrum-i broad-peak gasherbrum-ii', 'NP IN':'kangchenjunga',
 'NP':'dhaulagiri manaslu annapurna mera island-peak lobuche-east', 'PK':'nanga-parbat',
 'FR IT':'mont-blanc','IT':'gran-paradiso piz-boe','CH IT':'breithorn','CH':'allalinhorn','AT':'grossglockner',
 'US':'rainier baker haleakala denali','JP':'fuji','TZ':'kilimanjaro','ES':'teide','PT':'pico','GT':'acatenango',
 'ID':'rinjani puncak-jaya','MY':'kinabalu','MA':'toubkal','GR':'olympus','SI':'triglav','GB':'ben-nevis snowdon',
 'NO':'galdhopiggen','DE AT':'zugspitze','AR':'aconcagua','AU':'kosciuszko','ZA':'table-mountain','NZ':'roys-peak','AQ':'vinson',
}
CONTINENTAL_TOPS={
 'everest':'asia','mont-blanc':'europe','kilimanjaro':'africa','denali':'north-america',
 'aconcagua':'south-america','vinson':'antarctica','puncak-jaya':'oceania','kosciuszko':'australia-mainland',
}

def main():
    countries={identifier:codes.split() for codes,identifiers in COUNTRIES.items() for identifier in identifiers.split()}
    for feature in FEATURES:
        p=feature['properties']
        for field in ('name','english'):p[field]=p[field].replace(' — ',' / ').replace(' – ',' / ')
        if p['scope']=='world':p['countries']=countries[p['id']]
        if p['group']=='scenic':
            for field in ('description','description_en'):p[field]=p[field].split('. ',1)[-1]
        p['continental_top']=p['id'] in CONTINENTAL_TOPS
        if p['continental_top']:p['continent']=CONTINENTAL_TOPS[p['id']]
    retired=[f for f in FEATURES if f['properties']['group']=='polish_hill']
    active=[f for f in FEATURES if f['properties']['group']!='polish_hill']
    data={'type':'FeatureCollection','checked':'2026-12-03','sources':SOURCES,
        'access_note':'Entry may require a permit, guide or open season. Check local rules before travel.',
        'excluded_eight_thousanders':['Cho Oyu','Shishapangma'],
        'features':active,'retired_features':retired}
    path=ROOT/'data/challenges/gorskie-szczyty.json'
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f'{len(active)} summits: '+', '.join(f'{scope}={sum(f["properties"]["scope"]==scope for f in active)}' for scope in ('poland','world')))

if __name__=='__main__':main()
