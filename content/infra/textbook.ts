import { lessons } from "./catalog.ts";
import { reviews } from "./reviews.ts";

interface Volume {
  id: string;
  title: string;
  modules: string[];
  question: string;
  principle: string;
  example: string;
  outcome: string;
  core: string[];
}

export const volumes: Volume[] = [
  {
    id: "representation",
    title: "计算机系统与张量表示",
    modules: ["00", "01", "02"],
    question: "一个 token 在内存里占哪些位置？",
    principle:
      "从对象的地址和生命周期开始。张量用底层存储、起始偏移、形状与步长给元素编号。转置可以只改视图信息；接下来的算子如果要求连续数据，就可能发生真实搬运。分词和嵌入再把同一模型的输入编号变成参与计算的浮点行。",
    example:
      "连续 FP32 张量形状为 [2,3]、元素步长为 [3,1]。转置得到 [3,2]、步长 [1,3]，新位置 [2,1] 距基址 (2×1+1×3)×4=20 字节。这个地址以后还可以追到 warp 的访存请求。",
    outcome:
      "能从 shape、stride 和 dtype 写出地址与字节数，并在 decoder 中标出每个轴。",
    core: [
      "environment",
      "pointers",
      "cpu-locality",
      "tensors",
      "decoder-block",
      "mixed-precision",
    ],
  },
  {
    id: "kernels",
    title: "GPU 体系结构、CUDA 与算子实现",
    modules: ["03", "04", "05", "11"],
    question: "同一个公式怎样变成线程能执行的算子？",
    principle:
      "先分配输出所有权，再安排输入搬运与同步。一个 block 内的协作可以使用共享内存和屏障；跨 block 的汇总需要另行安排。硬件同时受发射、存储与依赖限制，提升占用率只改变可驻留工作量。",
    example:
      "128 个线程处理一行 130 个分数。线程 0、1 比别人多读一个元素；所有线程应完成两轮块内规约，分别求行最大值和指数和。线程 2–127 只需跳过越界的第二次读取，仍应参加规约。若因第二项无效便从整个 kernel 返回，它们的首项也会从结果中丢失。",
    outcome: "能从 CPU 参考构造稳定的按行 softmax，解释尾块、同步以及测量口径。",
    core: [
      "gpu-architecture",
      "cuda-model",
      "memory-access",
      "block-barriers",
      "reduce",
      "row-softmax",
      "gemm",
      "roofline",
      "trace-critical-path",
    ],
  },
  {
    id: "autograd",
    title: "PyTorch 自动微分与训练运行时",
    modules: ["06"],
    question: "一个局部损失的梯度在哪里累积，何时变成可以通信的数据？",
    principle:
      "反向传播沿前向依赖使用链式法则，同一参数的多条路径需要累加。DDP 把参数梯度的就绪事件连接到 reducer；bucket 只有在所需梯度齐备且满足启动顺序时才有机会发出。框架的状态应该能对应到具体参数与反向事件。",
    example:
      "同一个标量 x 既直接与损失相连，又经 y=x² 相连。若 L=y+x，在 x=3 处两个分支分别贡献 6 和 1，梯度为 7。两个数据副本分别取不同样本时，还要再按训练目标聚合它们的贡献。",
    outcome:
      "能区分计算图内部的梯度累加和数据副本之间的梯度同步，再对照实际 reducer 源码。",
    core: ["reverse-autograd", "lm-training-step", "pytorch-ddp", "ddp-buckets"],
  },
  {
    id: "interconnect",
    title: "互联、进程组与 NCCL 集合通信",
    modules: ["07"],
    question: "谁发送哪部分数据，接收者何时可以使用？",
    principle:
      "先写出逻辑操作与组成员，再选实现算法。环、树、分层算法与协议是实现选择。消息大小是每 rank 输入、所有 rank 总和还是某条链路的流量，会改变带宽和成本模型的结论。",
    example:
      "四个 rank 均有 16 KiB 输入。等分单环 All-Reduce 每个 rank 在六轮中各发送 4 KiB，累计 24 KiB。一半轮次完成分片规约，另一半轮次传播归约结果。",
    outcome:
      "能画出 rank、物理链路和通信组，核对 collective 的张量身份、启动成本与有效载荷。",
    core: [
      "collectives",
      "collective-cost",
      "process-groups",
      "rdma-path",
      "nccl-source",
    ],
  },
  {
    id: "training",
    title: "大模型分布式训练与状态管理",
    modules: ["08", "13"],
    question: "权重、激活与优化器状态在一轮更新中分别住在哪里？",
    principle:
      "沿训练步回答三个问题：谁持有每个参数坐标，谁处理每个有效 token，谁在何时需要完整或分片的状态。DP、TP、PP、CP 各自改变不同的轴，梯度累积改变一次更新所包含的数据。用相同参数、输入和全局损失建立数值基准，再比较策略的资源代价。",
    example:
      "两组数据副本各累积 4 个微批，每微批 2 条序列，更新批量是 16 条。每条序列又被 4 个流水阶段先后处理，独立的训练序列仍为 16 条。若有效长度不同，还要另算损失分母。",
    outcome: "能从并行布局反推出通信、峰值显存与损失归一化，不混用分片数和样本数。",
    core: [
      "gradient-accumulation",
      "tensor-parallel-linear",
      "pipeline",
      "activation-checkpointing",
      "zero-fsdp",
      "sequence-context",
      "global-grad-norm",
      "auto-parallel",
    ],
  },
  {
    id: "experts",
    title: "MoE 路由、专家计算与 Megatron-Core",
    modules: ["09", "10"],
    question: "一次稀疏层怎样在多个 rank 上产生同一个正确的训练更新？",
    principle:
      "路由复制 token，通信按专家所有者分发各行，专家计算后需要逆置换，再按原 token 与门控权重合并。专家负载、远端流量与共享链路的竞争是三种不同的开销。把相同路由轨迹交给两种实现，才能检查优化到底改了哪里。",
    example:
      "路由副本矩阵为 [[1,3],[1,1]]。行和 [4,2] 是两张卡产生的副本数；列和 [2,4] 是两张卡实际处理的行数。远端副本有 3+1=4 条。只知道六份专家计算，无法知道有多少行经过网络。",
    outcome:
      "可逐项核对稀疏层的输出、dX、dW 和路由梯度，并在固定版本的 Megatron 实现里定位同一个步骤。",
    core: [
      "moe-routing",
      "moe-aux-loss",
      "grouped-gemm",
      "megatron-dispatch",
      "expert-placement",
      "parallel-folding",
      "communication-tail",
    ],
  },
  {
    id: "evidence",
    title: "性能分析与系统论文实验方法",
    modules: ["14"],
    question: "一个机制的改进能否在相同训练目标下重复出现？",
    principle:
      "预先固定语义、有效工作量和误差容限。把机制正确性、局部执行代价、整步收益分开验证。报告原始观测的独立单位和变化条件；同一作业中连续上千次的迭代共享温度、缓存和系统背景。",
    example:
      "同一负载缩短通信 2 ms，若这段通信完全被计算遮住，迭代完成时刻可以不动。应同时看聚合通信耗时、关键依赖与完整训练步，而后在独立作业上复核。",
    outcome:
      "能从论文提出可证伪的假设，设计基线与反例，交付包含原始样本和环境的复现实验。",
    core: ["experiment-design", "measurement-contracts", "scaling-experiment"],
  },
  {
    id: "serving",
    title: "推理系统与部署选修",
    modules: ["12"],
    question: "训练好的模型如何在内存与延迟预算内服务多个请求？",
    principle:
      "推理复用训练时的算子知识，又引入逐词依赖、动态到达和 KV 缓存生命周期。先判断请求受到排队、计算还是容量约束，再选择调度、量化或并行方法。",
    example:
      "同一批请求可以按每个请求等权，也可以按所有输出间隔等权。一个很长的输出会给后者贡献更多观测。比较服务方案时保存逐请求时间与 token 数。",
    outcome: "能将训练期的模型表示迁移到推理分析，并独立评估服务指标。",
    core: [
      "prefill-decode",
      "kv-cache",
      "continuous-batching",
      "quantized-linear",
      "speculative-decoding",
      "serving-goodput",
    ],
  },
];

export function volumeFor(id: string, module: string) {
  if (id === "nccl-source") return volumes.find((v) => v.id === "interconnect")!;
  return volumes.find((v) => v.modules.includes(module))!;
}

export function prerequisiteOrder(targets: string[]) {
  const byId = new Map(lessons.map((l) => [l.id, l]));
  const visited = new Set<string>();
  const path: string[] = [];
  function visit(id: string) {
    if (visited.has(id)) return;
    const course = byId.get(id);
    if (!course) throw new Error("Unknown textbook course: " + id);
    visited.add(id);
    for (const prerequisite of course.prerequisites) visit(prerequisite);
    path.push(id);
  }
  for (const id of targets) visit(id);
  return path;
}

export const researchPath = prerequisiteOrder(
  volumes.filter((v) => v.id !== "serving").flatMap((v) => v.core),
);
export const textbookEntries = lessons.map((l) => ({
  id: l.id,
  title: reviews[l.id].standardTitle,
  question: l.title,
  concepts: reviews[l.id].concepts,
  volume: volumeFor(l.id, l.module).id,
}));
