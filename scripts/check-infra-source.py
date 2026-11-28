"""Verify pinned upstream bytes and every annotated line in the source reader."""

import argparse
import hashlib
import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent


def upstream(relative, cache):
    if cache:
        return (cache / relative).read_bytes()
    request = Request(
        "https://raw.githubusercontent.com/" + relative.as_posix(),
        headers={"User-Agent": "MIKU-AI-Infra-Lab/source-reader"},
    )
    with urlopen(request, timeout=35) as response:
        return response.read()


def validate_file(job):
    trail, path, digest, cache = job
    relative = Path(trail["repo"]) / trail["commit"] / path
    data = upstream(relative, cache)
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"{relative}: upstream SHA-256 mismatch")
    source = data.decode("utf-8").splitlines()
    rows = [row for step in trail["steps"] if step["file"] == path for row in step["lines"]]
    if not rows:
        raise ValueError(f"{relative}: unused source file")
    for row in rows:
        n = row["number"]
        if not 1 <= n <= len(source) or source[n - 1].strip() != row["code"]:
            raise ValueError(f"{relative}:{n}: source line differs from annotation")
    return len(rows)


def validate_license(trail, cache):
    relative = Path(trail["repo"]) / trail["commit"] / trail["licensePath"]
    data = upstream(relative, cache)
    local = ROOT / "public/infra-source" / (trail["id"] + "-license.txt")
    if not data or data not in local.read_bytes():
        raise ValueError(f"{relative}: local redistribution notice lacks upstream license")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache-root", type=Path, help="offline tree OWNER/REPO/COMMIT/PATH")
    args = parser.parse_args()
    output = subprocess.check_output(
        ["node", "--experimental-strip-types", "--input-type=module", "-e",
         'import {sourceTrails} from "./content/infra/source-trails.ts";'
         'process.stdout.write(JSON.stringify(sourceTrails))'],
        text=True,
        cwd=ROOT,
    )
    trails = json.loads(output)
    jobs = []
    for trail in trails:
        if {s["file"] for s in trail["steps"]} != set(trail["files"]):
            raise ValueError(f'{trail["id"]}: file inventory and step paths differ')
        jobs.extend((trail, path, digest, args.cache_root) for path, digest in trail["files"].items())
    with ThreadPoolExecutor(max_workers=4) as workers:
        rows = sum(workers.map(validate_file, jobs))
        for future in [workers.submit(validate_license, t, args.cache_root) for t in trails]:
            future.result()
    steps = sum(len(trail["steps"]) for trail in trails)
    print(f"Verified {len(trails)} pinned projects, {len(trails)} licenses, {len(jobs)} source files, {steps} steps, {rows} cited code lines.")


if __name__ == "__main__":
    main()
