"""Run one curriculum stage. Distributed modes can use torchrun with a loopback rendezvous on one host."""
import argparse
from contextlib import nullcontext
import os
from pathlib import Path

import torch
import torch.distributed as dist

from model import check_attention
from ring import verify
from strategies import pipeline, replicas_step, sharded, single


def main():
    p = argparse.ArgumentParser(__doc__)
    p.add_argument("stage", choices=["single", "checkpoint", "amp", "ring", "dp", "tp",
                                    "pipeline", "shard", "mesh"])
    p.add_argument("--device", choices=["cpu", "cuda"], default="cpu")
    p.add_argument("--trace-dir", type=Path, help="save a Chrome trace per rank")
    args = p.parse_args()
    torch.set_num_threads(1)
    distributed = args.stage not in ("single", "checkpoint", "amp")
    device = torch.device(args.device)
    if args.device == "cuda":
        torch.cuda.set_device(int(os.getenv("LOCAL_RANK", "0")))
        if args.stage == "amp" and not torch.cuda.is_bf16_supported():
            p.error("the AMP lab requires a BF16-capable CUDA device or --device cpu")
    if distributed:
        dist.init_process_group("nccl" if args.device == "cuda" else "gloo")
    rank = dist.get_rank() if distributed else 0
    try:
        activities = [torch.profiler.ProfilerActivity.CPU]
        if args.device == "cuda":
            activities.append(torch.profiler.ProfilerActivity.CUDA)
        profile = torch.profiler.profile(activities=activities, record_shapes=True) if args.trace_dir else nullcontext()
        with profile as trace, torch.profiler.record_function("project_b_" + args.stage):
            if args.stage == "ring":
                verify(device)
                info = "five message lengths, compared with backend SUM"
            elif args.stage in ("dp", "tp", "mesh"):
                world = dist.get_world_size()
                if args.stage == "mesh" and world != 4:
                    raise ValueError("mesh requires 4 ranks for DP=2 x TP=2")
                tp = 1 if args.stage == "dp" else (world if args.stage == "tp" else 2)
                info = replicas_step(device, tp)
            elif args.stage == "pipeline":
                info = pipeline(device)
            elif args.stage == "shard":
                info = sharded(device)
            else:
                check_attention(device)
                info = single(device, recompute=args.stage == "checkpoint", amp=args.stage == "amp")
        if args.trace_dir:
            args.trace_dir.mkdir(parents=True, exist_ok=True)
            trace.export_chrome_trace(str(args.trace_dir / f"{args.stage}-rank{rank}.json"))
        if distributed:
            dist.barrier()
        if rank == 0:
            print(f"PASS {args.stage}: {info}")
    finally:
        if distributed:
            dist.destroy_process_group()


if __name__ == "__main__":
    main()
