"""Build a portable teaching experiment bundle or check its content against the site."""
import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


def artifacts(root):
    folder = root / "public" / "infra-bench"
    entries = {p.name: p for p in folder.iterdir() if p.is_file() and p.suffix in (".py", ".cu", ".json")}
    entries["row-softmax.cu"] = root / "public" / "infra-labs" / "row-softmax.cu"
    return entries


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    entries = artifacts(root)
    path = root / "public" / "infra-bench" / "benchmark-pack.zip"
    if args.check:
        with ZipFile(path) as bundle:
            assert len(bundle.namelist()) == len(entries) and set(entries) == set(bundle.namelist())
            for name, file in entries.items():
                assert bundle.read(name) == file.read_bytes(), name
        print(f"PASS bundle: {len(entries)} exact source/data files")
        return
    with ZipFile(path, "w", compression=ZIP_DEFLATED) as bundle:
        for name in sorted(entries):
            entry = ZipInfo(name, date_time=(2026, 11, 28, 0, 0, 0))
            entry.compress_type = ZIP_DEFLATED
            entry.external_attr = 0o100644 << 16
            bundle.writestr(entry, entries[name].read_bytes())
    print(path.name, len(entries))


if __name__ == "__main__":
    main()
