"""Update the curated world selection without changing existing Polish IDs."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Point coordinates refer to the castle, rather than its surrounding town.
CASTLES = [
    ('neuschwanstein', 'Neuschwanstein', 'Neuschwanstein', 'DE', 10.7497, 47.5576, 'https://www.neuschwanstein.de/englisch/palace/index.htm'),
    ('windsor', 'Windsor', 'Windsor Castle', 'GB', -0.6044, 51.4839, 'https://www.rct.uk/visit/windsor-castle'),
    ('edinburgh', 'Zamek w Edynburgu', 'Edinburgh Castle', 'GB', -3.2000, 55.9486, 'https://www.edinburghcastle.scot/'),
    ('eilean-donan', 'Eilean Donan', 'Eilean Donan', 'GB', -5.5161, 57.2740, 'https://www.eileandonancastle.com/'),
    ('chambord', 'Chambord', 'Chambord', 'FR', 1.5170, 47.6161, 'https://www.chambord.org/'),
    ('chenonceau', 'Chenonceau', 'Chenonceau', 'FR', 1.0703, 47.3249, 'https://www.chenonceau.com/'),
    ('prague', 'Zamek na Hradczanach', 'Prague Castle', 'CZ', 14.4005, 50.0909, 'https://www.hrad.cz/en/prague-castle-for-visitors'),
    ('karlstejn', 'Karlštejn', 'Karlštejn', 'CZ', 14.1880, 49.9394, 'https://www.hrad-karlstejn.cz/en'),
    ('bran', 'Bran', 'Bran Castle', 'RO', 25.3672, 45.5150, 'https://bran-castle.com/'),
    ('corvin', 'Zamek Korwinów', 'Corvin Castle', 'RO', 22.8883, 45.7492, 'https://www.castelulcorvinilor.ro/'),
    ('kronborg', 'Kronborg', 'Kronborg', 'DK', 12.6210, 56.0386, 'https://whc.unesco.org/en/list/696/'),
    ('trakai', 'Troki', 'Trakai Island Castle', 'LT', 24.9336, 54.6522, 'https://trakaimuziejus.lt/'),
    ('alhambra', 'Alhambra', 'Alhambra', 'ES', -3.5881, 37.1761, 'https://www.alhambra-patronato.es/'),
    ('himeji', 'Himeji', 'Himeji Castle', 'JP', 134.6939, 34.8394, 'https://www.himejicastle.jp/en/index.php'),
    ('matsumoto', 'Matsumoto', 'Matsumoto Castle', 'JP', 137.9692, 36.2386, 'https://www.matsumoto-castle.jp/'),
    ('osaka', 'Zamek w Osace', 'Osaka Castle', 'JP', 135.5262, 34.6873, 'https://www.osakacastle.net/'),
    ('fasil-ghebbi', 'Fasil Ghebbi', 'Fasil Ghebbi', 'ET', 37.4698, 12.6075, 'https://whc.unesco.org/en/list/19/'),
    ('chapultepec', 'Chapultepec', 'Chapultepec Castle', 'MX', -99.1819, 19.4205, 'https://mnh.inah.gob.mx/'),
    ('san-felipe', 'San Felipe de Barajas', 'San Felipe de Barajas', 'CO', -75.5393, 10.4225, 'https://whc.unesco.org/en/list/285/'),
    ('amber', 'Amber', 'Amber Fort', 'IN', 75.8513, 26.9855, 'https://whc.unesco.org/en/list/247/'),
    ('hohenzollern','Hohenzollern','Hohenzollern Castle','DE',8.9676,48.3232,'https://www.burg-hohenzollern.com/'),
    ('heidelberg','Heidelberg','Heidelberg Castle','DE',8.7153,49.4106,'https://www.schloss-heidelberg.de/en/'),
    ('warwick','Warwick','Warwick Castle','GB',-1.5849,52.2795,'https://www.warwick-castle.com/'),
    ('conwy','Conwy','Conwy Castle','GB',-3.8269,53.2798,'https://whc.unesco.org/en/list/374/'),
    ('caernarfon','Caernarfon','Caernarfon Castle','GB',-4.2769,53.1393,'https://whc.unesco.org/en/list/374/'),
    ('stirling','Stirling','Stirling Castle','GB',-3.9487,56.1238,'https://www.stirlingcastle.scot/'),
    ('bunratty','Bunratty','Bunratty Castle','IE',-8.8115,52.6966,'https://www.bunrattycastle.ie/'),
    ('blarney','Blarney','Blarney Castle','IE',-8.5709,51.9290,'https://blarneycastle.ie/'),
    ('castel-del-monte','Castel del Monte','Castel del Monte','IT',16.2712,41.0848,'https://whc.unesco.org/en/list/398/'),
    ('castel-sant-angelo','Zamek Świętego Anioła','Castel Sant’Angelo','IT',12.4663,41.9031,'https://direzionemuseiroma.cultura.gov.it/'),
    ('castel-nuovo','Castel Nuovo','Castel Nuovo','IT',14.2522,40.8385,'https://www.comune.napoli.it/'),
    ('predjama','Predjama','Predjama Castle','SI',14.1265,45.8158,'https://www.postojnska-jama.eu/en/predjama-castle/'),
    ('bled','Bled','Bled Castle','SI',14.1000,46.3697,'https://www.blejski-grad.si/'),
    ('hohensalzburg','Hohensalzburg','Hohensalzburg Fortress','AT',13.0472,47.7949,'https://www.festung-hohensalzburg.at/en/'),
    ('chillon','Chillon','Chillon Castle','CH',6.9276,46.4142,'https://www.chillon.ch/en/'),
    ('haut-koenigsbourg','Haut-Kœnigsbourg','Haut-Kœnigsbourg','FR',7.3444,48.2495,'https://www.haut-koenigsbourg.fr/'),
    ('carcassonne','Zamek Comtal w Carcassonne','Château Comtal, Carcassonne','FR',2.3621,43.2071,'https://www.remparts-carcassonne.fr/en/'),
    ('loarre','Loarre','Loarre Castle','ES',-0.6125,42.3255,'https://www.castillodeloarre.es/'),
    ('segovia','Alkazar w Segowii','Alcázar of Segovia','ES',-4.1320,40.9526,'https://www.alcazardesegovia.com/'),
    ('olavinlinna','Olavinlinna','Olavinlinna Castle','FI',28.9017,61.8634,'https://www.kansallismuseo.fi/en/olavinlinna'),
    ('turku','Turku','Turku Castle','FI',22.2288,60.4353,'https://www.turku.fi/en/turkucastle'),
    ('kalmar','Kalmar','Kalmar Castle','SE',16.3557,56.6580,'https://kalmarslott.se/en/'),
    ('bojnice','Bojnice','Bojnice Castle','SK',18.5776,48.7798,'https://bojnicecastle.sk/'),
    ('orava','Zamek Orawski','Orava Castle','SK',19.3587,49.2619,'https://www.oravskemuzeum.sk/'),
    ('kumamoto','Kumamoto','Kumamoto Castle','JP',130.7058,32.8062,'https://castle.kumamoto-guide.jp/en/'),
    ('matsue','Matsue','Matsue Castle','JP',133.0505,35.4751,'https://www.matsue-castle.jp/'),
    ('nijo','Nijō','Nijō Castle','JP',135.7482,35.0142,'https://nijo-jocastle.city.kyoto.lg.jp/'),
    ('mehrangarh','Mehrangarh','Mehrangarh Fort','IN',73.0180,26.2979,'https://www.mehrangarh.org/'),
    ('jaisalmer','Jaisalmer','Jaisalmer Fort','IN',70.9126,26.9124,'https://whc.unesco.org/en/list/247/'),
    ('good-hope','Zamek Dobrej Nadziei','Castle of Good Hope','ZA',18.4277,-33.9259,'https://www.castleofgoodhope.co.za/'),
]


FORTRESSES = [
    ('klodzko', 'Twierdza Kłodzko', 'Kłodzko Fortress', 'PL', 16.65305556, 50.44138889, 'https://twierdza.klodzko.pl/'),
    ('srebrna-gora', 'Twierdza Srebrna Góra', 'Srebrna Góra Fortress', 'PL', 16.6427, 50.57416, 'https://forty.pl/'),
    ('modlin', 'Twierdza Modlin', 'Modlin Fortress', 'PL', 20.68194444, 52.43833333, 'https://en.wikipedia.org/wiki/Modlin_Fortress'),
    ('boyen', 'Twierdza Boyen', 'Boyen Fortress', 'PL', 21.74777778, 54.03194444, 'https://twierdza.gizycko.pl/'),
    ('osowiec', 'Twierdza Osowiec', 'Osowiec Fortress', 'PL', 22.65166667, 53.47222222, 'https://en.wikipedia.org/wiki/Osowiec_Fortress'),
    ('zamosc', 'Twierdza Zamość', 'Zamość Fortress', 'PL', 23.25277778, 50.71694444, 'https://en.wikipedia.org/wiki/Zamo%C5%9B%C4%87_Fortress'),
    ('wisloujscie', 'Twierdza Wisłoujście', 'Wisłoujście Fortress', 'PL', 18.68083333, 54.39472222, 'https://en.wikipedia.org/wiki/Wis%C5%82ouj%C5%9Bcie_Fortress'),
    ('przemysl', 'Twierdza Przemyśl', 'Przemyśl Fortress', 'PL', 22.77388889, 49.78611111, 'https://en.wikipedia.org/wiki/Przemy%C5%9Bl_Fortress'),
    ('grudziadz', 'Twierdza Grudziądz', 'Grudziądz Fortress', 'PL', 18.76111, 53.51389, 'https://en.wikipedia.org/wiki/Grudzi%C4%85dz_Fortress'),
    ('suomenlinna', 'Suomenlinna', 'Suomenlinna', 'FI', 24.98444444, 60.14361111, 'https://whc.unesco.org/en/list/583/'),
    ('masada', 'Masada', 'Masada', 'IL', 35.35388889, 31.31555556, 'https://whc.unesco.org/en/list/1040/'),
    ('fort-jesus', 'Fort Jesus', 'Fort Jesus', 'KE', 39.67972222, -4.06277778, 'https://whc.unesco.org/en/list/1295/'),
    ('red-fort', 'Czerwony Fort', 'Red Fort', 'IN', 77.24083333, 28.65583333, 'https://whc.unesco.org/en/list/231/'),
    ('agra', 'Fort Agra', 'Agra Fort', 'IN', 78.021101, 27.179542, 'https://whc.unesco.org/en/list/251/'),
    ('kumbhalgarh', 'Kumbhalgarh', 'Kumbhalgarh', 'IN', 73.58027778, 25.14888889, 'https://whc.unesco.org/en/list/247/'),
    ('chittorgarh', 'Chittorgarh', 'Chittorgarh Fort', 'IN', 74.647, 24.8863, 'https://whc.unesco.org/en/list/247/'),
    ('gwalior', 'Gwalior', 'Gwalior Fort', 'IN', 78.1689, 26.2303, 'https://en.wikipedia.org/wiki/Gwalior_Fort'),
    ('bourtange', 'Bourtange', 'Bourtange', 'NL', 7.192, 53.0066, 'https://en.wikipedia.org/wiki/Bourtange'),
    ('petrovaradin', 'Twierdza Petrovaradin', 'Petrovaradin Fortress', 'RS', 19.8625, 45.2525, 'https://en.wikipedia.org/wiki/Petrovaradin_Fortress'),
    ('josefov', 'Twierdza Josefov', 'Josefov Fortress', 'CZ', 15.93022222, 50.33927778, 'https://en.wikipedia.org/wiki/Josefov_Fortress'),
    ('havana-morro', 'El Morro w Hawanie', 'El Morro, Havana', 'CU', -82.35666389, 23.15046389, 'https://en.wikipedia.org/wiki/Castillo_de_los_Tres_Reyes_Del_Morro'),
    ('san-juan-morro', 'El Morro w San Juan', 'El Morro, San Juan', 'PR', -66.12416667, 18.47083333, 'https://en.wikipedia.org/wiki/Castillo_San_Felipe_del_Morro'),
    ('st-elmo', 'Fort św. Elma', 'Fort Saint Elmo', 'MT', 14.5188, 35.902, 'https://en.wikipedia.org/wiki/Fort_Saint_Elmo'),
    ('bergenhus', 'Bergenhus', 'Bergenhus Fortress', 'NO', 5.31768333, 60.40058611, 'https://en.wikipedia.org/wiki/Bergenhus_Fortress'),
]


# Keep established IDs stable: adding landmarks must never invalidate visits.
# Fortified abbeys are included alongside castles, not ordinary churches/palaces.
CASTLES.extend([
    ('mont-saint-michel', 'Opactwo Mont-Saint-Michel', 'Mont-Saint-Michel Abbey', 'FR', -1.5115, 48.6361, 'https://whc.unesco.org/en/list/80/'),
    ('pierrefonds', 'Pierrefonds', 'Pierrefonds Castle', 'FR', 2.9801, 49.3467, 'https://www.chateau-pierrefonds.fr/'),
    ('amboise', 'Amboise', 'Amboise Castle', 'FR', .9858, 47.4133, 'https://www.chateau-amboise.com/'),
    ('blois', 'Blois', 'Blois Royal Castle', 'FR', 1.3313, 47.5854, 'https://www.chateaudeblois.fr/'),
    ('vincennes', 'Vincennes', 'Vincennes Castle', 'FR', 2.4355, 48.8426, 'https://www.chateau-de-vincennes.fr/'),
    ('fougeres', 'Fougères', 'Fougères Castle', 'FR', -1.2059, 48.3530, 'https://chateau-fougeres.com/'),
    ('wartburg', 'Wartburg', 'Wartburg Castle', 'DE', 10.3061, 50.9661, 'https://whc.unesco.org/en/list/897/'),
    ('eltz', 'Eltz', 'Eltz Castle', 'DE', 7.3367, 50.2050, 'https://burg-eltz.de/'),
    ('marksburg', 'Marksburg', 'Marksburg Castle', 'DE', 7.6490, 50.2717, 'https://www.marksburg.de/'),
    ('lichtenstein', 'Lichtenstein', 'Lichtenstein Castle', 'DE', 9.2580, 48.4060, 'https://www.schloss-lichtenstein.de/'),
    ('schwerin', 'Schwerin', 'Schwerin Castle', 'DE', 11.4186, 53.6242, 'https://www.mv-schloesser.de/de/location/schloss-schwerin/'),
    ('burghausen', 'Burghausen', 'Burghausen Castle', 'DE', 12.828889, 48.156111, 'https://www.burg-burghausen.de/'),
    ('tower-london', 'Tower of London', 'Tower of London', 'GB', -.0761, 51.5081, 'https://www.hrp.org.uk/tower-of-london/'),
    ('dover', 'Dover', 'Dover Castle', 'GB', 1.3214, 51.1297, 'https://www.english-heritage.org.uk/visit/places/dover-castle/'),
    ('bamburgh', 'Bamburgh', 'Bamburgh Castle', 'GB', -1.7099, 55.6089, 'https://www.bamburghcastle.com/'),
    ('alnwick', 'Alnwick', 'Alnwick Castle', 'GB', -1.7061, 55.4156, 'https://www.alnwickcastle.com/'),
    ('leeds', 'Leeds', 'Leeds Castle', 'GB', .6289, 51.2480, 'https://leeds-castle.com/'),
    ('bodiam', 'Bodiam', 'Bodiam Castle', 'GB', .5435, 51.0023, 'https://www.nationaltrust.org.uk/visit/sussex/bodiam-castle'),
    ('arundel', 'Arundel', 'Arundel Castle', 'GB', -.5536, 50.8561, 'https://www.arundelcastle.org/'),
    ('caerphilly', 'Caerphilly', 'Caerphilly Castle', 'GB', -3.2189, 51.5761, 'https://cadw.gov.wales/visit/places-to-visit/caerphilly-castle'),
    ('harlech', 'Harlech', 'Harlech Castle', 'GB', -4.1092, 52.8600, 'https://cadw.gov.wales/visit/places-to-visit/harlech-castle'),
    ('beaumaris', 'Beaumaris', 'Beaumaris Castle', 'GB', -4.0922, 53.2649, 'https://cadw.gov.wales/visit/places-to-visit/beaumaris-castle'),
    ('pembroke', 'Pembroke', 'Pembroke Castle', 'GB', -4.9200, 51.6767, 'https://pembrokecastle.co.uk/'),
    ('dunnottar', 'Dunnottar', 'Dunnottar Castle', 'GB', -2.1970, 56.9457, 'https://www.dunnottarcastle.co.uk/'),
    ('glamis', 'Glamis', 'Glamis Castle', 'GB', -3.003472, 56.608128, 'https://www.glamis-castle.co.uk/'),
    ('dunrobin', 'Dunrobin', 'Dunrobin Castle', 'GB', -3.9456, 57.9812, 'https://www.dunrobincastle.co.uk/'),
    ('st-michaels-mount', 'St Michael’s Mount', 'St Michael’s Mount', 'GB', -5.4775, 50.1169, 'https://stmichaelsmount.co.uk/'),
    ('rock-cashel', 'Rock of Cashel', 'Rock of Cashel', 'IE', -7.8903, 52.5200, 'https://heritageireland.ie/places-to-visit/rock-of-cashel/'),
    ('kilkenny', 'Kilkenny', 'Kilkenny Castle', 'IE', -7.2492, 52.6503, 'https://kilkennycastle.ie/'),
    ('pena', 'Pałac Pena', 'Pena Palace', 'PT', -9.3907, 38.7876, 'https://www.parquesdesintra.pt/en/parks-monuments/park-and-national-palace-of-pena/'),
    ('moors-sintra', 'Zamek Maurów w Sintrze', 'Castle of the Moors', 'PT', -9.3894, 38.7925, 'https://www.parquesdesintra.pt/en/parks-monuments/moorish-castle/'),
    ('sao-jorge', 'Zamek św. Jerzego w Lizbonie', 'São Jorge Castle', 'PT', -9.1334, 38.7139, 'https://castelodesaojorge.pt/'),
    ('guimaraes', 'Guimarães', 'Guimarães Castle', 'PT', -8.2904, 41.4479, 'https://www.pacodosduques.gov.pt/'),
    ('tomar', 'Klasztor Zakonu Chrystusa w Tomarze', 'Convent of Christ, Tomar', 'PT', -8.4192, 39.6044, 'https://whc.unesco.org/en/list/265/'),
    ('alcazar-seville', 'Alkazar w Sewilli', 'Royal Alcázar of Seville', 'ES', -5.9914, 37.3831, 'https://www.alcazarsevilla.org/'),
    ('penafiel', 'Peñafiel', 'Peñafiel Castle', 'ES', -4.1157, 41.5958, 'https://www.turismocastillayleon.com/'),
    ('bellver', 'Bellver', 'Bellver Castle', 'ES', 2.6194, 39.5638, 'https://castelldebellver.palma.es/'),
    ('manzanares', 'Manzanares el Real', 'Manzanares el Real Castle', 'ES', -3.8629, 40.7264, 'https://www.comunidad.madrid/'),
    ('sforza', 'Zamek Sforzów w Mediolanie', 'Sforza Castle', 'IT', 9.1794, 45.4705, 'https://www.milanocastello.it/'),
    ('sirmione', 'Zamek Scaligerich w Sirmione', 'Scaliger Castle, Sirmione', 'IT', 10.6080, 45.4928, 'https://museilombardia.cultura.gov.it/'),
    ('miramare', 'Miramare', 'Miramare Castle', 'IT', 13.7124, 45.7025, 'https://miramare.cultura.gov.it/'),
    ('fenis', 'Fénis', 'Fénis Castle', 'IT', 7.4884, 45.7370, 'https://www.lovevda.it/'),
    ('castelgrande', 'Castelgrande w Bellinzonie', 'Castelgrande, Bellinzona', 'CH', 9.0227, 46.1928, 'https://whc.unesco.org/en/list/884/'),
    ('montebello', 'Montebello w Bellinzonie', 'Montebello Castle, Bellinzona', 'CH', 9.0290, 46.1906, 'https://whc.unesco.org/en/list/884/'),
    ('sasso-corbaro', 'Sasso Corbaro w Bellinzonie', 'Sasso Corbaro Castle, Bellinzona', 'CH', 9.0319, 46.1868, 'https://whc.unesco.org/en/list/884/'),
    ('gruyeres', 'Gruyères', 'Gruyères Castle', 'CH', 7.0832, 46.5843, 'https://www.chateau-gruyeres.ch/'),
    ('hochosterwitz', 'Hochosterwitz', 'Hochosterwitz Castle', 'AT', 14.4538, 46.7554, 'https://www.burg-hochosterwitz.com/'),
    ('hohenwerfen', 'Hohenwerfen', 'Hohenwerfen Castle', 'AT', 13.1893, 47.4839, 'https://www.burg-hohenwerfen.at/'),
    ('riegersburg', 'Riegersburg', 'Riegersburg Castle', 'AT', 15.9308, 47.0040, 'https://www.dieriegersburg.at/'),
    ('vianden', 'Vianden', 'Vianden Castle', 'LU', 6.2020, 49.9350, 'https://castle-vianden.lu/'),
    ('gravensteen', 'Gravensteen w Gandawie', 'Gravensteen, Ghent', 'BE', 3.7206, 51.0573, 'https://historischehuizen.stad.gent/'),
    ('bouillon', 'Bouillon', 'Bouillon Castle', 'BE', 5.0675, 49.7931, 'https://www.bouilloninitiative.be/'),
    ('frederiksborg', 'Frederiksborg', 'Frederiksborg Castle', 'DK', 12.3016, 55.9353, 'https://dnm.dk/'),
    ('rosenborg', 'Rosenborg', 'Rosenborg Castle', 'DK', 12.5770, 55.6858, 'https://denkongeligesamling.dk/rosenborg/'),
    ('egeskov', 'Egeskov', 'Egeskov Castle', 'DK', 10.4903, 55.1761, 'https://egeskov.dk/'),
    ('gripsholm', 'Gripsholm', 'Gripsholm Castle', 'SE', 17.2181, 59.2567, 'https://www.kungligaslotten.se/'),
    ('akershus', 'Akershus', 'Akershus Castle', 'NO', 10.7369, 59.9075, 'https://www.forsvarsbygg.no/'),
    ('cesky-krumlov', 'Český Krumlov', 'Český Krumlov Castle', 'CZ', 14.3154, 48.8121, 'https://www.zamek-ceskykrumlov.cz/'),
    ('hluboka', 'Hluboká', 'Hluboká Castle', 'CZ', 14.4417, 49.0514, 'https://www.zamek-hluboka.cz/'),
    ('konopiste', 'Konopiště', 'Konopiště Castle', 'CZ', 14.6566, 49.7798, 'https://www.zamek-konopiste.cz/'),
    ('spis', 'Zamek Spiski', 'Spiš Castle', 'SK', 20.7681, 49.0006, 'https://whc.unesco.org/en/list/620/'),
    ('bratislava', 'Zamek Bratysławski', 'Bratislava Castle', 'SK', 17.1003, 48.1422, 'https://www.snm.sk/'),
    ('trencin', 'Trenczyn', 'Trenčín Castle', 'SK', 18.0444, 48.8947, 'https://trencianskyhrad.sk/'),
    ('buda', 'Zamek Królewski w Budapeszcie', 'Buda Castle', 'HU', 19.0399, 47.4961, 'https://whc.unesco.org/en/list/400/'),
    ('eger', 'Eger', 'Eger Castle', 'HU', 20.3797, 47.9025, 'https://www.egrivar.hu/'),
    ('visegrad', 'Wyszehrad', 'Visegrád Castle', 'HU', 18.9817, 47.7928, 'https://www.visegrad.hu/'),
    ('ljubljana', 'Zamek w Lublanie', 'Ljubljana Castle', 'SI', 14.5082, 46.0488, 'https://www.ljubljanskigrad.si/'),
    ('trakoscan', 'Trakošćan', 'Trakošćan Castle', 'HR', 15.9471, 46.2574, 'https://trakoscan.hr/'),
    ('rhodes-grand-master', 'Pałac Wielkich Mistrzów na Rodos', 'Palace of the Grand Master, Rhodes', 'GR', 28.2241, 36.4457, 'https://whc.unesco.org/en/list/493/'),
    ('palamidi', 'Palamidi', 'Palamidi Castle', 'GR', 22.8056, 37.5614, 'https://www.visitgreece.gr/'),
    ('turaida', 'Turaida', 'Turaida Castle', 'LV', 24.8504, 57.1824, 'https://www.turaida-muzejs.lv/'),
    ('cesis', 'Kieś', 'Cēsis Castle', 'LV', 25.2713, 57.3132, 'https://cesupils.lv/'),
    ('kuressaare', 'Kuressaare', 'Kuressaare Castle', 'EE', 22.4797, 58.2475, 'https://www.saaremaamuuseum.ee/'),
    ('narva', 'Zamek Hermana w Narwie', 'Hermann Castle, Narva', 'EE', 28.2006, 59.3756, 'https://narvamuuseum.ee/'),
    ('mir', 'Mir', 'Mir Castle', 'BY', 26.4731, 53.4511, 'https://whc.unesco.org/en/list/625/'),
    ('nesvizh', 'Nieśwież', 'Nesvizh Castle', 'BY', 26.6919, 53.2228, 'https://whc.unesco.org/en/list/1196/'),
    ('kamianets', 'Kamieniec Podolski', 'Kamianets-Podilskyi Castle', 'UA', 26.5625, 48.673333, 'https://www.kam-pod.gov.ua/'),
    ('khotyn', 'Chocim', 'Khotyn Fortress', 'UA', 26.4986, 48.5222, 'https://khotynska-fortecya.cv.ua/'),
    ('palanok', 'Palanok w Mukaczewie', 'Palanok Castle, Mukachevo', 'UA', 22.6872, 48.4317, 'https://mukachevo-rada.gov.ua/'),
    ('krak-des-chevaliers', 'Krak des Chevaliers', 'Krak des Chevaliers', 'SY', 36.2944, 34.7569, 'https://whc.unesco.org/en/list/1229/'),
    ('bodrum', 'Zamek św. Piotra w Bodrum', 'Bodrum Castle', 'TR', 27.4293, 37.0317, 'https://muze.gov.tr/'),
    ('hikone', 'Hikone', 'Hikone Castle', 'JP', 136.2517, 35.2764, 'https://hikonecastle.com/'),
    ('inuyama', 'Inuyama', 'Inuyama Castle', 'JP', 136.9394, 35.3883, 'https://inuyama-castle.jp/'),
    ('nagoya', 'Nagoya', 'Nagoya Castle', 'JP', 136.8995, 35.1856, 'https://www.nagoyajo.city.nagoya.jp/'),
    ('shuri', 'Shuri', 'Shuri Castle', 'JP', 127.7195, 26.2170, 'https://oki-park.jp/shurijo/'),
])

FORTRESSES.extend([
    ('gora-gradowa', 'Fort Góry Gradowej w Gdańsku', 'Góra Gradowa Fort, Gdańsk', 'PL', 18.6405, 54.3567, 'https://hevelianum.pl/zaplanuj-wizyte-gora-gradowa/'),
    ('swinoujscie-aniola', 'Fort Anioła w Świnoujściu', 'Angel’s Fort, Świnoujście', 'PL', 14.273564, 53.914639, 'https://fortaniola.pl/'),
    ('swinoujscie-zachodni', 'Fort Zachodni w Świnoujściu', 'Western Fort, Świnoujście', 'PL', 14.274819, 53.918761, 'https://fortzachodni.pl/'),
    ('swinoujscie-gerharda', 'Fort Gerharda w Świnoujściu', 'Gerhard’s Fort, Świnoujście', 'PL', 14.286042, 53.917522, 'https://fort-gerharda.pl/'),
    ('torun-iv', 'Twierdza Toruń – Fort IV', 'Toruń Fortress – Fort IV', 'PL', 18.6328, 53.0409, 'https://fort.torun.pl/'),
    ('torun-i', 'Twierdza Toruń – Fort I', 'Toruń Fortress – Fort I', 'PL', 18.6679, 53.0189, 'https://torun.pl/pl/turystyka/twierdza-torun'),
    ('torun-vii', 'Twierdza Toruń – Fort VII', 'Toruń Fortress – Fort VII', 'PL', 18.5644, 53.0349, 'https://torun.pl/pl/turystyka/twierdza-torun'),
    ('poznan-cytadela', 'Cytadela Poznańska – Fort Winiary', 'Poznań Citadel – Fort Winiary', 'PL', 16.9346, 52.4218, 'https://cyryl.poznan.pl/kolekcja/fort-winiary-mkz/'),
    ('poznan-vii', 'Twierdza Poznań – Fort VII', 'Poznań Fortress – Fort VII', 'PL', 16.868056, 52.416944, 'https://www.twierdza.poznan.pl/szlak/'),
    ('poznan-iii', 'Twierdza Poznań – Fort III', 'Poznań Fortress – Fort III', 'PL', 16.996944, 52.4000, 'https://www.twierdza.poznan.pl/szlak/'),
    ('warszawa-cytadela', 'Cytadela Warszawska', 'Warsaw Citadel', 'PL', 21.0000, 52.2650, 'https://muzeum-niepodleglosci.pl/'),
    ('warszawa-bema', 'Fort Bema w Warszawie', 'Fort Bema, Warsaw', 'PL', 20.937281, 52.262027, 'https://um.warszawa.pl/'),
    ('krakow-kosciuszko', 'Twierdza Kraków – Fort Kościuszko', 'Kraków Fortress – Kościuszko Fort', 'PL', 19.8933, 50.0545, 'https://kopieckosciuszki.pl/'),
    ('krakow-kleparz', 'Twierdza Kraków – Fort Kleparz', 'Kraków Fortress – Kleparz Fort', 'PL', 19.937881, 50.074136, 'https://www.krakow.pl/'),
    ('nysa-prusy', 'Twierdza Nysa – Fort Prusy', 'Nysa Fortress – Fort Prusy', 'PL', 17.317866, 50.483979, 'https://www.nysa.eu/'),
    ('kostrzyn', 'Twierdza Kostrzyn', 'Kostrzyn Fortress', 'PL', 14.6320, 52.5775, 'https://muzeum.kostrzyn.pl/'),
    ('srebrna-gora-ostrog', 'Fort Ostróg w Srebrnej Górze', 'Ostróg Fort, Srebrna Góra', 'PL', 16.650735, 50.570816, 'https://dolnoslaskie.szlaki.pttk.pl/1109-dolnoslaskie-srebrna-gora-fort-ostrog'),
    ('klodzko-owcza-gora', 'Fort Owcza Góra w Kłodzku', 'Owcza Góra Fort, Kłodzko', 'PL', 16.663244, 50.444122, 'https://www.klodzko.pl/'),
    ('karlskrona-drottningskar', 'Drottningskär', 'Drottningskär Citadel', 'SE', 15.5634, 56.1099, 'https://whc.unesco.org/en/list/871/'),
    ('hwaseong', 'Hwaseong w Suwon', 'Hwaseong Fortress, Suwon', 'KR', 127.0100, 37.2883, 'https://whc.unesco.org/en/list/817/'),
    ('namhansanseong', 'Namhansanseong', 'Namhansanseong', 'KR', 127.181111, 37.478889, 'https://whc.unesco.org/en/list/1439/'),
    ('galle', 'Fort Galle', 'Galle Fort', 'LK', 80.2170, 6.0286, 'https://whc.unesco.org/en/list/451/'),
    ('sigiriya', 'Sigirija', 'Sigiriya', 'LK', 80.7603, 7.9570, 'https://whc.unesco.org/en/list/202/'),
    ('rohtas', 'Rohtas', 'Rohtas Fort', 'PK', 73.575278, 32.968611, 'https://whc.unesco.org/en/list/586/'),
    ('lahore', 'Fort Lahore', 'Lahore Fort', 'PK', 74.3153, 31.5881, 'https://whc.unesco.org/en/list/171/'),
    ('derawar', 'Derawar', 'Derawar Fort', 'PK', 71.3333, 28.7683, 'https://www.tdcp.gop.pk/'),
    ('golconda', 'Golkonda', 'Golconda Fort', 'IN', 78.4011, 17.3833, 'https://hyderabad.telangana.gov.in/'),
    ('junagarh', 'Junagarh', 'Junagarh Fort', 'IN', 73.3186, 28.0228, 'https://www.tourism.rajasthan.gov.in/'),
    ('ranthambore', 'Ranthambore', 'Ranthambore Fort', 'IN', 76.4550, 26.0186, 'https://whc.unesco.org/en/list/247/'),
    ('bahla', 'Bahla', 'Bahla Fort', 'OM', 57.3011, 22.9644, 'https://whc.unesco.org/en/list/433/'),
    ('nizwa', 'Nizwa', 'Nizwa Fort', 'OM', 57.5308, 22.9333, 'https://nizwafort.om/'),
    ('bam', 'Arg-e Bam', 'Arg-e Bam', 'IR', 58.3686, 29.1169, 'https://whc.unesco.org/en/list/1208/'),
    ('qaitbay', 'Cytadela Kajtbaja', 'Citadel of Qaitbay', 'EG', 29.8853, 31.2139, 'https://egymonuments.gov.eg/'),
    ('cairo-citadel', 'Cytadela Saladyna w Kairze', 'Saladin Citadel, Cairo', 'EG', 31.2617, 30.0297, 'https://egymonuments.gov.eg/'),
    ('aleppo', 'Cytadela w Aleppo', 'Citadel of Aleppo', 'SY', 37.1625, 36.1992, 'https://whc.unesco.org/en/list/21/'),
    ('elmina', 'Zamek Elmina', 'Elmina Castle', 'GH', -1.3481, 5.0831, 'https://whc.unesco.org/en/list/34/'),
    ('cape-coast', 'Cape Coast', 'Cape Coast Castle', 'GH', -1.2414, 5.1036, 'https://whc.unesco.org/en/list/34/'),
    ('laferriere', 'Cytadela Laferrière', 'Citadelle Laferrière', 'HT', -72.2439, 19.5736, 'https://whc.unesco.org/en/list/180/'),
    ('santiago-morro', 'San Pedro de la Roca', 'San Pedro de la Roca Castle', 'CU', -75.8714, 19.9689, 'https://whc.unesco.org/en/list/841/'),
    ('san-juan-ulua', 'San Juan de Ulúa', 'San Juan de Ulúa', 'MX', -96.1300, 19.2092, 'https://www.inah.gob.mx/'),
    ('rumeli', 'Rumeli Hisarı', 'Rumeli Fortress', 'TR', 29.0561, 41.0847, 'https://muze.gov.tr/'),
    ('lovrijenac', 'Lovrijenac w Dubrowniku', 'Fort Lovrijenac, Dubrovnik', 'HR', 18.1044, 42.6406, 'https://whc.unesco.org/en/list/95/'),
    ('belgrade', 'Twierdza Belgradzka', 'Belgrade Fortress', 'RS', 20.4508, 44.8225, 'https://www.beogradskatvrdjava.co.rs/'),
])


POLISH_ADDITIONS = [
    ('czluchow', 'Człuchów', 'Człuchów Castle', 'open', 17.362778, 53.663889, 'https://www.muzeumczluchow.pl/'),
    ('liw', 'Liw', 'Liw Castle', 'open', 21.9694, 52.3753, 'https://liw-zamek.pl/'),
    ('moszna', 'Moszna', 'Moszna Castle', 'open', 17.7678, 50.4406, 'https://mosznazamek.pl/'),
    ('lesnica', 'Leśnica we Wrocławiu', 'Leśnica Castle, Wrocław', 'open', 16.870611, 51.146383, 'https://www.zamek.wroclaw.pl/'),
    ('rawa-mazowiecka', 'Rawa Mazowiecka', 'Rawa Mazowiecka Castle', 'ruins', 20.253333, 51.768056, 'https://www.rawamazowiecka.pl/1814%2Czamek-ksiazat-mazowieckich'),
    ('lubawa', 'Lubawa', 'Lubawa Castle', 'ruins', 19.754167, 53.504722, 'https://lubawa.pl/'),
    ('zmigrod', 'Żmigród', 'Żmigród Castle', 'ruins', 16.916444, 51.482222, 'https://www.zmigrod.com.pl/'),
    ('uraz', 'Uraz', 'Uraz Castle', 'ruins', 16.8525, 51.243056, 'https://www.oborniki-slaskie.pl/'),
    ('chudow', 'Chudów', 'Chudów Castle', 'ruins', 18.772397, 50.223822, 'https://www.zamekchudow.pl/'),
]


def prepare():
    path = ROOT / 'data/challenges/polskie-zamki.json'
    original = path.read_text(encoding='utf-8')
    data = json.loads(original)
    world = [dict(type='Feature', properties=dict(id='world-'+key, name=name, english=english,
              country=country, scope='world', tier='world', source=source),
              geometry=dict(type='Point', coordinates=[lon, lat]))
             for key, name, english, country, lon, lat, source in CASTLES]
    # Keep the existing file layout and all Polish records unchanged.
    added_ids = {row[0] for row in POLISH_ADDITIONS}
    polish = [feature for feature in data['features'] if feature['properties'].get('scope') != 'world' and feature['properties'].get('tier')!='fortress' and feature['properties']['id'] not in added_ids]
    polish.extend(dict(type='Feature', properties=dict(id=key, name=name, english=english,
                  country='PL', tier=tier, source=source), geometry=dict(type='Point', coordinates=[lon, lat]))
                  for key, name, english, tier, lon, lat, source in POLISH_ADDITIONS)
    for feature in polish:
        feature['properties']['world_visible']=feature['properties']['tier']=='outstanding'
        feature['properties']['country']='PL'
    for feature in world:
        if feature['properties']['id'] in {'world-san-felipe','world-amber','world-mehrangarh','world-jaisalmer'}:feature['properties']['tier']='fortress'
    forts=[dict(type='Feature',properties=dict(id='fortress-'+key,name=name,english=english,country=country,scope='poland' if country=='PL' else 'world',tier='fortress',world_visible=True,source=source),geometry=dict(type='Point',coordinates=[lon,lat])) for key,name,english,country,lon,lat,source in FORTRESSES]
    features = polish + world + forts
    ids = [feature['properties']['id'] for feature in features]
    if len(set(ids)) != len(ids):
        raise ValueError('Castle catalogue contains duplicate IDs')
    for feature in features:
        lon, lat = feature['geometry']['coordinates']
        if not (-180 <= lon <= 180 and -90 <= lat <= 90):
            raise ValueError('Invalid castle coordinates: '+feature['properties']['id'])
    data['features'] = features
    lines = ['{']
    for key, value in data.items():
        if key == 'features':
            lines.append('  "features": [')
            lines.extend('    '+json.dumps(feature, ensure_ascii=False, separators=(',', ':'))+(',' if i<len(data['features'])-1 else '')
                         for i, feature in enumerate(data['features']))
            lines.append('  ]'+(',' if key != list(data)[-1] else ''))
        else:
            lines.append('  '+json.dumps(key)+': '+json.dumps(value, ensure_ascii=False)+(',' if key != list(data)[-1] else ''))
    lines.append('}')
    path.write_text('\n'.join(lines)+'\n', encoding='utf-8')
    print(f'Castles: {len(polish)} Polish + {len(world)} world + {len(forts)} fortresses')


if __name__ == '__main__':
    prepare()
