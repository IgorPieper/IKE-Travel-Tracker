import json,unittest,xml.etree.ElementTree as ET
from pathlib import Path
from src.branding import APP_VERSION
from scripts.build_store import store_icon,msix_version

class StorePackageTests(unittest.TestCase):
 def test_manifest_has_store_version_and_only_full_trust_capability(self):
  source=Path('packaging/microsoft-store/AppxManifest.xml.template').read_text(encoding='utf-8').replace('PACKAGE_VERSION',msix_version(APP_VERSION))
  root=ET.fromstring(source);ns={'p':'http://schemas.microsoft.com/appx/manifest/foundation/windows10','r':'http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities'}
  identity=root.find('p:Identity',ns)
  self.assertEqual(identity.get('Version'),msix_version(APP_VERSION));self.assertEqual(identity.get('ProcessorArchitecture'),'x64')
  self.assertEqual(root.find('p:Applications/p:Application',ns).get('Executable'),'Tracker Wyjazdow.exe')
  self.assertEqual([c.get('Name') for c in root.find('p:Capabilities',ns)],['runFullTrust'])
  self.assertEqual(json.loads(Path('packaging/microsoft-store/Store-Identity.json').read_text()),{'Name':'','Publisher':'','PublisherDisplayName':''})
 def test_native_icons_have_exact_dimensions(self):
  for w,h in [(44,44),(150,150),(50,50),(310,150),(300,300)]:
   image=store_icon(w,h);self.assertEqual(image.size,(w,h));self.assertEqual(image.mode,'RGBA')
 def test_msix_version_pads_valid_versions_and_rejects_invalid_components(self):
  self.assertEqual(msix_version('1.5'),'1.5.0.0')
  self.assertEqual(msix_version('1.4.2'),'1.4.2.0')
  for value in ('1..5','1.5.0.0.0','1.-5','1.65536','invalid'):
   with self.assertRaises(ValueError):msix_version(value)
if __name__=='__main__':unittest.main()
