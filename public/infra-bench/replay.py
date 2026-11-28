#!/usr/bin/env python3
"""Replay measurements without a GPU. Run in a directory containing raw JSON & sources."""
import argparse
from hashlib import sha256
import json
import math
from pathlib import Path
from statistics import median


def percentile(values, fraction):
    ordered = sorted(values)
    pos = (len(ordered) - 1) * fraction
    lo, hi = math.floor(pos), math.ceil(pos)
    return ordered[lo] + (pos - lo) * (ordered[hi] - ordered[lo])


def replay(directory):
    records = [
        ("attention-results.json", "attention-tiles.py", None),
        ("cuda-results.json", "cuda-attention.cu", "collect-cuda.py"),
        ("nccl-results.json", "nccl-buckets.cu", "collect-nccl.py"),
    ]
    for filename, source, collector in records:
        data = json.loads((directory / filename).read_text())
        assert data['source_sha256'] == sha256((directory / source).read_bytes()).hexdigest(), source
        if collector:
            assert data['collector_sha256'] == sha256((directory / collector).read_bytes()).hexdigest(), collector
        for case in data["cases"]:
            if "buckets" in case:
                assert case["checked_elements_per_rank"] * 4 == case["bytes_per_rank"]
                assert case["bytes_per_rank"] % case["buckets"] == 0
                series = {f'{case["buckets"]} buckets': case["samples_ms"]}
                label = f'{case["bytes_per_rank"]} B'
            else:
                assert all(0 <= e <= 1e-5 for e in case["max_abs_error"].values())
                series = case["samples_ms"]
                label = f'{case.get("device", "cuda")} S={case["length"]}'
            for name, samples in series.items():
                assert len(samples) == data["timing"]["samples_per_variant"]
                assert all(math.isfinite(v) and v > 0 for v in samples)
                print(f'{filename:22s} {label:18s} {name:12s} '
                      f'median={median(samples):.4f} ms  IQR=[{percentile(samples,.25):.4f},'
                      f' {percentile(samples,.75):.4f}]')

    ddp = json.loads((directory / "ddp-results.json").read_text())
    assert ddp["source_sha256"] == sha256((directory / "ddp-buckets.py").read_bytes()).hexdigest()
    for case in ddp["cases"]:
        times = case["samples_ms"]
        assert len(times) == 9 and all(math.isfinite(t) and t > 0 for t in times)
        assert 0 <= case["max_abs_error"] < 1e-7
        for events in case["trace_by_rank"]:
            assert sum(e["bytes"] for e in events) == ddp["model"]["gradient_bytes_per_rank"]
            assert all(0 <= e["ready_ms"] <= e["done_ms"] for e in events)
        print(f'DDP cap={case["bucket_cap_mb"]} MiB median={median(times):.4f} ms, '
              f'{len(case["trace_by_rank"][0])} buckets on rank 0')
    for name, source, collector in [("cuda-trace.json", "cuda-attention.cu", "extract-trace.py"),
                                    ("nccl-trace.json", "nccl-buckets.cu", "extract-nccl-trace.py")]:
        run = json.loads((directory / name).read_text())
        assert run["source_sha256"] == sha256((directory / source).read_bytes()).hexdigest()
        assert run["collector_sha256"] == sha256((directory / collector).read_bytes()).hexdigest()
        assert all(e["duration_us"] > 0 and e["start_us"] >= 0 for e in run["events"])
        print(f'{name}: {len(run["events"])} kernel activities')
    softmax = json.loads((directory / "row-softmax-check.json").read_text())
    source = directory / "row-softmax.cu"
    if not source.exists():
        source = directory.parent / "infra-labs" / "row-softmax.cu"
    assert softmax["source_sha256"] == sha256(source.read_bytes()).hexdigest()
    assert any(line.startswith("PASS row-softmax CUDA") for line in softmax["output"])
    print("PASS published checks, sample arithmetic and source fingerprints")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", nargs="?", type=Path, default=Path(__file__).resolve().parent)
    replay(parser.parse_args().directory)
