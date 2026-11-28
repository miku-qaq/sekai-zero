"""Check archived sources, then recompute the paired-round medians and throughput."""
import hashlib
import json
import math
import statistics
from pathlib import Path

root = Path(__file__).resolve().parent
data = json.loads((root / "observations.json").read_text())
for filename, digest in data["source_sha256"].items():
    if hashlib.sha256((root / filename).read_bytes()).hexdigest() != digest:
        raise ValueError("Source has changed: " + filename)

methods = {"strided", "contiguous", "shared", "register", "vector", "pipeline", "cuBLAS"}
if set(data["samples_ms"]) != methods:
    raise ValueError("Missing or unexpected measurement series")

m, n, k = data["shape_mnk"]
for name, samples in data["samples_ms"].items():
    if len(samples) != 9 or not all(math.isfinite(t) and t > 0 for t in samples):
        raise ValueError("Invalid samples for " + name)
    elapsed = statistics.median(samples)
    print(f"{name:12} {elapsed:.6f} ms {2*m*n*k/(elapsed*1e6):.2f} GFLOP/s")

print("sm_61 static code resources")
for name, resource in data["assembly"]["resources"].items():
    print(f"{name:12} {resource['registers_per_thread']:2} registers/thread, "
          f"{resource['static_shared_bytes_per_block']:4} shared bytes/block, "
          f"{resource['static_ldg_e_128_sites']} LDG.E.128 instruction sites")
