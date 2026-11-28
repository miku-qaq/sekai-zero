#!/usr/bin/env python3
"""Extract anonymous kernel events from a focused nvprof CSV (--normalized-time-unit us)."""
import argparse
import csv
from decimal import Decimal
from hashlib import sha256
import json
from pathlib import Path


def extract(path, source):
    lines = path.read_text().splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith('"Start","Duration",'))
    reader = csv.DictReader(lines[start:])
    units = next(reader)
    if units["Start"] != "us" or units["Duration"] != "us":
        raise ValueError("trace must use --normalized-time-unit us")
    rows = list(reader)
    if len(rows) != 4 or "normalize(" not in rows[1]["Name"] or "tiled(" not in rows[3]["Name"]:
        raise ValueError("expected the four kernels from this Pascal/cuBLAS build; inspect a different backend's raw trace directly")
    epoch = Decimal(rows[0]["Start"])
    return {"schema":1, "experiment":"cuda-attention-trace", "length":1024,
            "source_sha256":sha256(source.read_bytes()).hexdigest(),
            "collector_sha256":sha256(Path(__file__).read_bytes()).hexdigest(),
            "events":[{"stage":stage, "name":row["Name"], "start_us":float(Decimal(row["Start"])-epoch),
                       "duration_us":float(row["Duration"]), "grid":[int(row[f"Grid {axis}"]) for axis in "XYZ"],
                       "block":[int(row[f"Block {axis}"]) for axis in "XYZ"], "registers_per_thread":int(row["Registers Per Thread"])}
                      for row,stage in zip(rows, ["QK","softmax","PV","tiled"])]}


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trace", type=Path)
    parser.add_argument("--source",type=Path,default=Path(__file__).with_name("cuda-attention.cu"))
    parser.add_argument("--out",type=Path,required=True)
    args=parser.parse_args()
    args.out.write_text(json.dumps(extract(args.trace,args.source),indent=2)+"\n")
