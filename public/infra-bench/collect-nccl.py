#!/usr/bin/env python3
"""Execute the companion NCCL binary and write a host-anonymous benchmark record."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import platform
import subprocess


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--binary", required=True, type=Path)
    parser.add_argument("--source", default=Path(__file__).with_name("nccl-buckets.cu"), type=Path)
    parser.add_argument("--topology", required=True, choices=["PIX", "PXB", "PHB", "NODE", "SYS", "NVLink", "unknown"])
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    raw = subprocess.check_output([str(args.binary.resolve())], text=True)
    data = json.loads(raw)
    data.update(schema=1, experiment="nccl-buckets", utc=datetime.now(timezone.utc).isoformat(),
                source_sha256=hashlib.sha256(args.source.read_bytes()).hexdigest(),
                collector_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest())
    # Record selected algorithm/protocol overrides without recording endpoint or host identifiers.
    data["environment"].update(os=platform.system(), architecture=platform.machine(), topology=args.topology,
                               nccl_algo=os.environ.get("NCCL_ALGO") or "auto",
                               nccl_proto=os.environ.get("NCCL_PROTO") or "auto")
    for case in data["cases"]:
        assert case["checked_elements_per_rank"] * 4 == case["bytes_per_rank"]
        assert len(case["samples_ms"]) == data["timing"]["samples_per_variant"]
    args.out.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
