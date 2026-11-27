export const terms = [
  {
    id: "pointer",
    en: "Pointer",
    zh: "指针",
    definition:
      "存储对象或函数地址的值。变量自身的位置、所存地址和该地址上对象的生命周期需要分别追踪。",
    confusion: "传入指针值与传入指针变量的地址",
    lesson: "pointers",
  },
  {
    id: "warp",
    en: "Warp",
    zh: "线程束",
    definition:
      "NVIDIA CUDA 执行模型中，线程块内按线性线程编号划分的线程组。当代 NVIDIA GPU 的 warp 大小为 32。",
    confusion: "线程块与线程束的同步范围",
    lesson: "warp-scheduler",
  },
  {
    id: "occupancy",
    en: "Occupancy",
    zh: "占用率",
    definition:
      "每个 SM 上活跃 warp 数与该架构允许的最大驻留 warp 数之比。寄存器与共享内存分配都会限制驻留。",
    confusion: "驻留、发射与浮点吞吐",
    lesson: "gpu-architecture",
  },
  {
    id: "memory-coalescing",
    en: "Memory Coalescing",
    zh: "访存合并",
    definition:
      "对一个 warp 的一次全局内存指令，按各活跃 lane 请求的地址组合内存事务。计数要先选定硬件架构和观察层级。",
    confusion: "同一线程相邻两条指令与多个 lane 的同一条指令",
    lesson: "memory-access",
  },
  {
    id: "arithmetic-intensity",
    en: "Arithmetic Intensity",
    zh: "算术强度",
    definition:
      "运算次数除以选定存储层级传输的字节数。分母采用算法最低流量或计数器实测流量时，得到的数值可以不同。",
    confusion: "FLOP/byte 与 FLOP/s",
    lesson: "roofline",
  },
  {
    id: "stream",
    en: "Stream",
    zh: "执行流",
    definition:
      "设备按流的次序处理提交的操作。跨流的生产者与消费者可以用事件显式建立依赖。",
    confusion: "异步提交与硬件同时执行",
    lesson: "streams",
  },
  {
    id: "collective-communication",
    en: "Collective Communication",
    zh: "集合通信",
    definition:
      "一组 rank 共同参与的数据变换。Reduce-Scatter 先归约对应元素，让每个 rank 保留一段结果。",
    confusion: "集合操作的语义与 ring 等实现算法",
    lesson: "collectives",
  },
  {
    id: "tensor-parallelism",
    en: "Tensor Parallelism",
    zh: "张量并行",
    definition: "把同一个层的张量运算切给多个设备，按切分轴决定哪些中间量需要汇总。",
    confusion: "切特征维与切样本维",
    lesson: "parallel-strategies",
  },
  {
    id: "expert-parallelism",
    en: "Expert Parallelism",
    zh: "专家并行",
    definition:
      "将不同专家的参数放到不同 rank。路由决定每份 token 激活要发送到哪个专家，再将结果送回。",
    confusion: "专家的放置与每个 token 选择的专家数",
    lesson: "moe-routing",
  },
  {
    id: "activation-recomputation",
    en: "Activation Recomputation",
    zh: "激活重计算",
    definition:
      "保留一部分前向输入和边界，在反向时重放选定算子以恢复所需激活。节省显存的代价取决于重放的计算与通信。",
    confusion: "训练作业断点存储与激活检查点",
    lesson: "parallel-strategies",
  },
  {
    id: "stride",
    en: "Stride",
    zh: "步幅",
    definition:
      "张量某个索引增加 1 时，底层存储偏移增加的元素数。转置可改变步幅而共享原存储。",
    confusion: "以元素计的偏移与以字节计的地址",
    lesson: "tensors",
  },
  {
    id: "sharding",
    en: "State Sharding",
    zh: "训练状态分片",
    definition:
      "把参数、梯度或优化器状态的所有权划给进程组中的不同 rank，计算需要时再通信或重建。",
    confusion: "空闲时的常驻状态与算子执行时的峰值",
    lesson: "zero-fsdp",
  },
  {
    id: "data-parallelism",
    en: "Data Parallelism",
    zh: "数据并行",
    definition:
      "多个模型副本分别处理样本，聚合梯度并进行一致的参数更新。默认平均梯度时，要先对齐各进程的 loss 归一方式。",
    confusion: "平均 rank 梯度与平均有效 token 梯度",
    lesson: "pytorch-ddp",
  },
  {
    id: "pipeline-bubble",
    en: "Pipeline Bubble",
    zh: "流水线空泡",
    definition:
      "在选定调度与时间窗下，阶段因依赖等原因无法执行本批次计算的空闲时段。估算占比时须明确分母。",
    confusion: "空闲占总时间的比例与相对理想时间的额外开销",
    lesson: "pipeline",
  },
  {
    id: "context-parallelism",
    en: "Context Parallelism",
    zh: "上下文并行",
    definition:
      "将序列片段分给不同进程；注意力计算仍需获取远端上下文或其等价统计量，才能得到正确输出和梯度。",
    confusion: "切分序列激活与移除跨片段注意力",
    lesson: "sequence-context",
  },
  {
    id: "grouped-gemm",
    en: "Grouped GEMM",
    zh: "分组矩阵乘",
    definition:
      "将一组矩阵乘问题交给同一次分组计算，各问题的形状和地址可以不同。不同专家的 token 数决定各自的 M 维。",
    confusion: "一次分组 launch 与所有矩阵都填充到最大行数",
    lesson: "grouped-gemm",
  },
  {
    id: "expert-capacity",
    en: "Expert Capacity",
    zh: "专家容量",
    definition:
      "一次路由中专家可接受的分派上限。实际取整、溢出处理和统计粒度由具体策略决定。",
    confusion: "被拒绝的专家分派与整条 token 被丢弃",
    lesson: "moe-routing",
  },
  {
    id: "parallel-folding",
    en: "Parallel Folding",
    zh: "并行折叠",
    definition:
      "在同一组物理设备上，按层或子模块使用不同的逻辑并行分组，使注意力与专家各自选用合适的切分。",
    confusion: "同一设备集合的两种分解与再乘一遍 EP 因子",
    lesson: "parallel-folding",
  },
  {
    id: "kv-cache",
    en: "KV Cache",
    zh: "键值缓存",
    definition:
      "自回归解码时保存已处理位置在各层的 key 与 value，以便后续 query 复用。容量与 KV 头数、长度和精度相关。",
    confusion: "查询头数与 KV 头数",
    lesson: "kv-cache",
  },
  {
    id: "kernel-fusion",
    en: "Kernel Fusion",
    zh: "算子融合",
    definition:
      "将多段计算放在同一 kernel 内，让中间值可以留在寄存器或片上存储。收益同时受资源占用和访存模式影响。",
    confusion: "减少一次全局写读与完全消除所有内存流量",
    lesson: "triton",
  },
  {
    id: "critical-path",
    en: "Critical Path",
    zh: "关键路径",
    definition:
      "在给定依赖和资源调度下，决定作业最早完成时刻的操作序列。某个操作缩短后，另一条支路可能成为最长路径。",
    confusion: "占时最长的单一操作与决定整步时长的依赖链",
    lesson: "communication-tail",
  },
  {
    id: "checkpoint",
    en: "Training Checkpoint",
    zh: "训练断点",
    definition:
      "足够恢复训练的一致性状态，可包含模型、优化器、随机数生成器和数据迭代位置。分片同时可用与版本一致是恢复的前提。",
    confusion: "状态恢复与激活重计算",
    lesson: "checkpoints",
  },
];
export const termAnchor = (id: string) => "term-" + id;
