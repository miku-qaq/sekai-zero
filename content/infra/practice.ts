export const levels = ["基础", "进阶", "科研"] as const;
export type ExamLevel = (typeof levels)[number];

export interface CodingTask {
  id: string;
  level: ExamLevel;
  title: string;
  skill: string;
  signature: string;
  contract: string;
  example: string;
  hint: string;
  lesson: string;
}
export const codingTasks: CodingTask[] = [
  {
    id: "view",
    level: "基础",
    title: "张量视图寻址",
    skill: "沿着底层存储找到一个元素。",
    signature: "view_offset(shape, strides, base, coord)",
    contract:
      "输入整数形状、以元素计的 stride、存储起点和零基下标。返回元素偏移。秩不相等、负下标或越界抛 ValueError。支持零步幅与标量。调用者保证存储区有效。",
    example: "shape=[2,3]，strides=[1,4]，base=2，coord=[1,2] → 11。",
    hint: "把各轴走过的元素数加到 base。形状为 [] 的标量没有轴，仍有一个位置。",
    lesson: "tensors",
  },
  {
    id: "block",
    level: "基础",
    title: "复现一个 block 的树形归约",
    skill: "为下一步 CUDA 实现建立 CPU 参考。",
    signature: "block_tree(values, threads)",
    contract:
      "threads 为正的二次幂，否则抛 ValueError。先让 lane i 将 i、i+threads… 的值求和，再逐轮将活跃数组的后半加到前半。返回初始局部和与每轮同步后的活跃前缀。空输入各 lane 取 0。",
    example: "[1,2,3,4,5,6,7]、4 个线程 → [[6,8,10,4],[16,12],[28]]。",
    hint: "不要保存同一个可变列表的多个引用。上一轮的值要在这一轮被所有 lane 读完。",
    lesson: "reduce",
  },
  {
    id: "ring",
    level: "进阶",
    title: "生成 Ring All-Reduce 通信计划",
    skill: "验证每个 chunk 都恰好包含所有 rank 的贡献。",
    signature: "ring_steps(rank, world)",
    contract:
      "rank 从 0 起，world>0，非法输入抛 ValueError。每步向后继发送、从前驱接收。RS 首步发送本 rank 编号的 chunk，随后发送刚收到的 chunk。AG 从刚归约完的 chunk 开始。返回每步的 (阶段 'RS' 或 'AG', 发送 chunk, 接收 chunk)。",
    example: "rank=0，world=2 → [('RS',0,1),('AG',1,0)]。",
    hint: "最后一轮 RS 接收的是 (rank+1) mod world。与邻居核对每一步的发送编号和接收编号。",
    lesson: "collectives",
  },
  {
    id: "route",
    level: "进阶",
    title: "生成专家并行 dispatch 与逆置换",
    skill: "从路由选择恢复原 token 与副本次序。",
    signature: "route_plan(topk, owner, world)",
    contract:
      "将每个 token 的专家列表按 token、选择顺序展开，并给各副本编号。owner[e] 是专家所属 rank。按目的 rank 升序稳定打包，返回各目的计数、打包位→原编号、原编号→打包位。非法专家、owner 或 world 抛 ValueError。空 batch 合法。",
    example:
      "topk=[[0,2],[1,0]]，owner=[1,0,1]，world=2 → ([1,3],[2,0,1,3],[1,2,0,3])。",
    hint: "目的 rank 和专家号是两种坐标。先用 rank 分桶，最后按打包后的下标回填逆置换。",
    lesson: "megatron-dispatch",
  },
  {
    id: "weights",
    level: "科研",
    title: "有效 token 不均时的 DDP 更新",
    skill: "让一次分布式更新等价于全局逐 token 均值。",
    signature: "loss_weights(counts)",
    contract:
      "counts[r][m] 给出 rank r 在第 m 个微批的有效 token 数。返回同形的权重，乘到各局部平均损失上，再按默认 DDP 规则平均梯度。零计数处调用者提供连到模型的零损失。整个窗口为空返回 None。负计数、无 rank 或不同步的窗口宽度抛 ValueError。",
    example: "[[1,3],[0,4]] → [[0.25,0.75],[0,1]]。",
    hint: "先写全局分母 C。因为 reducer 还除以进程数，反向前每个局部均值应乘 world×c/C。",
    lesson: "gradient-accumulation",
  },
  {
    id: "pairs",
    level: "科研",
    title: "分析训练 step 的配对耗时",
    skill: "保留配对结构并分辨几何平均与吞吐加总。",
    signature: "paired_speedup(baseline_ms, candidate_ms)",
    contract:
      "两列数据来自相同输入和条件下的逐次配对。返回每对 baseline/candidate 的几何平均与严格变快的对数。拒绝长度不同、空组、非正与非有限的时长（ValueError）。返回值按 1e-8 相对容差检查。",
    example: "[10,20,8] 对 [5,10,16] → (2 的立方根, 2)。",
    hint: "在 log 域对每对时间差求均值，再取指数。该统计量给每对同等权重，不代表总训练时长的加速比，也不提供置信区间。",
    lesson: "experiment-design",
  },
];

