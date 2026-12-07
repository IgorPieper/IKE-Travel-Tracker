"""Keep portable data beside the app and Store data outside its read-only package."""
import ctypes
import hashlib
import os
import shutil
from pathlib import Path


def package_family_name():
    if os.name != "nt":
        return None
    api = ctypes.WinDLL("kernel32", use_last_error=True).GetCurrentPackageFamilyName
    api.argtypes = [ctypes.POINTER(ctypes.c_uint32), ctypes.c_wchar_p]
    api.restype = ctypes.c_long
    length = ctypes.c_uint32()
    result = api(ctypes.byref(length), None)
    if result == 15700:  # APPMODEL_ERROR_NO_PACKAGE_IDENTITY
        return None
    if result != 122:  # ERROR_INSUFFICIENT_BUFFER
        raise OSError(result, "Cannot read the Windows package identity")
    buffer = ctypes.create_unicode_buffer(length.value)
    result = api(ctypes.byref(length), buffer)
    if result:
        raise OSError(result, "Cannot read the Windows package identity")
    return buffer.value


def user_data_path(root, family=None, local_app_data=None):
    """The marker also permits testing the Store payload without registering it."""
    root = Path(root)
    store = bool(family) or (root / "microsoft-store.json").is_file()
    if not store:
        return root / "data" / "user", False
    base = local_app_data or os.environ.get("LOCALAPPDATA")
    if not base:
        raise RuntimeError("Windows LocalAppData is unavailable")
    base = Path(base)
    if family:
        return base / "Packages" / family / "LocalState", True
    return base / "IKETravelTrackerStore" / "UserData", True


def initialize_store_config(root, user_data):
    """Update shipped definitions only if the user has not edited their copy."""
    source = Path(root) / "config" / "osiagniecia.csv"
    destination = Path(user_data) / "config" / "osiagniecia.csv"
    stamp = destination.with_suffix(".shipped.sha256")
    destination.parent.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    previous = stamp.read_text(encoding="ascii").strip() if stamp.exists() else None
    if not destination.exists() or (previous and hashlib.sha256(destination.read_bytes()).hexdigest() == previous):
        shutil.copyfile(source, destination)
    stamp.write_text(digest, encoding="ascii")
    return destination
