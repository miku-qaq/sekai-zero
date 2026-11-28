"""Match token-normalized accumulation to an independent full-batch reference on two CPU ranks."""
from contextlib import nullcontext
from pathlib import Path
from tempfile import TemporaryDirectory

import torch
import torch.distributed as dist
import torch.multiprocessing as mp
from torch.nn.parallel import DistributedDataParallel

# For each case: [data-parallel rank][scheduled microbatch][valid target token].
CASES = (
    ("uneven", (((1, 1, 1), (3,)), ((5,), (7,)))),
    ("one empty rank", (((), ()), ((5,), (7,)))),
    ("empty final microbatch", (((2,), ()), ((4,), ()))),
    ("all padding", (((), ()), ((), ()))),
)


def worker(rank, rendezvous):
    world = 2
    dist.init_process_group("gloo", init_method=rendezvous, rank=rank, world_size=world)
    try:
        for label, batches in CASES:
            layer = torch.nn.Linear(1, 1, bias=False, dtype=torch.float64)
            with torch.no_grad():
                layer.weight.zero_()
            model = DistributedDataParallel(layer)
            optim = torch.optim.SGD(model.parameters(), lr=0.1, momentum=0.9)
            local = batches[rank]
            total = torch.tensor(sum(map(len, local)), dtype=torch.long)
            dist.all_reduce(total, op=dist.ReduceOp.SUM)
            n = total.item()
            flat = [y for rank_batches in batches for batch in rank_batches for y in batch]
            assert n == len(flat)
            if n == 0:
                # All ranks make the same choice before any forward; optimizer state stays intact.
                assert layer.weight.item() == 0.0 and not optim.state
                if rank == 0:
                    print(f"{label}: N=0, update skipped")
                continue
            optim.zero_grad(set_to_none=True)
            for index, targets in enumerate(local):
                sync = nullcontext() if index == len(local) - 1 else model.no_sync()
                with sync:  # Includes both forward and backward.
                    y = torch.tensor(targets, dtype=torch.float64).reshape(-1, 1)
                    pred = model(torch.ones_like(y))
                    # Empty tensors yield a differentiable zero sum for an empty local microbatch.
                    loss_sum = 0.5 * (pred - y).square().sum()
                    loss_sum.backward()
            grad = layer.weight.grad
            grad.mul_(world / n)  # Default DDP already divided the sum over ranks by world.
            reference = -sum(flat) / n  # d(0.5 * (w-y)^2)/dw at w=0.
            torch.testing.assert_close(grad, torch.full_like(grad, reference))
            if label == "uneven":
                wrong = -sum(sum(b) / len(b) for rb in batches for b in rb) / 4
                assert (reference, wrong) == (-3.0, -4.0)
            optim.step()
            torch.testing.assert_close(layer.weight, torch.full_like(grad, -0.1 * reference))
            if rank == 0:
                print(f"{label}: N={n}, grad={reference:g}, w={layer.weight.item():g}")
    finally:
        dist.destroy_process_group()


if __name__ == "__main__":
    with TemporaryDirectory() as temporary:
        rendezvous = (Path(temporary) / "gloo-store").as_uri()
        mp.spawn(worker, args=(rendezvous,), nprocs=2, join=True)