export interface ExamQuestion {
  id: string;
  level: ExamLevel;
  area: string;
  prompt: string;
  options?: string[];
  unit?: string;
  answer: number;
  explanation: string;
  lesson: string;
}
// Each level has two parallel four-question forms; answer numbers on choice items are zero-based.
export const questionBank: ExamQuestion[] = [
  {
    id: "f-a1",
    level: "基础",
    area: "内存寻址",
    prompt:
      "FP32 视图的 shape=[3,2]，stride=[1,4]，storage_offset=2。下标 [2,1] 相对存储起点的字节偏移是多少？",
    unit: "B",
    answer: 32,
    explanation: "元素偏移为 2+2×1+1×4=8，FP32 每元素 4 字节，8×4=32 B。",
    lesson: "tensors",
  },
  {
    id: "f-a2",
    level: "基础",
    area: "反向微分",
    prompt: "a=x²，L=a²+a，x=2。从清空的梯度缓冲出发，一次 backward 后 dL/dx 为多少？",
    answer: 36,
    explanation: "a=4，dL/da=2a+1=9，da/dx=4。两段相乘得到 36。",
    lesson: "reverse-autograd",
  },
  {
    id: "f-a3",
    level: "基础",
    area: "CUDA 执行",
    prompt:
      "一个 block 做树形求和，每个 lane 负责初始化一个后续可能被读取的共享槽。最后一批有些 lane 没有输入，哪些线程应参与初始化和块级屏障？",
    options: [
      "只让有输入的线程抵达",
      "让所有参与该块的线程抵达，无输入的 lane 用加法单位元",
      "只让 lane 0 抵达",
    ],
    answer: 1,
    explanation:
      "每个 lane 都要给自己的共享槽写入有效值，无输入时写加法单位元 0，再按同一顺序经过屏障。若无输入的 lane 提前退出，配对的 lane 可能读到未初始化的槽。",
    lesson: "block-barriers",
  },
  {
    id: "f-a4",
    level: "基础",
    area: "损失归一化",
    prompt:
      "独立序列长度为 4 和 2，使用序列内下一个词作为标签。未做 padding，得到多少个监督位置？",
    answer: 4,
    explanation: "两条序列分别贡献 3 和 1 个相邻词对。",
    lesson: "lm-training-step",
  },
  {
    id: "f-b1",
    level: "基础",
    area: "内存寻址",
    prompt:
      "FP16 广播视图 shape=[4,3]、stride=[0,1]、storage_offset=5。下标 [3,2] 相对存储起点的字节偏移是多少？",
    unit: "B",
    answer: 14,
    explanation: "首轴步幅为 0，元素偏移 5+2=7，每个 FP16 两字节。",
    lesson: "tensors",
  },
  {
    id: "f-b2",
    level: "基础",
    area: "反向微分",
    prompt: "y=(x²,3x)，在 x=2 时用上游向量 (1,−2) 对 y 反向。得到的输入梯度是多少？",
    answer: -2,
    explanation: "向量–雅可比乘积为 1×(2x)−2×3，代入 x=2 得 −2。",
    lesson: "reverse-autograd",
  },
  {
    id: "f-b3",
    level: "基础",
    area: "CUDA 执行",
    prompt:
      "CUDA kernel 已经异步提交。想计量它在指定 stream 上的设备执行区间，应采用哪种做法？",
    options: [
      "只用 CPU 计时器包住 launch 调用",
      "在 launch 后立刻读取终端时间",
      "在同一 stream 前后记录 CUDA event，并等待结束事件完成",
    ],
    answer: 2,
    explanation:
      "同流事件约束设备顺序，等待结束事件完成后可以读取两次记录之间的时间。单独包住 launch 可能只测到主机提交。",
    lesson: "streams",
  },
  {
    id: "f-b4",
    level: "基础",
    area: "损失归一化",
    prompt: "四个有效位置的负对数似然均为 ln(3)。按 token 汇总的困惑度是多少？",
    answer: 3,
    explanation: "平均负对数似然仍为 ln(3)，取指数得到 3。",
    lesson: "ppl-evaluation",
  },
  {
    id: "i-a1",
    level: "进阶",
    area: "集合通信",
    prompt:
      "四 rank 的均匀 Ring All-Reduce，每个 rank 输入 32 KiB。两个阶段合计每个 rank 发送多少净载荷？",
    unit: "KiB",
    answer: 48,
    explanation: "每步发 8 KiB，两阶段共 6 步，合计 48 KiB。",
    lesson: "collective-cost",
  },
  {
    id: "i-a2",
    level: "进阶",
    area: "张量并行",
    prompt:
      "行并行线性层的两个 rank 各算部分和 u、v，完整偏置 b 要加一次。哪个结果正确？",
    options: ["(u+b)+(v+b)", "u+v+b", "(u+v+b)/2"],
    answer: 1,
    explanation: "输入特征分片产生对同一输出的部分和。相加形成完整结果后再加一次偏置。",
    lesson: "tensor-parallel-linear",
  },
  {
    id: "i-a3",
    level: "进阶",
    area: "专家路由",
    prompt:
      "按源×目的 rank 的路由矩阵为 [[2,3],[1,4]]。每份向量 3 KiB，仅算一次跨 rank dispatch，净载荷多少？",
    unit: "KiB",
    answer: 12,
    explanation: "非对角项有 3+1=4 份，载荷是 4×3=12 KiB。未计 combine 和协议。",
    lesson: "megatron-dispatch",
  },
  {
    id: "i-a4",
    level: "进阶",
    area: "同步与重叠",
    prompt:
      "反向支路和打包通信支路同时在第 4 ms 开始，分别耗时 7 和 5 ms。随后更新 2 ms，整步何时结束？",
    unit: "ms",
    answer: 13,
    explanation: "两边最晚在 4+7=11 ms 到齐，再更新 2 ms。",
    lesson: "trace-critical-path",
  },
  {
    id: "i-b1",
    level: "进阶",
    area: "集合通信",
    prompt:
      "8 rank 的均匀 Ring All-Reduce，各 rank 输入 64 KiB。每个 rank 仅在 Reduce-Scatter 阶段发送多少？",
    unit: "KiB",
    answer: 56,
    explanation: "每步 8 KiB，Reduce-Scatter 走 7 步，发送 56 KiB。",
    lesson: "collectives",
  },
  {
    id: "i-b2",
    level: "进阶",
    area: "张量并行",
    prompt:
      "gate 和 up 的中间维均被两个 rank 切分。怎样才能在各 rank 本地计算 SwiGLU 的逐元素乘？",
    options: [
      "gate 与 up 必须切到相同的特征编号",
      "任意两片只要形状一致即可",
      "必须先把两个投影沿词表维规约",
    ],
    answer: 0,
    explanation:
      "两个元素相乘时需代表相同中间特征。结果局部正确后才可进入下投影与部分和规约。",
    lesson: "gated-ffn",
  },
  {
    id: "i-b3",
    level: "进阶",
    area: "专家路由",
    prompt:
      "6 个 token，每个选择两个专家，无丢弃。按目的 rank 打包的 send_counts 总和是多少？",
    unit: "份副本",
    answer: 12,
    explanation:
      "每个 token 有两份路由记录。sum(send_counts)=6×2。其中可能含本地副本。",
    lesson: "moe-routing",
  },
  {
    id: "i-b4",
    level: "进阶",
    area: "同步与重叠",
    prompt:
      "一个梯度桶最后一个参数在第 8 ms 就绪，前一桶占用通信流到第 10 ms，本桶通信 3 ms。何时完成？",
    unit: "ms",
    answer: 13,
    explanation: "开始时刻为 max(8,10)=10，再执行 3 ms。",
    lesson: "ddp-buckets",
  },
  {
    id: "r-a1",
    level: "科研",
    area: "梯度等价",
    prompt:
      "默认 DDP 在 2 个 rank 之间平均，累积窗口有效 token 共 8 个。某微批有 3 个 token，其局部均值应乘什么系数？",
    answer: 0.75,
    explanation: "先乘 world×c/C=2×3/8=0.75，使跨 rank 平均后的贡献为 3/8。",
    lesson: "gradient-accumulation",
  },
  {
    id: "r-a2",
    level: "科研",
    area: "实验设计",
    prompt:
      "两个输入上基线耗时 [10,20] ms，新实现 [5,40] ms。逐对加速比的几何平均是多少？",
    answer: 1,
    explanation:
      "两对的比值是 2 和 0.5，乘积为 1，开平方仍为 1。总耗时比 30/45 是另一种汇总。",
    lesson: "experiment-design",
  },
  {
    id: "r-a3",
    level: "科研",
    area: "MoE 正确性",
    prompt:
      "dispatch 交换后吞吐升高，但同权重、关闭 dropout 的输出有偏差。最优先做哪项能定位机制？",
    options: [
      "增大 batch 重测吞吐",
      "先放宽所有数值容差",
      "用带唯一编号的 token 检查每一路由副本、逆置换及 combine 权重",
    ],
    answer: 2,
    explanation:
      "先排查路由身份和合并语义，尤其是同一 token 的多个专家副本。吞吐变化无法解释输出偏差。",
    lesson: "megatron-dispatch",
  },
  {
    id: "r-a4",
    level: "科研",
    area: "性能归因",
    prompt:
      "基线与新实现分别用 4 张、8 张卡，只有后者对同一模型 step 的耗时。直接声称某个 kernel 提速的主要问题是什么？",
    options: [
      "没有固定资源和对照，无法归因到 kernel",
      "8 张卡一定更慢",
      "只要损失不变即可证明原因",
    ],
    answer: 0,
    explanation:
      "固定拓扑、批量、配置和输入，分别量端到端、trace 与局部算子，再用消融验证解释。",
    lesson: "scaling-experiment",
  },
  {
    id: "r-b1",
    level: "科研",
    area: "梯度等价",
    prompt:
      "四个 DDP rank 仅 rank 2 有有效 token，优化目标是全局逐 token 均值。默认梯度平均前，rank 2 的局部均值该乘多少？",
    answer: 4,
    explanation:
      "所有有效 token 都在 rank 2，本地权重为 4×C/C=4。其余 rank 贡献零并参与同样的同步。",
    lesson: "pytorch-ddp",
  },
  {
    id: "r-b2",
    level: "科研",
    area: "实验设计",
    prompt: "同一组输入配对比较，逐对加速比为 1、4 和 2。几何平均是多少？",
    answer: 2,
    explanation: "乘积 8，立方根为 2。平局的那一对也在样本内。",
    lesson: "experiment-design",
  },
  {
    id: "r-b3",
    level: "科研",
    area: "MoE 正确性",
    prompt:
      "两个专家各分到一半 token，但每个 token 可能跨机。还需要哪项才能估计逻辑跨机载荷？",
    options: [
      "打印专家总数",
      "按源与目的节点统计的路由矩阵及每份向量字节数",
      "只追踪辅助损失的数值",
    ],
    answer: 1,
    explanation:
      "列和相同的矩阵可以有不同非对角项。跨节点副本数乘载荷，才能估计一次 dispatch 的跨机流量。",
    lesson: "expert-placement",
  },
  {
    id: "r-b4",
    level: "科研",
    area: "性能归因",
    prompt: "稀疏专家 GEMM 内核变快了，但整步未变快。哪类证据最能检查解释？",
    options: [
      "列出改变前后的 GPU 型号名称",
      "比较两个 commit 的代码行数",
      "检查最慢 rank 的关键路径，以及计算、通信间的重叠变化",
    ],
    answer: 2,
    explanation:
      "局部工作可能始终被另一条支路遮住，也可能因资源竞争改变了通信时长。按依赖重建端到端时间线。",
    lesson: "communication-tail",
  },
];
