/** Linear interpolation at (n - 1) p, shared by the plot and the data table. */
export function quantile(samples: number[], p: number): number {
  if (
    !samples.length ||
    samples.some((v) => !Number.isFinite(v)) ||
    p < 0 ||
    p > 1 ||
    !Number.isFinite(p)
  )
    throw new Error("expected finite observations and a probability in [0,1]");
  const sorted = [...samples].sort((a, b) => a - b);
  const position = (sorted.length - 1) * p;
  const left = Math.floor(position);
  return (
    sorted[left] + (position - left) * (sorted[Math.ceil(position)] - sorted[left])
  );
}

export function durationLabel(ms: number) {
  return ms < 0.1 ? ms.toFixed(4) : ms.toFixed(3);
}

export const benchmarkPapers = [
  {
    id: "attention",
    name: "FlashAttention",
    venue: "NeurIPS 2022",
    link: "https://arxiv.org/abs/2205.14135",
    question: "精确注意力能否在不保存整张分数矩阵的条件下计算？",
    method:
      "同一份 Q/K/V，先用 FP64 逐行公式求参考，再对照稠密与在线归一化。CPU 和 MPS 使用 PyTorch 算子，CUDA 路径用 cuBLAS 与单独编写的融合 kernel。",
  },
  {
    id: "buckets",
    name: "PyTorch Distributed",
    venue: "VLDB 2020",
    link: "https://arxiv.org/abs/2006.15704",
    question: "云集的小张量已经就绪时，把它们合成更大的梯度桶能节省多少通信时间？",
    method:
      "两张 GPU 上固定每个 rank 的元素数和 dtype，分别执行 1、4、16 次 NCCL All-Reduce。同步两条流后读钟，逐元素检查两张卡收到相同的正确结果。",
  },
];
