"""纸笔路由工作表。标准库参考与可用于检验自己实现的四组算例。"""
import argparse
import importlib.util
from math import ceil
from pathlib import Path

NORMAL = [[[0, 3], [1, 0], [1, 0], [3, 2]], [[2, 1], [2, 1], [2, 1], [0, 3]]]


def summarize(routes, experts, hidden, inner, item_bytes, tile):
    """routes[source rank][token] 给出选择的全局专家，专家等分且连续放置。"""
    ranks = len(routes)
    if ranks == 0 or experts % ranks or min(experts, hidden, inner, item_bytes, tile) < 1:
        raise ValueError("需要正维度、非空进程组，并能均分专家")
    per_rank = experts // ranks
    matrix = [[0] * ranks for _ in range(ranks)]
    counts = [0] * experts
    for src, tokens in enumerate(routes):
        for chosen in tokens:
            if len(set(chosen)) != len(chosen) or any(e < 0 or e >= experts for e in chosen):
                raise ValueError("一个 token 的专家编号应合法且不重复")
            for expert in chosen:
                counts[expert] += 1
                matrix[src][expert // per_rank] += 1
    remote = sum(sum(row) - row[src] for src, row in enumerate(matrix))
    slots = sum(per_rank * max(counts[lo:lo + per_rank]) for lo in range(0, experts, per_rank))
    return {
        "matrix": matrix, "expert_rows": counts,
        "remote_activation_bytes": remote * hidden * item_bytes,
        "padded_bmm_rows": slots,
        "grouped_row_tiles": sum(ceil(n / tile) for n in counts),
        "useful_linear_flops": 4 * hidden * inner * sum(counts),
    }


def grade(fn):
    fixtures = [
        (NORMAL, 4, ([[5, 3], [4, 4]], [4, 5, 4, 3], 224, 18, 5, 1536)),
        ([[[0, 1]] * 4, [[0, 1]] * 4], 4, ([[8, 0], [8, 0]], [8, 8, 0, 0], 256, 16, 4, 1536)),
        ([[[0]], [], [[2]], []], 4, ([[1, 0, 0, 0], [0]*4, [0, 0, 1, 0], [0]*4],
                                      [1, 0, 1, 0], 0, 2, 2, 192)),
        ([[[1]], [[0]]], 2, ([[0, 1], [1, 0]], [1, 1], 64, 2, 2, 192)),
    ]
    fields = ["matrix", "expert_rows", "remote_activation_bytes", "padded_bmm_rows",
              "grouped_row_tiles", "useful_linear_flops"]
    for routes, experts, expected in fixtures:
        result = fn(routes, experts, 4, 6, 8, 4)
        for name, target in zip(fields, expected):
            assert result[name] == target, (name, result[name], target)
    print("PASS 4 layouts: uneven, empty owners, empty sources and all remote")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--grade", type=Path, help="从你的 Python 文件载入同签名的 summarize 函数")
    args = parser.parse_args()
    fn = summarize
    if args.grade:
        spec = importlib.util.spec_from_file_location("student", args.grade)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        fn = module.summarize
    grade(fn)
    print(fn(NORMAL, 4, 4, 6, 8, 4))
