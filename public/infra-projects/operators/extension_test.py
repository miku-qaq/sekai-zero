"""Build the teaching module in PyTorch's extension cache and compare with torch.mm."""
from pathlib import Path
import torch
from torch.utils.cpp_extension import load

if not torch.cuda.is_available():
    raise SystemExit("Requires CUDA-enabled PyTorch, a supported GPU, nvcc and Ninja")
module = load(name="miku_lab_ops", sources=[str(Path(__file__).with_name("extension.cu"))],
              extra_cuda_cflags=["-O3"], verbose=True)
torch.manual_seed(37)
torch.backends.cuda.matmul.allow_tf32 = False
with torch.cuda.stream(torch.cuda.Stream()):
    for m, k, n in [(3, 0, 5), (19, 23, 21), (64, 64, 64), (0, 8, 7)]:
        a = torch.randn(m, k, device="cuda")
        b = torch.randn(k, n, device="cuda")
        torch.testing.assert_close(module.mm(a, b), a @ b, rtol=1e-4, atol=1e-5)
print("PASS torch forward-only extension on current CUDA stream")
