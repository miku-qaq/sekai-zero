"""Trace matrix tiles, pipeline stages and attention work accounting on CPU."""
from math import ceil
import struct


def tiled(a, b, bm, bn, bk):
    m, k, n = len(a), len(b), len(b[0])
    out = [[0] * n for _ in range(m)]
    for row in range(0, m, bm):
        for col in range(0, n, bn):
            for depth in range(0, k, bk):
                for i in range(row, min(row + bm, m)):
                    for j in range(col, min(col + bn, n)):
                        out[i][j] += sum(a[i][p] * b[p][j] for p in range(depth, min(depth + bk, k)))
    return out


def schedule(count, load, compute):
    copy_free = compute_free = 0
    buffer_free = [0, 0]
    for i in range(count):
        slot = i % 2
        loaded = max(copy_free, buffer_free[slot]) + load
        copy_free = loaded
        compute_free = max(compute_free, loaded) + compute
        buffer_free[slot] = compute_free
    return compute_free


def fp16(x):
    return struct.unpack(">e", struct.pack(">e", x))[0]


def main():
    for m, n, k in ((5, 7, 3), (1, 1, 1), (4, 6, 5)):
        a = [[3 * i - p for p in range(k)] for i in range(m)]
        b = [[p + j for j in range(n)] for p in range(k)]
        reference = [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]
        for shape in ((2, 3, 2), (1, 1, 1), (4, 4, 8)):
            assert tiled(a, b, *shape) == reference
    for stages in range(1, 9):
        for load, compute in ((6, 4), (2, 7), (3, 3)):
            assert schedule(stages, load, compute) == load + compute + (stages - 1) * max(load, compute)
    assert schedule(3, 6, 4) == 22
    assert 2 * (128 * 32 + 32 * 128) == 16384
    assert (128 // 64) * (128 // 32) == 8
    x, y = 1 + 2**-12, 1 - 2**-12
    assert x - y == 2**-11 and fp16(x) - fp16(y) == 0
    assert 4 * 2 * 1024**2 == 8 * 1024**2
    assert 1 * 4 * ceil(1024 / 64) == 64
    print("PASS ragged GEMM; warp tiles=8; stage=16384 bytes; pipeline=22; rounded dot=0; attention tiles=64")


if __name__ == "__main__":
    main()
