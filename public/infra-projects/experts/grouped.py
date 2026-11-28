"""按专家的行 tile 分配计算。与等容量 BMM 和逐行定义独立对照，可检查自己的实现。"""
import argparse
import importlib.util
from pathlib import Path

import torch
from torch.nn import functional as F

from layers import batch_experts


def tile_experts(rows, ids, w1, w2, tile=4):
    """打包 [num_tiles,tile,H]，每块选择自己的专家权重，只在每位专家的最后一块补零。"""
    if tile <= 0:
        raise ValueError("tile 行数必须大于零")
    if not len(rows):
        return rows + 0 * (w1.sum() + w2.sum())
    experts, hidden, _ = w1.shape
    counts = torch.bincount(ids, minlength=experts)
    tiles = (counts + tile - 1) // tile
    first_row = counts.cumsum(0) - counts
    first_tile = tiles.cumsum(0) - tiles
    order = ids.argsort(stable=True)
    experts_by_row = ids[order]
    within = torch.arange(len(rows), device=rows.device) - first_row[experts_by_row]
    slots = first_tile[experts_by_row] * tile + within
    blocks = torch.arange(experts, device=rows.device).repeat_interleave(tiles)
    packed = rows.new_zeros(len(blocks) * tile, hidden).index_copy(0, slots, rows[order])
    packed = packed.view(len(blocks), tile, hidden)
    middle = F.silu(torch.bmm(packed, w1[blocks]))
    out = torch.bmm(middle, w2[blocks]).reshape(-1, hidden)
    return out[slots][order.argsort()]


def row_reference(rows, ids, w1, w2):
    if not len(rows):
        return rows + 0 * (w1.sum() + w2.sum())
    return torch.stack([F.silu(x @ w1[e]) @ w2[e] for x, e in zip(rows, ids)])


def grade(fn):
    generator = torch.Generator().manual_seed(109)
    tensor = lambda *shape: torch.randn(*shape, generator=generator, dtype=torch.float64)
    trials = [[], [1], [3, 0, 3, 1, 3, 0], [0] * 9 + [3], [2] * 16]
    for chosen in trials:
        ids = torch.tensor(chosen, dtype=torch.int64)
        data = [tensor(len(chosen), 4), tensor(4, 4, 6), tensor(4, 6, 4)]
        dy = tensor(len(chosen), 4)
        def result(op):
            args = [t.detach().clone().requires_grad_() for t in data]
            y = op(args[0], ids, *args[1:])
            grad = torch.autograd.grad(y, args, dy)
            return (y.detach(), *grad)
        oracle = result(row_reference)
        for tile in (1, 4, 7):
            for computed in (result(lambda *args: fn(*args, tile)), result(batch_experts)):
                for got, wanted in zip(computed, oracle):
                    torch.testing.assert_close(got, wanted)
    print("PASS 15 tile layouts: output, input gradient and two expert weight gradients")


if __name__ == "__main__":
    p = argparse.ArgumentParser(__doc__)
    p.add_argument("--grade", type=Path, help="检查指定文件中的 tile_experts")
    args = p.parse_args()
    candidate = tile_experts
    if args.grade:
        spec = importlib.util.spec_from_file_location("student", args.grade)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        candidate = module.tile_experts
    grade(candidate)
