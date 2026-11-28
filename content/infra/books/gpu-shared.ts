import type { ReadingLink, Section } from "./types.ts";

export function section(
  title: string,
  paragraphs: string[],
  detail: Omit<Section, "title" | "paragraphs"> = {},
): Section {
  return { title, paragraphs, ...detail };
}
export function source(title: string, url: string): ReadingLink {
  return { title, url };
}
export const gpuGuide = source(
  "NVIDIA · CUDA C++ Programming Guide 12.6.3",
  "https://docs.nvidia.com/cuda/archive/12.6.3/cuda-c-programming-guide/index.html",
);
export const best = source(
  "NVIDIA · CUDA C++ Best Practices Guide",
  "https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html",
);
export const arch = source(
  "NVIDIA · Volta 架构迁移与独立线程调度",
  "https://docs.nvidia.com/cuda/volta-tuning-guide/index.html",
);
export const ptx = source(
  "NVIDIA · PTX ISA",
  "https://docs.nvidia.com/cuda/parallel-thread-execution/index.html",
);
export const cutlass = source(
  "NVIDIA CUTLASS · Efficient GEMM",
  "https://docs.nvidia.com/cutlass/latest/media/docs/cpp/efficient_gemm.html",
);
export const cute = source(
  "NVIDIA CuTe · Layout 的形状与步长",
  "https://docs.nvidia.com/cutlass/latest/media/docs/cpp/cute/01_layout.html",
);
export const ncu = source(
  "NVIDIA · Nsight Compute Profiling Guide",
  "https://docs.nvidia.com/nsight-compute/ProfilingGuide/index.html",
);
export const nsys = source(
  "NVIDIA · Nsight Systems User Guide",
  "https://docs.nvidia.com/nsight-systems/UserGuide/index.html",
);
export const simulation = (id: string, title: string) =>
  source(title, "/infra/labs/" + id + "/");
export const file = (name: string) =>
  source("项目源码 · " + name, "/infra-projects/operators/" + name);
export const researchData = source(
  "开启实机时间线与样本表",
  "/infra/benchmarks/#cuda-trace",
);
export const cublasSource = source(
  "NVIDIA · cuBLAS 的矩阵乘接口",
  "https://docs.nvidia.com/cuda/cublas/index.html",
);
