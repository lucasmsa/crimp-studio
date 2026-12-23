"""Downloads The Way Up (CC BY 4.0, doi 10.5281/zenodo.15196867) without its 20 GB of large videos. Run again to resume."""
import os
from remotezip import RemoteZip

URL = 'https://zenodo.org/api/records/15196867/files/dataset.zip/content'
OUT = os.path.realpath(os.path.join(os.path.dirname(__file__), 'data/the-way-up'))

with RemoteZip(URL, support_suffix_range=False) as archive:
    for item in archive.infolist():
        path = os.path.realpath(os.path.join(OUT, item.filename))
        if item.is_dir() or '_large' in item.filename:
            continue
        if not path.startswith(OUT + os.sep):
            raise ValueError(item.filename)
        if os.path.exists(path) and os.path.getsize(path) == item.file_size:
            continue
        print(item.filename, flush=True)
        archive.extract(item, OUT)
