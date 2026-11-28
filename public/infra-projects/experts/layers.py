"""阶段一至二。先写逐 token 的定义，再把同一专家的输入整理成矩阵。"""
import torch
from torch.nn import functional as F

EXPERTS, HIDDEN, INNER, TOP_K = 4, 4, 6, 2


def fixture(skew=False):
    dtype = torch.float64
    kinds = torch.tensor([0, 1, 1, 3, 2, 2, 2, 0])
    x = F.one_hot(kinds, HIDDEN).to(dtype)
    x = x * (1 + torch.arange(len(x), dtype=dtype)[:, None] / 32)
    router = torch.tensor([[3, 1, 0, 2], [2, 4, 1, -1],
                           [1, 3, 4, 0], [0, 0, 2, 3]], dtype=dtype)
    if skew:
        router[:, :2] += 12
    generator = torch.Generator().manual_seed(73)
    w1 = torch.randn(EXPERTS, HIDDEN, INNER, generator=generator, dtype=dtype) / 2
    w2 = torch.randn(EXPERTS, INNER, HIDDEN, generator=generator, dtype=dtype) / 2
    return x, router, w1, w2


def route(x, router):
    logits = x @ router
    values, ids = logits.topk(TOP_K, dim=-1)
    return ids, values.softmax(-1), logits.softmax(-1)


def balance_term(prob, fraction, total_tokens):
    # 分配次数是离散统计；prob 保留由所有 logits 通向 router 的梯度。
    return EXPERTS * (prob.sum(0) * fraction).sum() / total_tokens


def batch_experts(rows, ids, w1, w2):
    """每位专家一批，补零后使用两次 bmm。返回原有分配行的顺序。"""
    local_experts, hidden, _ = w1.shape
    if not len(rows):
        # 保持反向通信和零梯度参数在图中。此 rank 仍须参与 collective。
        return rows + 0 * (w1.sum() + w2.sum())
    counts = torch.bincount(ids, minlength=local_experts)
    capacity = int(counts.max())
    order = ids.argsort(stable=True)
    starts = counts.cumsum(0) - counts
    sorted_ids = ids[order]
    within = torch.arange(len(rows)) - starts[sorted_ids]
    slot = sorted_ids * capacity + within
    padded = rows.new_zeros(local_experts * capacity, hidden)
    padded = padded.index_copy(0, slot, rows[order]).view(local_experts, capacity, hidden)
    inner = F.silu(torch.bmm(padded, w1))
    output = torch.bmm(inner, w2).reshape(-1, hidden)
    return output[slot][order.argsort()]


def reference(x, router, w1, w2):
    """独立参考沿每个 token 的两条分支计算，用于检查批处理和分布式实现。"""
    ids, gates, prob = route(x, router)
    outputs = []
    for t in range(len(x)):
        branches = []
        for j in range(TOP_K):
            e = ids[t, j]
            branches.append(F.silu(x[t] @ w1[e]) @ w2[e])
        outputs.append((gates[t, :, None] * torch.stack(branches)).sum(0))
    y = torch.stack(outputs)
    freq = torch.bincount(ids.flatten(), minlength=EXPERTS).to(x.dtype) / ids.numel()
    aux = balance_term(prob, freq, len(x))
    return y, aux


def check_local():
    for skew in [False, True]:
        inputs = [tensor.requires_grad_() for tensor in fixture(skew)]
        x, router, w1, w2 = inputs
        ids, gates, _ = route(x, router)
        z = batch_experts(x.repeat_interleave(TOP_K, 0), ids.flatten(), w1, w2)
        y = (gates[:, :, None] * z.view(len(x), TOP_K, HIDDEN)).sum(1)
        oracle_inputs = [tensor.detach().clone().requires_grad_() for tensor in inputs]
        golden, _ = reference(*oracle_inputs)
        y.square().mean().backward()
        golden.square().mean().backward()
        torch.testing.assert_close(y, golden)
        for local, full in zip(inputs, oracle_inputs):
            torch.testing.assert_close(local.grad, full.grad)
        print("selected", ids.tolist(), "counts", torch.bincount(ids.flatten(), minlength=EXPERTS).tolist())
    print("PASS local: output and four gradients, including empty experts")


if __name__ == "__main__":
    check_local()
