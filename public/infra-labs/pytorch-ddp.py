"""torchrun --nnodes=1 --nproc-per-node=2 --master-addr=127.0.0.1 --master-port=29513 pytorch-ddp.py (PyTorch CPU with Gloo)."""
import torch
import torch.distributed as dist
from torch.nn.parallel import DistributedDataParallel


def main():
    dist.init_process_group("gloo")
    try:
        rank, world = dist.get_rank(), dist.get_world_size()
        if world != 2:
            raise ValueError("This worked example requires two ranks.")
        model = torch.nn.Linear(1, 1, bias=False, dtype=torch.float64)
        with torch.no_grad():
            model.weight.fill_(1)
        wrapped = DistributedDataParallel(model)
        x = torch.tensor([1.] if rank == 0 else [2., 3., 4.], dtype=torch.float64)[:, None]
        global_count = torch.tensor(x.numel())
        dist.all_reduce(global_count)
        prediction = wrapped(x)
        local_sum = prediction.square().sum()
        (local_sum * world / global_count).backward()
        # Reference uses the concatenated input and one global mean.
        reference_w = torch.ones((1, 1), dtype=x.dtype, requires_grad=True)
        reference_x = torch.arange(1., 5., dtype=x.dtype)[:, None]
        (reference_x @ reference_w).square().mean().backward()
        torch.testing.assert_close(model.weight.grad, reference_w.grad)
        if rank == 0:
            print(f"global_count={global_count.item()} gradient={model.weight.grad.item()}")
    finally:
        dist.destroy_process_group()


if __name__ == "__main__":
    main()
