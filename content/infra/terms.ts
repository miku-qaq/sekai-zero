export const terms = [
  {
    id: "byte-pair-encoding",
    en: "Byte Pair Encoding",
    zh: "字节对编码",
    definition:
      "按已学习的优先级将相邻符号对合并为一个符号。以字节为起点是一种实现选择。",
    confusion: "字符数、UTF-8 字节数与模型 token 数",
    lesson: "tokenizer-bpe",
  },
  {
    id: "rotary-position",
    en: "Rotary Position Embedding",
    zh: "旋转位置编码",
    definition: "对查询和键的成对坐标施加随位置变化的旋转，点积由相对旋转决定。",
    confusion: "缓存中的物理地址与逻辑位置",
    lesson: "rotary-position",
  },
  {
    id: "gqa",
    en: "Grouped-Query Attention",
    zh: "分组查询注意力",
    definition: "多个查询头共用一组键和值，减少每一层随历史长度增长的 KV 状态。",
    confusion: "查询头数量与 KV 头数量",
    lesson: "decoder-block",
  },
  {
    id: "vjp",
    en: "Vector–Jacobian Product",
    zh: "向量与雅可比矩阵的乘积",
    definition:
      "把输出侧的梯度向量与局部雅可比组合，得到输入侧的梯度，无需显式物化整个雅可比。",
    confusion: "多条梯度路径相加与逐元素相乘",
    lesson: "reverse-autograd",
  },
  {
    id: "loss-scaling",
    en: "Loss Scaling",
    zh: "损失缩放",
    definition: "先放大损失，再在更新前还原梯度尺度，帮助有限精度的梯度表示很小的值。",
    confusion: "指数范围、尾数精度以及溢出后的跳步",
    lesson: "mixed-precision",
  },
  {
    id: "reuse-distance",
    en: "Reuse Distance",
    zh: "复用距离",
    definition: "同一缓存行相邻两次访问之间，访问过的其他不同缓存行数。",
    confusion: "相隔的指令数与不同缓存行数",
    lesson: "cpu-locality",
  },
  {
    id: "ttft",
    en: "Time to First Token",
    zh: "首词延迟",
    definition:
      "从约定的请求起点到第一个输出 token 可见的时间；客户端指标还可包含排队和网络。",
    confusion: "prefill 内核时长与端到端首词延迟",
    lesson: "prefill-decode",
  },
  {
    id: "tpot",
    en: "Time per Output Token",
    zh: "平均逐词时间",
    definition:
      "在给定请求内，用首词之后到末词的时长除以后续 token 数，需为仅输出一词的请求单独约定。",
    confusion: "请求内平均间隔、单个间隔与跨请求百分位",
    lesson: "serving-goodput",
  },
  {
    id: "cow",
    en: "Copy-on-Write",
    zh: "写时复制",
    definition: "两个请求可共享只读的物理块，分支需要向共享尾块写入时先复制有效状态。",
    confusion: "前缀相同与尾块可被多个写者同时修改",
    lesson: "paged-attention-cow",
  },
  {
    id: "goodput",
    en: "SLO-constrained Goodput",
    zh: "满足延迟目标的有效吞吐",
    definition:
      "在约定窗口内，统计满足指定服务目标的请求或工作量，并明确单位和成功条件。",
    confusion: "原始吞吐、合格请求率与达标请求比例",
    lesson: "serving-goodput",
  },
  {
    id: "perplexity",
    en: "Perplexity",
    zh: "困惑度",
    definition: "模型对有效目标的平均负对数似然取指数，分母按参与评分的 token 数计算。",
    confusion: "逐 token 加权与按句平均",
    lesson: "ppl-evaluation",
  },
  {
    id: "expert-load",
    en: "Expert Load",
    zh: "专家负载",
    definition:
      "在给定批次和路由阶段内，进入各专家的有效 token 副本数；容量截断前后的统计可能不同。",
    confusion: "路由概率均值、硬选择计数和实际执行行数",
    lesson: "moe-aux-loss",
  },
  {
    id: "loss-normalizer",
    en: "Gradient Accumulation",
    zh: "梯度累积",
    definition:
      "将多个微批的梯度汇入一次更新；按 token 平均时须使用整个累积窗口内的有效数量。",
    confusion: "微批数与损失的归一化分母",
    lesson: "gradient-accumulation",
  },
  {
    id: "quant-group",
    en: "Group-wise Quantization",
    zh: "分组量化",
    definition: "一组权重共享缩放参数；组大小同时影响元数据字节与组内的量化误差。",
    confusion: "标称位宽与包含尺度、填充后的实际大小",
    lesson: "quantized-linear",
  },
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
