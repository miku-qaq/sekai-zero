"""Compare a fused contiguous FP32 AXPY+ReLU kernel with eager PyTorch."""
import torch
import triton
import triton.language as tl


@triton.jit
def fused_kernel(x, y, out, n, alpha, BLOCK: tl.constexpr):
    indices = tl.program_id(0) * BLOCK + tl.arange(0, BLOCK)
    valid = indices < n
    a = tl.load(x + indices, mask=valid, other=0.0)
    b = tl.load(y + indices, mask=valid, other=0.0)
    result = tl.maximum(alpha * a + b, 0.0)
    tl.store(out + indices, result, mask=valid)


def main():
    torch.manual_seed(7)
    for n in (1, 255, 256, 257, 1003):
        x, y = (torch.randn(n, device="cuda", dtype=torch.float32) for _ in range(2))
        out = torch.full((n + 16,), -12345., device="cuda")
        fused_kernel[(triton.cdiv(n, 256),)](x, y, out, n, 0.25, BLOCK=256)
        torch.testing.assert_close(out[:n], torch.relu(0.25 * x + y))
        assert (out[n:] == -12345.).all().item()
        print(f"n={n}: output and guard region agree")


if __name__ == "__main__":
    main()
