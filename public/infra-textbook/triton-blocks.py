"""Run with Python 3. Use --interpreter or --device to also run the three Triton kernels."""
import argparse
import math
import os


def addresses(n, block, pid):
    return [(i, i < n) for i in range(pid * block, (pid + 1) * block)]


def model(x, y, block):
    if block <= 0 or block & (block - 1) or len(x) != len(y):
        raise ValueError("equal input lengths and a positive power-of-two block required")
    out = [float("nan")] * (len(x) + 1)
    out[-1] = 7654
    for pid in range((len(x) + block - 1) // block):
        for i, valid in addresses(len(x), block, pid):
            if valid:
                out[i] = max(0, x[i] + y[i])
    return out


def row_reference(row):
    maximum = max(row)
    numerators = [math.exp(value - maximum) for value in row]
    return [value / sum(numerators) for value in numerators]


def gemm_reference(a, b):
    return [[sum(x * y for x, y in zip(row, column)) for column in zip(*b)] for row in a]


def cpu_examples():
    for n in (0, 1, 9, 128, 129, 1003):
        x = [i - 5 for i in range(n)]
        for block in (4, 16, 128):
            assert model(x, [1] * n, block) == [max(0, i - 4) for i in range(n)] + [7654]
    print("n=9 block=4 pid=2", addresses(9, 4, 2))
    print("PASS CPU address model: 18 shapes and block sizes")
    for row in ([1000, 999, 998], [-50, -51, -52], [4, 4, 4]):
        probs = row_reference(row)
        assert math.isclose(sum(probs), 1.0)
        print("row", row, "probabilities", [round(v, 4) for v in probs])
    a = [[1, 2, 3, 4, 5], [0, 1, 0, 1, 0], [2, 0, 2, 0, 2]]
    b = [[1, -1], [1, 1], [1, -1], [1, 1], [1, -1]]
    partial = 0
    for offset in range(0, 5, 2):
        contribution = sum(a[0][q] * b[q][0] for q in range(offset, min(offset + 2, 5)))
        partial += contribution
        print("k start", offset, "contribution", contribution, "acc[0,0]", partial)
    assert gemm_reference(a, b) == [[15, -3], [2, 2], [6, -6]]


def make_kernels():
    import triton
    global tl  # JIT and interpreter resolve language functions using module globals.
    import triton.language as tl

    @triton.jit
    def add_relu(X, Y, OUT, N, BLOCK: tl.constexpr):
        index = tl.program_id(0) * BLOCK + tl.arange(0, BLOCK)
        valid = index < N
        x = tl.load(X + index, mask=valid, other=0.)
        y = tl.load(Y + index, mask=valid, other=0.)
        tl.store(OUT + index, tl.maximum(0., x + y), mask=valid)

    @triton.jit
    def row_softmax(X, OUT, N, ROW_IN, ROW_OUT, BLOCK: tl.constexpr):
        row = tl.program_id(0)
        col = tl.arange(0, BLOCK)
        values = tl.load(X + row * ROW_IN + col, mask=col < N, other=-float("inf"))
        numerators = tl.exp(values - tl.max(values, axis=0))
        probs = numerators / tl.sum(numerators, axis=0)
        tl.store(OUT + row * ROW_OUT + col, probs, mask=col < N)

    @triton.jit
    def matmul(A, B, OUT, M, N, K, SA_M, SA_K, SB_K, SB_N, SC_M,
               BM: tl.constexpr, BN: tl.constexpr, BK: tl.constexpr):
        rows = tl.program_id(0) * BM + tl.arange(0, BM)
        cols = tl.program_id(1) * BN + tl.arange(0, BN)
        inner = tl.arange(0, BK)
        acc = tl.full((BM, BN), 0, tl.float32)
        for tile in range(tl.cdiv(K, BK)):
            q = tile * BK + inner
            a = tl.load(A + rows[:, None] * SA_M + q[None, :] * SA_K,
                        mask=(rows[:, None] < M) & (q[None, :] < K), other=0.)
            b = tl.load(B + q[:, None] * SB_K + cols[None, :] * SB_N,
                        mask=(q[:, None] < K) & (cols[None, :] < N), other=0.)
            acc += tl.dot(a, b)
        tl.store(OUT + rows[:, None] * SC_M + cols[None, :], acc,
                 mask=(rows[:, None] < M) & (cols[None, :] < N))

    return add_relu, row_softmax, matmul


def compile_sm80():
    """Compile without a CUDA device using the Triton 3.1 compiler API."""
    import triton
    from triton.backends.compiler import GPUTarget
    from triton.compiler import ASTSource

    if triton.__version__ != "3.1.0":
        raise RuntimeError("--compile-sm80 uses the compiler API of triton==3.1.0")
    add_relu, row_softmax, matmul = make_kernels()
    cases = [
        (add_relu, ["*fp32"] * 3 + ["i32"], {"BLOCK": 128}),
        (row_softmax, ["*fp32"] * 2 + ["i32"] * 3, {"BLOCK": 64}),
        (matmul, ["*fp16", "*fp16", "*fp32"] + ["i32"] * 8, {"BM":16, "BN":16, "BK":16}),
    ]
    for kernel, types, constants in cases:
        signature = dict(zip(kernel.arg_names, types))
        source = ASTSource(kernel, signature=signature, constants=constants)
        compiled = triton.compile(source, target=GPUTarget("cuda", 80, 32))
        ptx = compiled.asm["ptx"]
        assert ".target sm_80" in ptx and compiled.asm["cubin"]
        if kernel is matmul:
            assert "mma.sync" in ptx
        print("PASS sm_80 cubin", kernel.__name__, len(compiled.asm["cubin"]), "bytes")


def run_backend(interpret):
    if interpret:
        os.environ["TRITON_INTERPRET"] = "1"
    elif os.environ.get("TRITON_INTERPRET") == "1":
        raise ValueError("Use --interpreter when TRITON_INTERPRET=1")
    import torch
    import triton

    add_relu, row_softmax, matmul = make_kernels()
    device = "cpu" if interpret else "cuda"
    for n in (0, 1, 9, 128, 129, 1003):
        x = torch.arange(n, device=device, dtype=torch.float32) - 5
        y = torch.ones_like(x)
        for block in (16, 128):
            out = torch.full((n + 1,), 7654., device=device)
            if n:
                add_relu[(triton.cdiv(n, block),)](x, y, out, n, BLOCK=block)
            torch.testing.assert_close(out[:n], (x + y).relu(), rtol=0, atol=0)
            assert out[n].item() == 7654.
    print("PASS add_relu: 12 cases, including empty and tail")

    for cols in (1, 3, 17, 33):
        rows = [[float(start - j % 7) for j in range(cols)] for start in (1000, -51)]
        rows.append([4.] * cols)
        x = torch.tensor(rows, device=device, dtype=torch.float32)
        out = torch.full((len(rows), cols + 1), 7654., device=device)
        row_softmax[(len(rows),)](x, out, cols, x.stride(0), out.stride(0),
                                  BLOCK=triton.next_power_of_2(cols))
        ref = torch.tensor([row_reference(row) for row in rows], dtype=torch.float64)
        torch.testing.assert_close(out[:, :cols].cpu().double(), ref, rtol=2e-5, atol=2e-7)
        assert (out[:, -1] == 7654.).all().item()
    print("PASS row_softmax: 12 rows, including equal, negative and large scores")

    for m, n, k in ((16, 16, 16), (3, 2, 5), (19, 21, 23)):
        a = (torch.arange(m*k).reshape(m, k) % 9 - 4).to(device=device, dtype=torch.float16) / 4
        # Transpose the physical storage. B's logical K stride is one.
        b_storage = (torch.arange(n*k).reshape(n, k) % 7 - 3).to(device=device, dtype=torch.float16) / 2
        b = b_storage.T
        ref = torch.tensor(gemm_reference(a.cpu().tolist(), b.cpu().tolist()), dtype=torch.float32)
        for bm in (16, 32):
            out = torch.full((m + 1, n + 1), 7654., device=device)
            matmul[(triton.cdiv(m, bm), triton.cdiv(n, 16))](
                a, b, out, m, n, k, *a.stride(), *b.stride(), out.stride(0), BM=bm, BN=16, BK=16)
            torch.testing.assert_close(out[:m, :n].cpu(), ref, atol=0, rtol=0)
            assert (out[m, :] == 7654.).all().item() and (out[:, n] == 7654.).all().item()
    print("PASS matmul: 6 configurations, FP16 inputs / FP32 accumulators, row/column guards")
    print("backend", "CPU interpreter" if interpret else torch.cuda.get_device_name(),
          "torch", torch.__version__, "triton", triton.__version__)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    backend = parser.add_mutually_exclusive_group()
    backend.add_argument("--interpreter", action="store_true", help="execute Triton on CPU")
    backend.add_argument("--device", action="store_true", help="JIT and run on supported CUDA GPU")
    backend.add_argument("--compile-sm80", action="store_true", help="offline compile using triton==3.1.0")
    args = parser.parse_args()
    cpu_examples()
    if args.interpreter or args.device:
        run_backend(args.interpreter)
    if args.compile_sm80:
        compile_sm80()
