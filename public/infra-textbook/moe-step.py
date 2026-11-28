"""Follow one MoE forward and backward across two actual Gloo ranks.

Run with Python and PyTorch on CPU: python3 moe-step.py
The router choices are fixed. The two selected logits remain differentiable.
"""
from pathlib import Path
from tempfile import TemporaryDirectory

import torch
import torch.distributed as dist
import torch.multiprocessing as mp


class Exchange(torch.autograd.Function):
    @staticmethod
    def forward(ctx, rows, send, receive):
        ctx.send, ctx.receive = send, receive
        output = rows.new_empty((sum(receive), *rows.shape[1:]))
        dist.all_to_all_single(output, rows.contiguous(), receive, send)
        return output

    @staticmethod
    def backward(ctx, grad):
        result = grad.new_empty((sum(ctx.send), *grad.shape[1:]))
        dist.all_to_all_single(result, grad.contiguous(), ctx.send, ctx.receive)
        return result, None, None


def partitioned_step(rank, choices):
    dtype = torch.float64
    part = slice(0, 2) if rank == 0 else slice(2, 3)
    inputs = torch.tensor([1., 2., 3.], dtype=dtype)
    odds = torch.tensor([[3., 1.], [1., 3.], [1., 1.]], dtype=dtype)
    initial = torch.tensor([1., 2., 3., 4.], dtype=dtype)
    x = inputs[part].clone().requires_grad_()
    logits = odds[part].log().requires_grad_()
    weights = initial[2*rank:2*rank+2].clone().requires_grad_()
    selected = choices[part]

    # Each row contains two copies. Stable sorting preserves the order of
    # equal-destination copies, so the reverse exchange can undo this packing.
    owner = selected.flatten() // 2
    order = owner.argsort(stable=True)
    send_tensor = torch.bincount(owner, minlength=2)
    recv_tensor = torch.empty_like(send_tensor)
    dist.all_to_all_single(recv_tensor, send_tensor)
    send, receive = send_tensor.tolist(), recv_tensor.tolist()
    packed = x.repeat_interleave(2)[order]
    incoming = Exchange.apply(packed, send, receive)
    expert_ids = torch.empty(sum(receive), dtype=torch.long)
    dist.all_to_all_single(expert_ids, selected.flatten()[order], receive, send)
    expert_output = incoming * weights[expert_ids % 2]
    returned = Exchange.apply(expert_output, receive, send)
    branch_outputs = returned[order.argsort()].reshape(-1, 2)
    y = (logits.softmax(dim=-1) * branch_outputs).sum(dim=-1)

    # Local contributions share the same global denominator. Expert weights
    # have exactly one owner, so no expert data-parallel averaging occurs here.
    count = torch.tensor(x.numel())
    dist.all_reduce(count)
    local_loss = y.square().sum() / (2 * count.item())
    local_loss.backward()
    total_loss = local_loss.detach().clone()
    dist.all_reduce(total_loss)

    # A separate graph computes all tokens and all experts on one CPU.
    x_ref = inputs.clone().requires_grad_()
    logits_ref = odds.log().requires_grad_()
    w_ref = initial.clone().requires_grad_()
    y_ref = (logits_ref.softmax(-1) * (x_ref[:, None] * w_ref[choices])).sum(-1)
    loss_ref = y_ref.square().mean() / 2
    loss_ref.backward()
    for observed, expected in [
        (total_loss, loss_ref), (y, y_ref[part]), (x.grad, x_ref.grad[part]),
        (logits.grad, logits_ref.grad[part]), (weights.grad, w_ref.grad[2*rank:2*rank+2]),
    ]:
        torch.testing.assert_close(observed, expected)
    with torch.no_grad():
        reference_update = w_ref - 0.1 * w_ref.grad
        weights.add_(weights.grad, alpha=-0.1)
    torch.testing.assert_close(weights, reference_update[2*rank:2*rank+2])
    return send, receive, y_ref.tolist(), w_ref.grad.tolist(), total_loss.item()


def worker(rank, rendezvous):
    dist.init_process_group("gloo", init_method=rendezvous, rank=rank, world_size=2)
    try:
        cases = {
            "uneven": [[0, 2], [2, 3], [1, 2]],
            "empty-peer": [[0, 1], [1, 0], [2, 3]],
            "empty-owner": [[0, 1], [1, 0], [0, 1]],
        }
        for name, selections in cases.items():
            send, receive, outputs, gradient, loss = partitioned_step(rank, torch.tensor(selections))
            if name == "uneven":
                assert send == ([1, 3] if rank == 0 else [1, 1])
                assert receive == ([1, 1] if rank == 0 else [3, 1])
                assert abs(loss - 19.125) < 1e-10
                expected = torch.tensor([.375, 3.75, 5.125, 3.75], dtype=torch.double)
                torch.testing.assert_close(torch.tensor(gradient, dtype=torch.double), expected)
            if rank == 0:
                print(f"{name}: y={outputs}, dW={gradient}, L={loss:g}", flush=True)
        if rank == 0:
            print("PASS 2 ranks, 3 cases: outputs, loss, dX, dLogits, dW, SGD", flush=True)
    finally:
        dist.destroy_process_group()


if __name__ == "__main__":
    with TemporaryDirectory() as tmp:
        mp.spawn(worker, args=((Path(tmp) / "store").as_uri(),), nprocs=2, join=True)
