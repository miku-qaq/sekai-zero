import type { Book } from "./types.ts";
import { architectureBook } from "./gpu-architecture.ts";
import { cudaBasics } from "./gpu-cuda-foundations.ts";
import { cudaOperators } from "./gpu-cuda-operators.ts";
import { performanceBook } from "./gpu-performance.ts";
const cudaBook: Book = {
  id: "cuda",
  domain: "GPU 编程与算子",
  title: "CUDA 编程与高性能算子开发",
  project: "operators",
  intro:
    "从主机上的 35 个数出发，亲手创建、提交、检查一个 kernel。再把归约、矩阵乘、归一化和变长专家计算逐步接到同一套参考与测量代码上。",
  outcome:
    "能从空文件写出正确算子，沿真实样本比较内存映射、微块和流水化的取舍，并能读懂工业主循环与框架边界。",
  parts: [
    { title: "编译、寻址与线程协作", chapters: cudaBasics.slice(0, 4) },
    {
      title: "从队列到矩阵乘主循环",
      chapters: [cudaBasics[4], ...cudaOperators.slice(0, 3)],
    },
    { title: "训练算子与工程集成", chapters: cudaOperators.slice(3) },
  ],
};
export const gpuBooks = [architectureBook, cudaBook, performanceBook];
