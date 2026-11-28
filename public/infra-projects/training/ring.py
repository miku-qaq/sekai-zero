"""SUM All-Reduce using only adjacent peer sends and receives."""
import torch
import torch.distributed as dist


def exchange(send, right, left):
    receive = torch.empty_like(send)
    operations = [dist.P2POp(dist.isend, send, right), dist.P2POp(dist.irecv, receive, left)]
    for request in dist.batch_isend_irecv(operations):
        request.wait()
    return receive


def ring_sum(flat):
    if flat.ndim != 1:
        raise ValueError("expected the same one-dimensional shape on all ranks")
    rank, size = dist.get_rank(), dist.get_world_size()
    if size == 1 or flat.numel() == 0:
        return flat.clone()
    width = (flat.numel() + size - 1) // size
    padded = flat.new_zeros(size * width)
    padded[:flat.numel()] = flat
    parts = list(padded.view(size, width).unbind(0))
    right, left = (rank + 1) % size, (rank - 1) % size
    for step in range(size - 1):
        src, dst = (rank - step) % size, (rank - step - 1) % size
        parts[dst].add_(exchange(parts[src], right, left))
    # Rank r owns the finished chunk (r+1) % size.
    for step in range(size - 1):
        src, dst = (rank + 1 - step) % size, (rank - step) % size
        parts[dst].copy_(exchange(parts[src], right, left))
    return padded[:flat.numel()].clone()


def verify(device):
    rank = dist.get_rank()
    for width in (0, 1, 5, 16, 19):
        x = torch.arange(width, device=device, dtype=torch.float32) + rank * 2
        expected = x.clone()
        if width:
            dist.all_reduce(expected)
        torch.testing.assert_close(ring_sum(x), expected)
