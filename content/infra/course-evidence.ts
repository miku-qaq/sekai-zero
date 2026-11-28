// Match each explanation to the exact implementation or observation a reader can inspect.
const records = [
  {
    courses: ["cuda-model", "reduce", "gemm", "memory-access", "streams"],
    link: "/infra-textbook/cuda-checks.json",
    label: "下载五个 CUDA 教学实验的正确性记录",
    observation:
      "在记录的 checks 中按本课源码名查找编译命令、SHA-256 与 PASS 输出。五个程序均在同一张 TITAN Xp 上分别编译运行，公开记录保留实际核对的输入和实现；性能分析需另行重复采样。",
  },
  {
    courses: ["collectives", "collective-cost", "nccl-source", "communication-tail"],
    link: "/infra/benchmarks/#buckets",
    label: "用两张 TITAN Xp 检查分桶的代价",
    observation:
      "每卡固定 1 MiB，总量分成 1、4、16 个连续的 NCCL All-Reduce。比较九次采样的中位数，再讨论哪些梯度就绪次序可能改变整步结果。采集记录只确认这对 GPU 与 PCIe 拓扑。",
  },
  {
    courses: [
      "pytorch-ddp",
      "ddp-buckets",
      "reverse-autograd",
      "gradient-accumulation",
    ],
    link: "/infra/benchmarks/#ddp-backward",
    label: "对照真实 DDP 反向传播的分桶记录",
    observation:
      "两个 CPU/Gloo 进程运行同一模型，先与单进程参考核对梯度，再读取 reducer 的分桶记录和反向时间。将梯度何时就绪与一次裸集合操作需要多久分开检查。",
  },
  {
    courses: ["attention-io-tiling", "online-softmax", "roofline"],
    link: "/infra/benchmarks/#attention",
    label: "复算稠密与在线注意力的原始样本",
    observation:
      "对照同一份输入的稠密与分块实现。先核对 FP64 参考误差，再比较 CPU、Apple GPU 和 CUDA 各自的实现与耗时。显式分数张量的大小可以从形状计算，实测运行时间还受调度和计算路径影响。",
  },
  {
    courses: ["profiler-counters", "trace-critical-path", "attention-warp-partition"],
    link: "/infra/benchmarks/#cuda-trace",
    label: "读取一次真实 CUDA kernel 时间线",
    observation:
      "查看同个工作负载在 cuBLAS 稠密路径和教学融合内核中产生的事件，区分一次 kernel 持续时间和完整调用计时。这里采集的是 GPU 活动时间线。",
  },
  {
    courses: ["row-softmax"],
    link: "/infra-bench/row-softmax-check.json",
    label: "查看两种 CUDA 行 softmax 的正确性记录",
    observation:
      "下载编译命令、源码 SHA-256 和 GPU 实际输出。在 TITAN Xp 上用两个 CUDA kernel 对照主机参考，覆盖短行与非对齐尾部。该记录用于数值正确性。",
  },
];
export const courseEvidence = new Map(
  records.flatMap((record) => record.courses.map((id) => [id, record] as const)),
);

export const courseTraces: Record<string, [string, string]> = {
  "pytorch-ddp": ["ddp-reducer", "PyTorch Reducer"],
  "ddp-buckets": ["ddp-reducer", "PyTorch Reducer"],
  "nccl-source": ["nccl-ring", "NCCL Ring / Simple"],
  "collective-cost": ["nccl-ring", "NCCL Ring / Simple"],
  "megatron-dispatch": ["megatron-dispatch", "Megatron-Core token dispatch"],
  "moe-routing": ["megatron-dispatch", "Megatron-Core token dispatch"],
  gemm: ["cutlass-mainloop", "CUTLASS GEMM 主循环"],
  "gemm-pipeline": ["cutlass-mainloop", "CUTLASS GEMM 主循环"],
};
