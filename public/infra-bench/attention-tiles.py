#!/usr/bin/env python3
"""Measure materialized and blockwise attention on actual PyTorch CPU/MPS/CUDA."""
import argparse
import hashlib
import json
import math
import os
import platform
import random
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path

import torch


def hardware(device):
    if device == "cuda":
        return torch.cuda.get_device_name()
    if platform.system() == "Darwin":
        return subprocess.check_output(["sysctl", "-n", "machdep.cpu.brand_string"], text=True).strip()
    return platform.processor() or platform.machine()


def sync(device):
    if device == "mps":
        torch.mps.synchronize()
    elif device == "cuda":
        torch.cuda.synchronize()


def dense(q, k, v):
    scores = (q @ k.transpose(-1, -2)) / math.sqrt(q.size(-1))
    return scores.softmax(-1) @ v


def online(q, k, v, tile):
    """Rescale old and new sums into the same maximum's coordinate system."""
    out = torch.empty_like(q)
    scale = 1 / math.sqrt(q.size(-1))
    for start in range(0, q.size(-2), tile):
        q_block = q[..., start:start + tile, :]
        row_max = torch.full_like(q_block[..., :1], -math.inf)
        denominator = torch.zeros_like(row_max)
        numerator = torch.zeros_like(q_block)
        for key_start in range(0, k.size(-2), tile):
            k_block = k[..., key_start:key_start + tile, :]
            v_block = v[..., key_start:key_start + tile, :]
            scores = (q_block @ k_block.transpose(-1, -2)) * scale
            new_max = torch.maximum(row_max, scores.amax(-1, keepdim=True))
            correction = (row_max - new_max).exp()
            weights = (scores - new_max).exp()
            numerator = correction * numerator + weights @ v_block
            denominator = correction * denominator + weights.sum(-1, keepdim=True)
            row_max = new_max
        out[..., start:start + tile, :] = numerator / denominator
    return out


@torch.inference_mode()
def measure(device, length, args):
    generator = torch.Generator().manual_seed(args.seed + length)
    host = [torch.randn(1, 4, length, 32, generator=generator) for _ in range(3)]
    reference = dense(*(x.double() for x in host))
    q, k, v = [x.to(device) for x in host]
    variants = {"dense": lambda: dense(q, k, v), "tiled": lambda: online(q, k, v, args.tile)}
    samples = {name: [] for name in variants}
    errors = {}
    for name, run in variants.items():
        output = run().cpu().double()
        torch.testing.assert_close(output, reference, atol=1e-5, rtol=2e-4)
        errors[name] = (output - reference).abs().max().item()
        for _ in range(args.warmup):
            run()
        sync(device)
    for repeat in range(args.repeats):
        order = list(variants)
        if repeat % 2:
            order.reverse()
        for name in order:
            sync(device)
            start = time.perf_counter_ns()
            output = variants[name]()
            sync(device)
            samples[name].append((time.perf_counter_ns() - start) / 1e6)
            del output
    return {"device": device, "hardware": hardware(device), "length": length,
            "heads": 4, "head_dim": 32, "batch": 1, "dtype": "float32",
            "tile_q": args.tile, "tile_k": args.tile, "max_abs_error": errors,
            "largest_score_tensor_bytes": {
                "dense": 4 * 4 * length ** 2, "tiled": 4 * 4 * min(args.tile, length) ** 2},
            "samples_ms": samples}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--devices", nargs="+", choices=["cpu", "mps", "cuda"], default=["cpu"])
    parser.add_argument("--lengths", type=int, nargs="+", default=[128, 512, 1024])
    parser.add_argument("--tile", type=int, default=128)
    parser.add_argument("--repeats", type=int, default=9)
    parser.add_argument("--warmup", type=int, default=3)
    parser.add_argument("--seed", type=int, default=41)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if min(args.tile, args.repeats, args.warmup, *args.lengths) < 1:
        parser.error("lengths, tile, repeats and warmup must be positive")
    if "mps" in args.devices:
        if not torch.backends.mps.is_available():
            parser.error("MPS unavailable")
        if os.environ.get("PYTORCH_ENABLE_MPS_FALLBACK") == "1":
            parser.error("disable CPU fallback when measuring MPS")
    if "cuda" in args.devices and not torch.cuda.is_available():
        parser.error("CUDA unavailable")
    torch.set_num_threads(1)
    # Shuffle shape/device order, but compare both methods on identical inputs.
    cases = [(d, n) for d in args.devices for n in args.lengths]
    random.Random(args.seed).shuffle(cases)
    result = {"schema": 1, "experiment": "attention-tiles",
              "utc": datetime.now(timezone.utc).isoformat(), "source_sha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
              "environment": {"python": platform.python_version(), "torch": str(torch.__version__),
                              "os": platform.system(), "os_version": platform.mac_ver()[0] if platform.system() == "Darwin" else platform.release(),
                              "architecture": platform.machine(), "cpu_threads": torch.get_num_threads()},
              "timing": {"warmup_per_variant": args.warmup, "samples_per_variant": args.repeats,
                         "clock": "synchronized host perf_counter_ns", "order": "alternating dense/tiled order", "seed": args.seed},
              "cases": []}
    for device, length in cases:
        result["cases"].append(measure(device, length, args))
    args.out.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
