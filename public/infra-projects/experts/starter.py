"""第一关运行 python work_model.py --grade starter.py，只需标准库。
第二关补上另一个函数，执行 python grouped.py --grade starter.py。
保留参考文件可以核对每步的中间数据与数值梯度。
"""


def summarize(routes, experts, hidden, inner, item_bytes, tile):
    """按 work_model.py 的六个字段给出发送矩阵、行数、字节、槽、块与 FLOP。"""
    raise NotImplementedError("先用整数列表统计每个源和目的 rank 之间的分配数。")


def tile_experts(rows, ids, w1, w2, tile):
    """按每位专家独立向上对齐到 tile 行，执行两层 FFN，并恢复输入行的顺序。"""
    raise NotImplementedError("依次列出各组的行数、块数、第一个块和每一行的槽号。")
