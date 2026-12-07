"""Prepare an isolated Microsoft Store kit without inventing a Store identity."""
import argparse
import hashlib
import json
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from src import atlas
from PIL import Image, ImageDraw


def msix_version(version):
    parts = version.split('.')
    if not 1 <= len(parts) <= 4 or any(not part.isascii() or not part.isdecimal() or int(part) > 65535 for part in parts):
        raise ValueError('Invalid MSIX version: ' + version)
    return '.'.join([str(int(part)) for part in parts] + ['0'] * (4-len(parts)))


def store_icon(width, height):
    """Draw a native compass asset; no fonts or external artwork are embedded."""
    scale = 4
    image = Image.new('RGBA', (width * scale, height * scale))
    draw = ImageDraw.Draw(image)
    size = min(width, height) * scale
    cx, cy = width * scale / 2, height * scale / 2
    def box(radius):
        return (cx-radius, cy-radius, cx+radius, cy+radius)
    draw.ellipse(box(size*.45), fill='#342b49', outline='#bd9bff', width=max(1,int(size*.025)))
    draw.ellipse(box(size*.35), fill='#1b2230', outline='#8e83a6', width=max(1,int(size*.012)))
    draw.polygon([(cx,cy-size*.29),(cx+size*.1,cy+size*.08),(cx,cy),(cx-size*.1,cy-size*.08)], fill='#ed6677')
    draw.polygon([(cx,cy+size*.29),(cx-size*.1,cy-size*.08),(cx,cy),(cx+size*.1,cy+size*.08)], fill='#b9def3')
    draw.ellipse(box(size*.035), fill='#ffffff')
    for dx, dy in [(0,-.39),(0,.39),(-.39,0),(.39,0)]:
        x,y=cx+size*dx,cy+size*dy
        radius=size*.014
        draw.ellipse((x-radius,y-radius,x+radius,y+radius),fill='#e9eaf4')
    return image.resize((width,height),Image.Resampling.LANCZOS)


def prepare(executable, destination):
    executable=Path(executable).resolve()
    if not executable.is_file():
        raise FileNotFoundError(executable)
    destination=Path(destination).resolve()
    destination.mkdir(parents=True,exist_ok=True)
    staging=Path(tempfile.mkdtemp(prefix='store-preparation-',dir=ROOT/'.build-windows'))
    kit=staging/'IKE Travel Tracker - Microsoft Store'
    payload=kit/'Package'
    payload.mkdir(parents=True)
    files={filename for filename,_ in atlas.ASSETS.values()}
    files.update(('data/maps/miejscowosci.sqlite3','data/maps/miasta-swiat.sqlite3',
                  'data/maps/hydrografia.sqlite3','data/maps/podregiony.sqlite3',
                  'config/osiagniecia.csv','README.md','LICENSE.md','CHANGELOG.md'))
    assert not any(name.startswith('data/user/') for name in files)
    for name in sorted(files):
        target=payload/name
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(ROOT/name,target)
    shutil.copyfile(executable,payload/'Tracker Wyjazdow.exe')
    (payload/'microsoft-store.json').write_text(json.dumps({'channel':'microsoft-store','version':atlas.APP_VERSION})+'\n',encoding='utf-8')
    package_version=msix_version(atlas.APP_VERSION)
    for source in (ROOT/'packaging/microsoft-store').iterdir():
        if source.is_file():
            text=source.read_text(encoding='utf-8').replace('PACKAGE_VERSION',package_version).replace('APP_VERSION',atlas.APP_VERSION)
            (kit/source.name).write_text(text,encoding='utf-8-sig' if source.suffix=='.ps1' else 'utf-8')
    assets=payload/'Assets'
    assets.mkdir()
    for name,width,height in [('Square44x44Logo',44,44),('Square150x150Logo',150,150),('StoreLogo',50,50),('Wide310x150Logo',310,150)]:
        store_icon(width,height).save(assets/(name+'.png'),optimize=True)
    listing=kit/'Store-Art'
    listing.mkdir()
    store_icon(300,300).save(listing/'Store-Icon-300.png',optimize=True)
    (kit/'Screenshots').mkdir()
    audit=ROOT/'docs/accessibility/audit-2026-12-07.md'
    if audit.exists():
        shutil.copyfile(audit,kit/'Accessibility-Report.md')
    polish='''IKE Travel Tracker - zestaw do Microsoft Store

To zestaw przygotowawczy. Nie wysylaj tego ZIP-a do Partner Center.
Najpierw zarezerwuj aplikacje w Microsoft Partner Center, a nastepnie wpisz
trzy wartosci z Product identity do Store-Identity.json i uruchom CREATE-MSIX.cmd.
Powstanie finalny plik .msix w folderze Upload. Skrypt wymaga Windows SDK.
Mozesz tez przekazac te trzy wartosci autorowi prac nad projektem, aby
przygotowal finalny MSIX na tym komputerze.

START-HERE.txt zawiera instrukcje. Listing.en.md to propozycja opisu,
Privacy-Policy.en.html to przygotowana polityka prywatnosci do sprawdzenia
i zamieszczenia pod publicznym adresem. Screenshots zawiera czyste zrzuty
aplikacji bez Twoich danych. Store-Art zawiera ikone do formularza.

Pakiet nie jest jeszcze zgloszony do certyfikacji i nie ma przypisanej
tozsamosci ze Store. Dotychczasowy przenosny ZIP Windows zostaje bez zmian.
'''
    (kit/'CZYTAJ-NAJPIERW.txt').write_text(polish,encoding='utf-8-sig')
    (destination/'CZYTAJ-NAJPIERW.txt').write_text(polish,encoding='utf-8-sig')
    return kit, destination/f'IKE-Travel-Tracker-{atlas.APP_VERSION}-Microsoft-Store-Preparation.zip'


def archive_kit(kit, destination):
    with zipfile.ZipFile(destination,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
        for path in sorted(kit.rglob('*')):
            if path.is_file():
                archive.write(path, str(Path(kit.name)/path.relative_to(kit)))
    with zipfile.ZipFile(destination) as archive:
        bad=archive.testzip()
        if bad:raise RuntimeError('Invalid archive member: '+bad)
    digest=hashlib.sha256(destination.read_bytes()).hexdigest()
    destination.with_suffix('.zip.sha256').write_text(digest+'  '+destination.name+'\n',encoding='utf-8')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--executable',default=str(ROOT/'.build-windows/dist-store/Tracker Wyjazdow.exe'))
    parser.add_argument('--destination',default=str(ROOT/'wydanie/Microsoft-Store'))
    args=parser.parse_args()
    kit,archive=prepare(args.executable,args.destination)
    archive_kit(kit,archive)
    print('Preparation directory:',kit)
    print('Preparation ZIP:',archive)
    print('Final MSIX requires the three identity values from Partner Center.')
