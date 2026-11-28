"""Shard heads and MLP channels; preserve the transpose of both collectives."""
import torch
from torch import nn
import torch.distributed as dist
from torch.nn import functional as F

from model import Decoder, HEADS, attention


class Copy(torch.autograd.Function):
    @staticmethod
    def forward(ctx, x, group):
        ctx.group = group
        return x.view_as(x)

    @staticmethod
    def backward(ctx, grad):
        result = grad.contiguous().clone()
        dist.all_reduce(result, group=ctx.group)
        return result, None


class Sum(torch.autograd.Function):
    @staticmethod
    def forward(ctx, x, group):
        y = x.clone()
        dist.all_reduce(y, group=group)
        return y

    @staticmethod
    def backward(ctx, grad):
        return grad, None


# PyTorch Linear stores [out,in]. Q,K,V and up own output rows; out/down own input columns.
AXES = {"front.query.weight": 0, "front.key.weight": 0, "front.value.weight": 0,
        "front.out.weight": 1, "back.up.weight": 0, "back.down.weight": 1}


class TensorDecoder(Decoder):
    def __init__(self, full, group):
        super().__init__()
        self.to(next(full.parameters()).device)
        self.load_state_dict(full.state_dict())
        self.group, self.lane = group, dist.get_rank(group)
        self.degree = dist.get_world_size(group)
        if HEADS % self.degree:
            raise ValueError("TP must divide the head count")
        for name, axis in AXES.items():
            layer = self.get_submodule(name.removesuffix(".weight"))
            local = layer.weight.chunk(self.degree, dim=axis)[self.lane]
            layer.weight = nn.Parameter(local.detach().contiguous().clone())
            layer.out_features, layer.in_features = layer.weight.shape

    def forward(self, tokens):
        f, b = self.front, self.back
        x = f.embed(tokens) + f.pos(torch.arange(tokens.size(1), device=tokens.device))
        z = Copy.apply(f.norm(x), self.group)
        local = attention(f.query(z), f.key(z), f.value(z), HEADS // self.degree)
        x = x + Sum.apply(f.out(local), self.group)
        z = Copy.apply(b.norm(x), self.group)
        y = x + Sum.apply(b.down(F.gelu(b.up(z))), self.group)
        return b.head(y)

    def check(self, full):
        for name, local in self.named_parameters():
            target = full.get_parameter(name)
            if name in AXES:
                target = target.chunk(self.degree, dim=AXES[name])[self.lane]
            torch.testing.assert_close(local, target, rtol=3e-5, atol=2e-6, msg=name)
