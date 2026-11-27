"""Run with torchrun, one process per device. A CPU/Gloo control is available."""
import argparse
from datetime import timedelta
import os
from statistics import median
from time import perf_counter

import torch
import torch.distributed as dist


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backend", choices=["gloo", "hccl", "nccl"], required=True)
    args = parser.parse_args()
    local_rank = int(os.environ["LOCAL_RANK"])
    if args.backend == "hccl":
        import torch_npu  # registers the NPU backend
        accelerator = torch_npu.npu
        device = torch.device("npu", local_rank)
    elif args.backend == "nccl":
        accelerator = torch.cuda
        device = torch.device("cuda", local_rank)
    else:
        accelerator = None
        device = torch.device("cpu")
    if accelerator is not None:
        accelerator.set_device(device)

    dist.init_process_group(args.backend, timeout=timedelta(seconds=90))
    try:
        rank, world = dist.get_rank(), dist.get_world_size()
        if world != 2:
            raise ValueError("Launch exactly two ranks for this exercise.")
        local = torch.empty(16384, dtype=torch.float32, device=device)
        durations = []
        for trial in range(8):
            local.fill_(rank + 1)
            dist.barrier()
            if accelerator is not None:
                accelerator.synchronize()
            start = perf_counter()
            dist.all_reduce(local, op=dist.ReduceOp.SUM)
            if accelerator is not None:
                accelerator.synchronize()
            elapsed_ms = (perf_counter() - start) * 1000
            # Timing ends before device-to-host validation and the MAX reduction.
            if not torch.equal(local.cpu(), torch.full((local.numel(),), 3.0)):
                raise AssertionError("a reduced element differs from the CPU reference")
            max_ms = torch.tensor([elapsed_ms], dtype=torch.float32, device=device)
            dist.all_reduce(max_ms, op=dist.ReduceOp.MAX)
            if trial > 0:
                durations.append(max_ms.item())
        if rank == 0:
            print(f"PASS backend={args.backend} ranks={world} elements={local.numel()} "
                  f"input_bytes_per_rank={local.numel() * local.element_size()}")
            print(f"median of max rank wall times={median(durations):.4f} ms")
    finally:
        dist.destroy_process_group()


if __name__ == "__main__":
    main()
