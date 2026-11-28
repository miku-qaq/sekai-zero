"""Pack the offline book or read its single HTML entry. Binary data uses stdin/stdout."""

import io
import sys
from zipfile import ZIP_STORED, ZipFile, ZipInfo


def pack(html):
    output = io.BytesIO()
    # Fix all platform metadata. Storing the small book also avoids differences
    # between deflate library versions when reproducing the released bytes.
    entry = ZipInfo("reader.html", date_time=(1980, 1, 1, 0, 0, 0))
    entry.create_system = 3
    entry.external_attr = 0o100644 << 16
    entry.compress_type = ZIP_STORED
    with ZipFile(output, "w") as archive:
        archive.writestr(entry, html)
    return output.getvalue()


def unpack(data):
    with ZipFile(io.BytesIO(data)) as archive:
        if archive.namelist() != ["reader.html"]:
            raise ValueError("Expected reader.html as the only ZIP entry")
        return archive.read("reader.html")  # Reading the full entry checks its CRC.


if __name__ == "__main__":
    if sys.argv[1:] not in (["pack"], ["unpack"]):
        raise SystemExit("Usage: infra-source-archive.py pack|unpack < input > output")
    operation = pack if sys.argv[1] == "pack" else unpack
    sys.stdout.buffer.write(operation(sys.stdin.buffer.read()))
