#!/usr/bin/env python3
"""Attach reproducible provenance to the single-GPU attention run."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import platform
import subprocess


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--binary", required=True, type=Path)
    parser.add_argument("--source", default=Path(__file__).with_name("cuda-attention.cu"), type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    data = json.loads(subprocess.check_output([str(args.binary.resolve())], text=True))
    data.update(schema=1, experiment="cuda-attention", utc=datetime.now(timezone.utc).isoformat(),
                source_sha256=hashlib.sha256(args.source.read_bytes()).hexdigest(),
                collector_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest())
    data["environment"].update(os=platform.system(), architecture=platform.machine())
    args.out.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
