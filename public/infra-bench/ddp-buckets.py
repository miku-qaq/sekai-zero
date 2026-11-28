#!/usr/bin/env python3
"""Time two-rank ordinary PyTorch DDP backward, then record a separate bucket trace."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import platform
import subprocess
from tempfile import TemporaryDirectory
from time import perf_counter_ns

import torch
import torch.distributed as dist
from torch import nn
from torch.nn.parallel import DistributedDataParallel as DDP


def network():
    torch.manual_seed(107)
    layers = []
    for _ in range(8):
        layers.extend([nn.Linear(256, 256, bias=False), nn.Tanh()])
    return nn.Sequential(*layers)


def trace_hook(state, bucket):
    ready = (perf_counter_ns() - state["start"]) / 1e6
    record = {"bucket": bucket.index(), "bytes": bucket.buffer().numel() * 4, "ready_ms": ready}
    state["events"].append(record)
    work = dist.all_reduce(bucket.buffer(), async_op=True)
    def finish(future):
        result = future.value()[0].div_(dist.get_world_size())
        record["done_ms"] = (perf_counter_ns() - state["start"]) / 1e6
        return result
    return work.get_future().then(finish)


def step(ddp, x, state=None):
    # Measure backward only; forward, zeroing and the inter-rank barrier are excluded.
    ddp.zero_grad(set_to_none=True)
    loss = ddp(x).square().mean()
    dist.barrier()
    start = perf_counter_ns()
    if state is not None:
        state.update(start=start, events=[])
    loss.backward()
    return (perf_counter_ns() - start) / 1e6


def worker(rank, rendezvous, out):
    torch.set_num_threads(1)
    dist.init_process_group("gloo", init_method=rendezvous, rank=rank, world_size=2)
    try:
        data = torch.randn(2, 32, 256, generator=torch.Generator().manual_seed(7))
        ref = network()
        ref(data.view(64, 256)).square().mean().backward()
        reference = [p.grad.clone() for p in ref.parameters()]
        caps = [.25, 8.]
        models = [DDP(network(), bucket_cap_mb=mb) for mb in caps]
        samples = [[], []]
        errors = [0., 0.]
        for ddp in models:
            for _ in range(4):
                step(ddp, data[rank])
        for repeat in range(9):
            for offset in range(2):
                idx = (repeat + offset) % 2
                local = step(models[idx], data[rank])
                elapsed = torch.tensor(local, dtype=torch.float64)
                dist.all_reduce(elapsed, op=dist.ReduceOp.MAX)
                samples[idx].append(elapsed.item())
        trace = []
        for i, cap in enumerate(caps):
            # Validate the timed native reducer *before* building the instrumented replica.
            def check(model):
                maximum = 0.
                for p, target in zip(model.parameters(), reference):
                    torch.testing.assert_close(p.grad, target, rtol=1e-4, atol=1e-10)
                    maximum = max(maximum, (p.grad - target).abs().max().item())
                return maximum
            error = check(models[i])
            traced = DDP(network(), bucket_cap_mb=cap)
            state = {"events": [], "start": 0}
            traced.register_comm_hook(state, trace_hook)
            for _ in range(4):
                step(traced, data[rank], state)
            step(traced, data[rank], state)
            error = max(error, check(traced))
            max_error = torch.tensor(error, dtype=torch.float64)
            dist.all_reduce(max_error, op=dist.ReduceOp.MAX)
            errors[i] = max_error.item()
            # Tensor collectives keep the replay independent of optional NumPy.
            local_events = torch.tensor([[b["bucket"], b["bytes"], b["ready_ms"], b["done_ms"]]
                                         for b in state["events"]], dtype=torch.float64)
            gathered = [torch.empty_like(local_events) for _ in range(2)]
            dist.all_gather(gathered, local_events)
            traces = [[{"bucket": int(b), "bytes": int(size), "ready_ms": ready, "done_ms": done}
                       for b, size, ready, done in events.tolist()] for events in gathered]
            assert all(sum(b["bytes"] for b in events) == 8 * 256**2 * 4 for events in traces)
            trace.append(traces)
        if rank == 0:
            data = {"schema": 1, "experiment": "ddp-buckets", "utc": datetime.now(timezone.utc).isoformat(),
                    "source_sha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
                    "environment": {"os": platform.system(), "architecture": platform.machine(),
                                    "hardware": subprocess.check_output(["sysctl", "-n", "machdep.cpu.brand_string"],text=True).strip() if platform.system()=="Darwin" else platform.machine(),
                                    "torch": str(torch.__version__), "backend": "gloo", "ranks": 2, "threads_per_rank": 1},
                    "timing":{"warmup_per_variant":4, "samples_per_variant":9,
                              "clock":"maximum of rank-local synchronized-entry backward wall times",
                              "scope":"forward excluded; native DDP timed; hook trace recorded separately",
                              "order":"alternating caps each round"},
                    "model":{"layers":8,"width":256,"batch_per_rank":32,"dtype":"float32","gradient_bytes_per_rank":2097152},
                    "cases":[{"bucket_cap_mb":cap,"samples_ms":s,"max_abs_error":e,"trace_by_rank":tr} for cap,s,e,tr in zip(caps,samples,errors,trace)]}
            Path(out).write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")
    finally:
        dist.destroy_process_group()


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out",type=Path,required=True)
    args=parser.parse_args()
    with TemporaryDirectory() as tmp:
        rendezvous=(Path(tmp)/"rendezvous").as_uri()
        torch.multiprocessing.spawn(worker,args=(rendezvous,str(args.out.resolve())),nprocs=2,join=True)
