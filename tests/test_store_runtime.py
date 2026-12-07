import tempfile,unittest
from pathlib import Path
from src.runtime_paths import user_data_path,initialize_store_config,package_family_name

class StoreRuntimeTests(unittest.TestCase):
 def test_portable_paths_do_not_change(self):
  with tempfile.TemporaryDirectory() as folder:
   root=Path(folder)
   self.assertEqual(user_data_path(root),(root/'data/user',False))
 def test_store_identity_uses_stable_localstate_outside_versioned_install(self):
  with tempfile.TemporaryDirectory() as folder:
   base=Path(folder)
   first=user_data_path(base/'install-1','Example.App_abcd',base/'profile')
   second=user_data_path(base/'install-2','Example.App_abcd',base/'profile')
   self.assertEqual(first,second)
   self.assertEqual(first,(base/'profile/Packages/Example.App_abcd/LocalState',True))
 def test_preview_marker_is_separate_from_portable_data(self):
  with tempfile.TemporaryDirectory() as folder:
   root=Path(folder);(root/'microsoft-store.json').write_text('{}')
   self.assertEqual(user_data_path(root,local_app_data=root/'profile'),(root/'profile/IKETravelTrackerStore/UserData',True))
 def test_shipped_config_updates_but_keeps_manual_edits(self):
  with tempfile.TemporaryDirectory() as folder:
   root=Path(folder);source=root/'config/osiagniecia.csv';source.parent.mkdir();source.write_bytes(b'v1')
   destination=initialize_store_config(root,root/'profile');self.assertEqual(destination.read_bytes(),b'v1')
   source.write_bytes(b'v2');initialize_store_config(root,root/'profile');self.assertEqual(destination.read_bytes(),b'v2')
   destination.write_bytes(b'my edits');source.write_bytes(b'v3');initialize_store_config(root,root/'profile')
   self.assertEqual(destination.read_bytes(),b'my edits')
if __name__=='__main__':unittest.main()
