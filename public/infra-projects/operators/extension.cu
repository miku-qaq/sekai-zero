// PyTorch eager forward-only operator. Autograd can be added independently.
#include <torch/extension.h>
#include <c10/cuda/CUDAGuard.h>
#include <c10/cuda/CUDAStream.h>
#include <c10/cuda/CUDAException.h>
#include <climits>
#include "gemm.cuh"

torch::Tensor lab_mm(torch::Tensor a,torch::Tensor b) {
    TORCH_CHECK(a.is_cuda() && b.device()==a.device(),"expected CUDA tensors on the same device");
    TORCH_CHECK(a.scalar_type()==at::kFloat && b.scalar_type()==at::kFloat,"expected FP32");
    TORCH_CHECK(a.dim()==2 && b.dim()==2 && a.size(1)==b.size(0),"expected [M,K] and [K,N]");
    TORCH_CHECK(a.is_contiguous() && b.is_contiguous(),"expected contiguous row-major inputs");
    TORCH_CHECK(!a.requires_grad() && !b.requires_grad(),"forward-only experiment");
    const auto m=a.size(0), k=a.size(1), n=b.size(1);
    TORCH_CHECK(m<=65535LL*16 && n<=INT_MAX-16 && k<=INT_MAX-16 &&
                a.numel()<=INT_MAX && b.numel()<=INT_MAX && (!n || m<=INT_MAX/n),
                "dimensions exceed the educational kernel index limits");
    c10::cuda::CUDAGuard guard(a.device());
    auto c=torch::empty({m,n},a.options());
    lab::multiply(lab::Gemm::pipeline,a.data_ptr<float>(),b.data_ptr<float>(),c.data_ptr<float>(),int(m),int(n),int(k),c10::cuda::getCurrentCUDAStream().stream());
    C10_CUDA_KERNEL_LAUNCH_CHECK();
    return c;
}
PYBIND11_MODULE(TORCH_EXTENSION_NAME,module){module.def("mm",&lab_mm);}
