"""python3 research-replay.py nccl-results.json --bytes 1048576"""
import argparse
import json
import math
import statistics
from pathlib import Path


def analyze(record, size):
    cases = {}
    for case in record["cases"]:
        buckets = case["buckets"]
        if case["bytes_per_rank"] != size or buckets not in (1, 16):
            continue
        if buckets in cases:
            raise ValueError(f"ambiguous repeat: multiple {buckets}-bucket cases for {size} bytes")
        cases[buckets] = case
    if 1 not in cases or 16 not in cases:
        raise ValueError("expected the 1- and 16-bucket experiments for this payload")
    one, many = (cases[b]["samples_ms"] for b in (1, 16))
    if not one or len(one) != len(many):
        raise ValueError("the paired rounds must have equal, nonzero length")
    if any(not math.isfinite(v) or v <= 0 for v in one + many):
        raise ValueError("timings must be finite positive milliseconds")
    differences = [b - a for a, b in zip(one, many)]
    return len(one), statistics.median(one), statistics.median(many), statistics.median(differences)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("record", type=Path)
    p.add_argument("--bytes", type=int, default=1048576)
    args = p.parse_args()
    rounds, a, b, d = analyze(json.loads(args.record.read_text()), args.bytes)
    print(f"rounds={rounds} one_bucket_ms={a:.6f} sixteen_buckets_ms={b:.6f} paired_delta_ms={d:.6f}")
