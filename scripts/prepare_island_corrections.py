"""Align Scottish island regions and the country coast with ONS land boundaries.

Input: geoBoundaries GBR ADM2 (ONS, 2019; Open Government Licence v3.0).
Download to .local/boundaries/gbr-adm2.geojson before running.
"""
import gzip
import json
from pathlib import Path
from shapely.geometry import shape, mapping
from shapely.ops import unary_union
from prepare_coastal_basemap import svg_path

ROOT = Path(__file__).resolve().parents[1]
CORRECTIONS = {'ne:GBR-2744': 'Orkney Islands', 'ne:GBR-2747': 'Shetland Islands',
               'ne:GBR-2772': 'Na h-Eileanan Siar'}


def write(path, data):
    raw = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()
    path.write_bytes(gzip.compress(raw, mtime=0) if path.suffix == '.gz' else raw)


def main():
    maps = ROOT/'data/maps'
    source = json.loads((ROOT/'.local/boundaries/gbr-adm2.geojson').read_bytes())
    regions = json.loads(gzip.decompress((maps/'rejony.json.gz').read_bytes()))
    old, new = [], []
    for feature in regions['features']:
        name = CORRECTIONS.get(feature['properties']['id'])
        if not name: continue
        geometry = shape(next(f['geometry'] for f in source['features'] if f['properties']['shapeName'] == name))
        assert geometry.is_valid and not geometry.is_empty
        old.append(shape(feature['geometry'])); new.append(geometry)
        feature['geometry'] = mapping(geometry)
    base = json.loads(gzip.decompress((maps/'podklad.json.gz').read_bytes()))
    countries = json.loads((maps/'mapa.json').read_bytes())
    country = next(row for row in countries['panstwo'] if row[5] == 'GB')
    feature = next(f for f in base['features'] if f['properties'].get('country_id') == country[0])
    old_islands = unary_union(old)
    land = shape(feature['geometry'])
    parts = list(land.geoms) if land.geom_type == 'MultiPolygon' else [land]
    keep = [part for part in parts if part.intersection(old_islands).area < part.area*.5]
    geometry = unary_union(keep+new)
    assert geometry.is_valid and not geometry.is_empty
    feature['geometry'] = mapping(geometry); country[2] = svg_path(feature['geometry'])
    write(maps/'rejony.json.gz', regions); write(maps/'podklad.json.gz', base); write(maps/'mapa.json', countries)
    (maps/'wyspy-zrodla.json').write_text(json.dumps({
        'prepared': '2026-12-02', 'regions': CORRECTIONS,
        'source': 'Office for National Statistics, 2019, via geoBoundaries GBR ADM2',
        'url': 'https://github.com/wmgeolab/geoBoundaries/tree/main/releaseData/gbOpen/GBR/ADM2',
        'licence': 'Open Government Licence v3.0',
        'attribution': 'Contains public sector information licensed under the Open Government Licence v3.0.',
        'licenceUrl': 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'
    }, ensure_ascii=False, indent=2), encoding='utf-8')
    print('Aligned', len(new), 'island groups and the UK coastline')


if __name__ == '__main__': main()
