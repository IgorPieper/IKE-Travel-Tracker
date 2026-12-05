"""Curated public tourist routes, not unrestricted access to mine workings."""
import json
from pathlib import Path
# id | Polish | English | country | lon | lat | mine/cave | operator URL
ROWS='''wieliczka|Kopalnia Soli Wieliczka|Wieliczka Salt Mine|PL|20.0641|49.9833|mine|https://www.kopalnia.pl/
bochnia|Kopalnia Soli Bochnia|Bochnia Salt Mine|PL|20.4185|49.9686|mine|https://kopalnia-bochnia.pl/
guido|Kopalnia Guido|Guido Mine|PL|18.7939|50.2902|mine|https://kopalniaguido.pl/
krolowa-luiza|Sztolnia Królowa Luiza|Queen Louise Adit|PL|18.8030|50.2998|mine|https://sztolnialuiza.pl/
tarnowskie-gory|Zabytkowa Kopalnia Srebra|Historic Silver Mine|PL|18.8484|50.4264|mine|https://kopalniasrebra.pl/
czarny-pstrag|Sztolnia Czarnego Pstrąga|Black Trout Adit|PL|18.8201|50.4170|mine|https://sztolniapstrag.pl/
zloty-stok|Kopalnia Złota w Złotym Stoku|Złoty Stok Gold Mine|PL|16.8721|50.4425|mine|https://kopalniazlota.pl/
nowa-ruda|Dawna Kopalnia Nowa Ruda|Nowa Ruda Mine|PL|16.5164|50.5894|mine|https://kopalnia-muzeum.pl/
kletno-mine|Kopalnia Uranu w Kletnie|Kletno Uranium Mine|PL|16.8422|50.2502|mine|https://www.kletno.pl/
kowary|Kopalnia Podgórze w Kowarach|Podgórze Mine, Kowary|PL|15.8393|50.7623|mine|https://kopalniapodgorze.pl/
krzemionki|Krzemionki|Krzemionki Flint Mines|PL|21.5005|50.9723|mine|https://krzemionki.pl/
liczyrzepa|Sztolnie Kowary Liczyrzepa|Liczyrzepa Adits, Kowary|PL|15.8297|50.7655|mine|https://sztolniekowary.com/
niedzwiedzia|Jaskinia Niedźwiedzia|Bear Cave|PL|16.8475|50.2348|cave|https://jaskinianiedzwiedzia.pl/
raj|Jaskinia Raj|Paradise Cave, Poland|PL|20.5031|50.8222|cave|https://jaskiniaraj.pl/
lokietek|Jaskinia Łokietka|Łokietek Cave|PL|19.8128|50.1983|cave|https://opn.gov.pl/
ciemna|Jaskinia Ciemna|Ciemna Cave|PL|19.8296|50.1951|cave|https://opn.gov.pl/
wierzchowska|Jaskinia Wierzchowska Górna|Wierzchowska Górna Cave|PL|19.7999|50.1738|cave|https://www.jaskiniawierzchowska.pl/
nietoperzowa|Jaskinia Nietoperzowa|Bat Cave, Jerzmanowice|PL|19.7522|50.1931|cave|https://www.nietoperzowa.ojcow.pl/
gleboka|Jaskinia Głęboka|Głęboka Cave|PL|19.5296|50.5717|cave|https://jaskiniagleboka.pl/
radochowska|Jaskinia Radochowska|Radochów Cave|PL|16.8186|50.3579|cave|https://jaskiniaradochowska.pl/
mechowo|Groty Mechowskie|Mechowo Caves|PL|18.2282|54.7133|cave|https://gminapuck.pl/
mrozna|Jaskinia Mroźna|Mroźna Cave|PL|19.8701|49.2446|cave|https://tpn.gov.pl/
smocza-jama|Smocza Jama na Wawelu|Wawel Dragon's Den|PL|19.9336|50.0535|cave|https://wawel.krakow.pl/
mammoth|Jaskinia Mamucia|Mammoth Cave|US|-86.1010|37.1871|cave|https://www.nps.gov/maca/planyourvisit/cave-tours.htm
carlsbad|Jaskinie Carlsbad|Carlsbad Caverns|US|-104.4437|32.1753|cave|https://www.nps.gov/cave/planyourvisit/index.htm
waitomo|Jaskinie Waitomo|Waitomo Glowworm Caves|NZ|175.1022|-38.2607|cave|https://www.waitomo.com/glowworms-and-caves/waitomo-glowworm-caves
postojna|Jaskinia Postojna|Postojna Cave|SI|14.2038|45.7826|cave|https://www.postojnska-jama.eu/en/
skocjan|Jaskinie Szkocjańskie|Škocjan Caves|SI|13.9892|45.6648|cave|https://www.park-skocjanske-jame.si/en/
eisriesenwelt|Eisriesenwelt|Eisriesenwelt|AT|13.1906|47.5028|cave|https://www.eisriesenwelt.at/en/plan-your-visit/
cango|Jaskinie Cango|Cango Caves|ZA|22.2146|-33.3928|cave|https://www.cango-caves.co.za/
phong-nha|Jaskinia Phong Nha|Phong Nha Cave|VN|106.2839|17.5835|cave|https://phongnhakebang.vn/en/
paradise-vn|Jaskinia Thiên Đường|Paradise Cave, Vietnam|VN|106.2230|17.5191|cave|https://thien-duong-cave.com/
batu|Jaskinie Batu|Batu Caves|MY|101.6839|3.2379|cave|https://www.malaysia.travel/explore/batu-caves
lascaux-iv|Lascaux IV|Lascaux IV|FR|1.1689|45.0582|cave|https://www.lascaux.fr/en/
turda|Kopalnia Soli Turda|Turda Salt Mine|RO|23.7878|46.5877|mine|https://www.salinaturda.eu/en/
berchtesgaden|Kopalnia Soli Berchtesgaden|Berchtesgaden Salt Mine|DE|13.0140|47.6370|mine|https://www.salzbergwerk.de/en
hallein|Kopalnia Soli Hallein|Hallein Salt Mine|AT|13.0902|47.6653|mine|https://www.salzwelten.at/en/salzburg
hallstatt|Kopalnia Soli Hallstatt|Hallstatt Salt Mine|AT|13.6417|47.5551|mine|https://www.salzwelten.at/en/hallstatt
big-pit|Big Pit|Big Pit National Coal Museum|GB|-3.1024|51.7738|mine|https://museum.wales/bigpit/tour/
rammelsberg|Kopalnia Rammelsberg|Rammelsberg Mine|DE|10.4182|51.8919|mine|https://www.rammelsberg.de/en/
falun|Kopalnia Falun|Falun Mine|SE|15.6146|60.5997|mine|https://www.falugruva.se/en/
blegny|Kopalnia Blegny|Blegny Mine|BE|5.7217|50.6867|mine|https://www.blegnymine.be/en'''
# Additional public routes; fixed coordinates keep catalogue generation offline.
ROWS += '''
son-doong|Sơn Đoòng|Sơn Đoòng Cave|VN|106.2875|17.45694444|cave|https://oxalisadventure.com/tour/son-doong-cave-expedition-4d3n/
hang-en|Hang Én|Hang Én Cave|VN|106.30008056|17.43527778|cave|https://oxalisadventure.com/tour/hang-en-adventure-cave-camp/
deer-cave|Jaskinia Jelenia|Deer Cave|MY|114.9189|4.1319|cave|https://mulupark.com/
reed-flute|Jaskinia Trzcinowego Fletu|Reed Flute Cave|CN|110.27555556|25.30444444|cave|https://www.chinahighlights.com/guilin/attraction/reed-flute-cave.htm
puerto-princesa|Podziemna rzeka Puerto Princesa|Puerto Princesa Underground River|PH|118.91666667|10.16666667|cave|https://whc.unesco.org/en/list/652/
prometheus|Jaskinia Prometeusza|Prometheus Cave|GE|42.60055556|42.37666667|cave|https://apa.gov.ge/en/protected-areas/cattestone/prometes-mgvimis-bunebis-dzegli
sudwala|Jaskinie Sudwala|Sudwala Caves|ZA|30.70018611|-25.36971667|cave|https://sudwalacaves.com/
damlatas|Jaskinia Damlataş|Damlataş Cave|TR|31.98822222|36.54233056|cave|https://goturkiye.com/damlatas-cave
dim|Jaskinia Dim|Dim Cave|TR|32.109|36.5401111|cave|https://www.dimcave.com.tr/
drach|Jaskinie Drach|Drach Caves|ES|3.3304|39.5359|cave|https://www.cuevasdeldrach.com/en/
verdes|Cueva de los Verdes|Cueva de los Verdes|ES|-13.43888889|29.16111111|cave|https://cactlanzarote.com/en/centre/cueva-de-los-verdes/
nerja|Jaskinia Nerja|Nerja Cave|ES|-3.84583333|36.76166667|cave|https://www.cuevadenerja.es/en/
el-soplao|El Soplao|El Soplao|ES|-4.41|43.29638889|cave|https://www.elsoplao.es/en/
padirac|Gouffre de Padirac|Gouffre de Padirac|FR|1.75013889|44.85805|cave|https://www.gouffre-de-padirac.com/en
choranche|Jaskinie Choranche|Choranche Caves|FR|5.39844444|45.07461111|cave|https://www.visites-nature-vercors.com/en/choranche-cave/
frasassi|Jaskinie Frasassi|Frasassi Caves|IT|12.96194444|43.40083333|cave|https://www.frasassi.com/
castellana|Jaskinie Castellana|Castellana Caves|IT|17.14972222|40.87555556|cave|https://www.grottedicastellana.it/en/
baradla|Jaskinia Baradla|Baradla Cave|HU|20.5|48.46666667|cave|https://anp.hu/en
liberty-cave|Demianowska Jaskinia Wolności|Demänovská Cave of Liberty|SK|19.58194444|48.99861111|cave|https://www.ssj.sk/en/jaskyna/4-demanovska-cave-of-liberty
dobsinska|Dobszyńska Jaskinia Lodowa|Dobšiná Ice Cave|SK|20.29472222|48.87194444|cave|https://www.ssj.sk/en/jaskyna/6-dobsinska-ice-cave
punkva|Jaskinie Punkvy|Punkva Caves|CZ|16.72972222|49.37305556|cave|https://www.caves.cz/en/cave/punkva-caves
luray|Jaskinie Luray|Luray Caverns|US|-78.48380556|38.66430556|cave|https://luraycaverns.com/
kartchner|Jaskinie Kartchner|Kartchner Caverns|US|-110.343676|31.835566|cave|https://azstateparks.com/kartchner
harrisons|Jaskinia Harrisona|Harrison's Cave|BB|-59.57453|13.18517|cave|https://chukka.com/destinations/barbados/harrisons-cave/
lago-azul|Gruta do Lago Azul|Gruta do Lago Azul|BR|-56.5915|-21.1447|cave|https://www.imasul.ms.gov.br/monumento-natural-gruta-do-lago-azul/
marble-caves|Marmurowe Jaskinie|Marble Caves|CL|-72.60886445|-46.64570366|cave|https://chile.travel/en/where-to-go/destination/patagonia-and-antarctica/carretera-austral/
ngilgi|Jaskinia Ngilgi|Ngilgi Cave|AU|115.0342|-33.6422|cave|https://www.margaretriverbusselton.com/attractions/caves/ngilgi-cave
naracoorte|Jaskinie Naracoorte|Naracoorte Caves|AU|140.79763889|-37.03611111|cave|https://www.naracoortecaves.sa.gov.au/
zipaquira|Katedra Solna w Zipaquirá|Salt Cathedral of Zipaquirá|CO|-74.0093|5.01876|mine|https://www.catedraldesal.gov.co/
nemocon|Kopalnia Soli Nemocón|Nemocón Salt Mine|CO|-73.87732442|5.06395434|mine|https://www.minadesal.com/
consolidated|Consolidated Gold Mine|Consolidated Gold Mine|US|-83.97|34.53833333|mine|https://consolidatedgoldmine.com/
quincy|Kopalnia Quincy|Quincy Mine|US|-88.56972222|47.13833333|mine|https://quincymine.com/
britannia|Kopalnia Britannia|Britannia Mine|CA|-123.2044|49.6233|mine|https://www.britanniaminemuseum.ca/
bell-island|Kopalnia nr 2 na Bell Island|Bell Island No. 2 Mine|CA|-52.9474|47.6457|mine|https://www.bellislandminetour.com/
central-deborah|Kopalnia Central Deborah|Central Deborah Gold Mine|AU|144.2702|-36.765|mine|https://www.central-deborah.com/
old-timers|Old Timers Mine|Old Timers Opal Mine|AU|134.759531|-29.0087538|mine|https://www.oldtimersmine.com.au/
sado|Kopalnia Złota Sado|Sado Gold Mine|JP|138.2560014|38.0416936|mine|https://www.sado-kinzan.com/en/
iwami|Kopalnia Srebra Iwami Ginzan|Iwami Ginzan Silver Mine|JP|132.4375|35.10722222|mine|https://www.ginzan-wm.jp/en/
idrija|Kopalnia Rtęci Idrija|Idrija Mercury Mine|SI|14.022603|45.999639|mine|https://www.cudhg-idrija.si/en/
mezica|Podziemia Peca w Mežicy|Podzemlje Pece Mine|SI|14.84895759|46.51293656|mine|https://www.podzemljepece.com/en
kongsberg|Kopalnie Srebra Kongsberg|Kongsberg Silver Mines|NO|9.591|59.6291|mine|https://norskbergverksmuseum.no/en/
bex|Kopalnia Soli Bex|Bex Salt Mine|CH|7.0266153|46.2778513|mine|https://www.salz.ch/en/salz-erleben/bex-salt-mines'''
# Lascaux's original cave is closed; a replica does not belong in this catalogue.
ROWS='\n'.join(row for row in ROWS.splitlines() if not row.startswith('lascaux-iv|'))
def prepare():
 features=[]
 for row in ROWS.splitlines():
  key,pl,en,country,lon,lat,group,url=row.split('|')
  features.append(dict(type='Feature',properties=dict(id=key,name=pl,english=en,country=country,scope='poland' if country=='PL' else 'world',group=group,source=url,description='Turystyczna trasa podziemna. Sprawdź terminy i rezerwacje u operatora.',description_en='Tourist underground route. Check dates and reservations with the operator.'),geometry=dict(type='Point',coordinates=[float(lon),float(lat)])))
 path=Path(__file__).resolve().parents[1]/'data/challenges/underground-wyzwanie.json'
 path.write_text(json.dumps(dict(type='FeatureCollection',features=features,updated='2026-12-04'),ensure_ascii=False,indent=2)+'\n',encoding='utf-8');print('Underground:',len(features))
if __name__=='__main__':prepare()
