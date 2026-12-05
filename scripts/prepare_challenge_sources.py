"""Collect challenge data references for the Settings Information page."""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

# Only aggregate datasets and dependencies belong in app-wide credits.
# Individual landmark research links remain in their preparation catalogues.
# Imported special maps own their credits and never enter this registry.
REFERENCES = [
 ('libraries','Biblioteki','Libraries',[
  ('MapLibre GL JS','https://maplibre.org/'),
  ('PMTiles','https://docs.protomaps.com/pmtiles/'),
  ('ReportLab','https://www.reportlab.com/'),
  ('python-docx','https://python-docx.readthedocs.io/'),
  ('Pillow','https://python-pillow.org/'),
 ]),
 ('map-data','Dane map','Map data',[
  ('Natural Earth · borders, basemap and shaded relief · public domain','https://www.naturalearthdata.com/'),
  ('Overture Maps','https://overturemaps.org/attribution/'),
  ('© OpenStreetMap contributors · ODbL','https://www.openstreetmap.org/copyright'),
  ('PRG','https://www.geoportal.gov.pl/pl/dane/panstwowy-rejestr-granic-prg/'),
  ('geoBoundaries · © OpenStreetMap contributors · ODbL / CC BY','https://www.geoboundaries.org/'),
  ('Eurostat GISCO · © EuroGeographics for the administrative boundaries','https://ec.europa.eu/eurostat/web/gisco/geodata/statistical-units'),
  ('Adapted from Statistics Canada, Census division boundaries, 2021',None),
  ('OCHA Ukraine COD-AB v05, 2025',None),
  ('BDOT10k','https://www.geoportal.gov.pl/pl/dane/baza-danych-obiektow-topograficznych-bdot10k/'),
  ('GRID3 / CIESIN · CC BY-SA 4.0','https://data.grid3.org/'),
  ('Warszawa · andilabs','https://github.com/andilabs/warszawa-dzielnice-geojson'),
  ('Gdańsk · districts and coastline · CC BY','https://ckan.multimediagdansk.pl/dataset/granice-dzielnic-w-gdansku'),
  ('Urząd Miejski Wrocławia · granice osiedli','https://gis.um.wroc.pl/osiedla/'),
  ('Office for National Statistics, via geoBoundaries · Contains public sector information licensed under the Open Government Licence v3.0',
   'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'),
  ('Marine Regions · IHO Sea Areas v3 (2018) · CC BY 4.0','https://www.marineregions.org/sources.php'),
  ('BODC / SeaVoX Sea Areas v19 (2023) · CC BY 4.0','https://doi.org/10.14284/590'),
 ]),
 ('challenge-data','Zbiory danych wyzwań','Challenge datasets',[
  ('GDOŚ · Geoserwis','https://www.gov.pl/web/gdos/dostep-do-danych-geoprzestrzennych'),
  ('Lighthouses · Wikidata / AIDB · CC0','https://aidb.si/d/lighthouses'),
  ('Hewelion · Visit Gdańsk','https://visitgdansk.com/pl/pl/lew-hewelion'),
  ('Wikidata · Castlemap dataset','https://github.com/Flightmussy/castlemap-dataset'),
  ('Zamki.net.pl · GPS','http://zamki.net.pl/gps.php'),
  ('Dziki Krynicy Morskiej · mapa','https://ic2travel.pl/dziki-krynica'),
  ('Kalwaria Wejherowska · panorama','https://www.wejherowo.pl/kalwaria360/'),
  ('WroMap · catalogue','https://wromap.pl/pl/ile/'),
 ]),
]

def reference_key(url):
 from urllib.parse import urlsplit
 parsed=urlsplit(url)
 return parsed.netloc.lower().removeprefix('www.')+parsed.path.rstrip('/')+('?' + parsed.query if parsed.query else '')

def source_groups():
 groups=[];seen=set()
 for key,pl,en,references in REFERENCES:
  sources=[]
  for name,url in references:
   identifier=reference_key(url) if url else name.casefold()
   if identifier in seen:continue
   seen.add(identifier);sources.append(dict(name=name,**({'url':url} if url else {})))
  if sources:groups.append(dict(id=key,name=pl,english=en,sources=sources))
 return groups

def prepare():
 groups=source_groups()
 (ROOT/'data/challenges/zrodla-wyzwan.json').write_text(json.dumps(groups,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 print('Source groups:',len(groups),'; references:',sum(len(group['sources']) for group in groups))
if __name__=='__main__':prepare()
