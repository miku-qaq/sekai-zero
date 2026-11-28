"""Package or verify the public chapter projects, excluding development outputs."""
import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1] / "public/infra-projects"

def pack(project, check):
    files = sorted(p for p in project.rglob("*") if p.is_file() and not any(
        part.startswith(".") or part in {"__pycache__", "build", "dist"}
        for part in p.relative_to(project).parts) and p.suffix != ".pyc")
    names = {p.relative_to(project).as_posix(): p for p in files}
    target = project.with_suffix(".zip")
    if not names:
        raise ValueError(f"Empty project {project}")
    if check:
        with ZipFile(target) as bundle:
            assert sorted(bundle.namelist()) == sorted(names), target
            for n, p in names.items():
                assert bundle.read(n) == p.read_bytes(), n
    else:
        with ZipFile(target, "w") as bundle:
            for n, p in names.items():
                entry = ZipInfo(n, date_time=(2026, 11, 28, 0, 0, 0))
                entry.compress_type = ZIP_DEFLATED
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                bundle.writestr(entry, p.read_bytes())
    print(f"{project.name}: {len(names)} files")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for folder in ("operators", "training", "experts"):
        pack(ROOT / folder, args.check)
