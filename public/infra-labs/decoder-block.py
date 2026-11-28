"""A one-layer, weight-tied GQA decoder. Run with PyTorch on CPU."""
import math

import torch
from torch import nn
from torch.nn import functional as F


class Decoder(nn.Module):
    def __init__(self):
        super().__init__()
        self.embedding = nn.Embedding(11, 8)
        self.norm1 = nn.RMSNorm(8, eps=1e-6)
        self.norm2 = nn.RMSNorm(8, eps=1e-6)
        self.query = nn.Linear(8, 8, bias=False)
        self.key = nn.Linear(8, 4, bias=False)
        self.value = nn.Linear(8, 4, bias=False)
        self.out = nn.Linear(8, 8, bias=False)
        self.gate = nn.Linear(8, 12, bias=False)
        self.up = nn.Linear(8, 12, bias=False)
        self.down = nn.Linear(12, 8, bias=False)

    @staticmethod
    def rotate(heads, positions):
        # One pair of coordinates per head, with frequency 1 radian per position.
        x, y = heads.unbind(-1)
        c, s = positions.to(x.dtype).cos(), positions.to(x.dtype).sin()
        return torch.stack((x * c - y * s, x * s + y * c), dim=-1)

    def forward(self, ids, cache=None):
        x = self.embedding(ids)
        z = self.norm1(x)
        batch, length = ids.shape
        offset = 0 if cache is None else cache[0].size(2)
        pos = torch.arange(offset, offset + length)
        def split(tensor, heads):
            return tensor.reshape(batch, length, heads, 2).transpose(1, 2)
        q = self.rotate(split(self.query(z), 4), pos)
        k = self.rotate(split(self.key(z), 2), pos)
        v = split(self.value(z), 2)
        if cache is not None:
            k = torch.cat((cache[0], k), dim=2)
            v = torch.cat((cache[1], v), dim=2)
        scores = q @ k.repeat_interleave(2, dim=1).transpose(-1, -2) / math.sqrt(2)
        visible = torch.arange(k.size(2))[None, :] <= pos[:, None]
        weights = scores.masked_fill(~visible, -torch.inf).softmax(dim=-1)
        ctx = (weights @ v.repeat_interleave(2, dim=1)).transpose(1, 2)
        y = x + self.out(ctx.reshape(batch, length, 8))
        u = self.norm2(y)
        h = y + self.down(F.silu(self.gate(u)) * self.up(u))
        return F.linear(h, self.embedding.weight), (k, v)


if __name__ == "__main__":
    torch.manual_seed(31)
    model = Decoder().double()
    ids = torch.tensor([[2, 5, 1], [4, 3, 7]])
    logits, _ = model(ids)
    for sizes in ((1, 1, 1), (1, 2), (2, 1)):
        cache, parts = None, []
        for chunk in ids.split(sizes, dim=1):
            part, cache = model(chunk, cache)
            parts.append(part)
        torch.testing.assert_close(torch.cat(parts, dim=1), logits)
        assert cache[0].shape == cache[1].shape == (2, 2, 3, 2)
    changed = ids.clone()
    changed[:, -1] = 8
    torch.testing.assert_close(model(changed)[0][:, :2], logits[:, :2])
    loss = F.cross_entropy(logits[:, :-1].reshape(-1, 11), ids[:, 1:].reshape(-1))
    loss.backward()
    assert all(p.grad is not None and p.grad.isfinite().all() for p in model.parameters())
    count = sum(p.numel() for p in model.parameters())
    assert count == 584
    print(f"PASS parameters={count} targets=4 cache=(2,2,3,2) chunkings=3")
