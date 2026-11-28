import { trainingDerivations } from "./training-derivations.ts";
import type { CourseReview } from "./review-types.ts";

const records: Record<string, CourseReview> = {
  roofline: {
    standardTitle: "Roofline 模型与分层算术强度",
    concepts: ["算术强度", "带宽上界", "计算屋顶"],
    check:
      "FP32 向量更新每元素有两个读、一个写和两个 FLOP，理想算术强度为 1/6 FLOP/B。性能上界取两座屋顶的较小值。",
    boundary:
      "相同程序在 L2 与 DRAM 的字节分母可以不同。峰值数还要和指令类型、精度及稀疏条件相配。",
    source: "https://www2.eecs.berkeley.edu/Pubs/TechRpts/2008/EECS-2008-134.html",
  },
  "trace-critical-path": {
    standardTitle: "执行依赖图与关键路径分析",
    concepts: ["事件依赖", "关键路径", "资源竞争"],
    check:
      "两条并发支路用 6 和 5 µs，先后公共段为 3 和 2 µs，最长路径为 11 µs。缩短 5 µs 的支路最多只会增加其余裕。",
    boundary:
      "trace 中时间上相邻的色块可能没有数据依赖；流顺序、事件等待和共享资源都要核实。",
    source: "https://docs.nvidia.com/nsight-systems/UserGuide/index.html",
  },
  "profiler-counters": {
    standardTitle: "硬件计数器与内存流量测量",
    concepts: ["有效带宽", "DRAM 流量", "计数重放"],
    check:
      "2²⁰ 个 FP32 元素做向量加法产生 12 MiB 的逻辑载荷。若用时 0.2 ms，得到 62.91 GB/s 的有效带宽。",
    boundary:
      "计数器重放可改变缓存状态。不能拿一次干净运行的时间与不同内核范围的流量计算利用率。",
    source: "https://docs.nvidia.com/nsight-compute/ProfilingGuide/index.html",
  },
  collectives: {
    standardTitle: "集合通信语义与环式 All-Reduce",
    concepts: ["All-Reduce", "Reduce-Scatter", "All-Gather"],
    check:
      "四个 rank 做两阶段环，每阶段三轮，每轮每 rank 发四分之一输入；完整输出中的每个坐标都由相同参数身份的四份输入规约。",
    boundary:
      "同形张量若在不同 rank 使用不同的参数顺序，集合操作仍可能顺利完成，训练语义却已错误。",
    source:
      "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/usage/collectives.html",
  },
  "collective-cost": {
    standardTitle: "集合通信的启动与带宽成本模型",
    concepts: ["α–β 模型", "消息分块", "算法带宽"],
    check:
      "按 4 µs 启动和 4 KiB/µs 的单向带宽，四卡环传每 rank 64 KiB 的估计值为 6×(4+16/4)=48 µs。",
    boundary:
      "微基准拟合的斜率可能跨不过协议切换点；nccl-tests 的 busbw 也不是某条链路的直接计数。",
    source: "https://github.com/NVIDIA/nccl-tests/blob/master/doc/PERFORMANCE.md",
  },
  "process-groups": {
    standardTitle: "进程组、并行坐标与 rank 映射",
    concepts: ["进程组", "并行坐标", "通信顺序"],
    check:
      "采用 r=4d+2p+t 时，rank 3 的坐标为 (0,1,1)。只变 t、p、d 分别得到 [2,3]、[1,3]、[3,7]。",
    boundary:
      "rank 编号按作业映射定义。即使组成员集合相同，集合调用顺序不同也可能造成等待。",
    source: "https://docs.pytorch.org/docs/2.9/distributed.html",
  },
  "rdma-path": {
    standardTitle: "GPU Direct RDMA 与多节点数据路径",
    concepts: ["GPUDirect RDMA", "PCIe 拓扑", "共享出口"],
    check:
      "共享 8 GB/s 出口同时承担两份 32 MB 的单向载荷，单计出口的完成时间下界是 8 ms。",
    boundary:
      "点对点的可达性、网卡注册与有效拓扑依赖驱动、硬件和容器设置；仅知道有 RDMA 网卡不能证明作业实际采用该路径。",
    source: "https://docs.nvidia.com/cuda/gpudirect-rdma/",
  },
  "parallel-strategies": {
    standardTitle: "数据、张量与流水并行的张量所有权",
    concepts: ["数据并行", "张量并行", "流水并行"],
    check:
      "列切第一层后本地计算激活，行切第二层给出同形部分和；将各内积的局部贡献相加后才有完整输出。",
    boundary:
      "批量被 TP 组共同处理，计算全局批量时不能再乘 TP 度数。流水微批数也须对应同一次更新。",
    source: "https://arxiv.org/abs/1909.08053",
  },
  "gradient-accumulation": {
    standardTitle: "分布式梯度累积与损失归一化",
    concepts: ["梯度累积", "有效 token", "DDP 平均"],
    check:
      "各 rank 对本地损失求和再经默认 DDP 平均时，结果需乘 D/N。两个 rank 的局部和为 −8、−7 且 N=5 时，全局梯度为 −3。",
    boundary:
      "换成自定义的 SUM 通信钩子后，D 因子也要相应去掉。整组必须用相同的更新或跳步决定。",
    source: "https://www.vldb.org/pvldb/vol13/p3005-li.pdf",
  },
  "activation-checkpointing": {
    standardTitle: "激活生命周期与反向重计算",
    concepts: ["激活重计算", "随机状态", "峰值内存"],
    check:
      "普通六段链的六份 4 MiB 输入共 24 MiB，按两段一组只在前向结束时保留三份边界，共 12 MiB。",
    boundary:
      "前向结束的保留量不是峰值。反向的临时量、重算时的 RNG 状态和副作用都会影响结论。",
    source: "https://arxiv.org/abs/1604.06174",
  },
  "optimizer-state": {
    standardTitle: "优化器状态、权重衰减与显存会计",
    concepts: ["AdamW", "状态分片", "内存账本"],
    check:
      "10 个 FP32 参数在梯度已分配时，参数、梯度、两份矩各占 40 B，共 160 B；独立的 step 标量需另外计。",
    boundary:
      "主权重、AMSGrad 的额外状态与分配器保留空间取决于实现；每参数多少字节需要列出具体项。",
    source: "https://arxiv.org/abs/1711.05101",
  },
  "distributed-sampler": {
    standardTitle: "数据并行采样、补齐与 epoch 边界",
    concepts: ["分布式采样", "重复样本", "尾批"],
    check:
      "对五条样本、两个副本，关闭 shuffle 并补齐时，两个分片为 [0,2,4] 和 [1,3,0]。其中 0 被评估两次。",
    boundary:
      "Sampler 和 DataLoader 的 drop_last 作用阶段不同；评估分布应以有效唯一的样本身份为准。",
    source: "https://docs.pytorch.org/docs/2.9/data.html",
  },
  "tensor-parallel-linear": {
    standardTitle: "张量并行线性层及其反向传播",
    concepts: ["列并行", "行并行", "梯度归约"],
    check:
      "y=xW 的列分片能本地计算输出切片；反向 dX=Σᵣ GᵣWᵣᵀ，需合并持有不同输出列的 rank 的贡献。",
    boundary:
      "PyTorch Linear 常按 [out,in] 存权重；数学的行列命名须与代码中的实际存储轴对齐。",
    source: "https://arxiv.org/abs/1909.08053",
  },
  "sequence-context": {
    standardTitle: "序列并行与上下文并行的通信语义",
    concepts: ["序列并行", "上下文并行", "复制参数梯度"],
    check:
      "若四个 CP rank 各有 24 MiB 的 KV，转三次每 rank 发 72 MiB；对不同 token 复制使用的归一化尺度，其参数梯度要按相应组聚合。",
    boundary:
      "切同一条序列的不同位置不等于增加独立训练样本；全局损失分母不可重复计数。",
    source: "https://arxiv.org/abs/2205.05198",
  },
  "sequence-context-parallel": {
    standardTitle: "Ulysses 的序列轴与头轴重分布",
    concepts: ["All-to-All", "头轴切分", "数据布局"],
    check:
      "从局部序列与全部头变换为全部序列与局部头，元素数守恒。两卡且头均分时，一半元素留本地、另一半交换。",
    boundary:
      "GQA 的 KV 头与查询头数不同，不能仅凭 Q 头可整除就断言 K、V 可用同一切法。",
    source: "https://arxiv.org/abs/2309.14509",
  },
  "ring-attention": {
    standardTitle: "环式注意力与因果计算负载",
    concepts: ["因果掩码", "在线归一化", "负载平衡"],
    check:
      "长度 8 的有效因果配对共 36。连续四行划分得到 10 与 26，首尾成对放置则各为 18。",
    boundary:
      "该计数衡量有效位置对；当内核执行整块运算、序列打包或采用滑窗时，真实工作量需重新统计。",
    source: "https://arxiv.org/abs/2310.01889",
  },
  "zero-fsdp": {
    standardTitle: "ZeRO 与全分片数据并行",
    concepts: ["状态分片", "参数物化", "Reduce-Scatter"],
    check:
      "四个 rank、64 MiB 权重、128 MiB 梯度，若先后两次 all-gather 权重再 reduce-scatter 梯度，单 rank 发送 3/4×256=192 MiB。",
    boundary: "单步峰值要算同时活跃的完整参数组。常驻量除以分片数不能作为峰值。",
    source: "https://arxiv.org/abs/1910.02054",
  },
  "zero-offload": {
    standardTitle: "异构优化器卸载与桶流水",
    concepts: ["CPU 卸载", "DMA", "流水填充"],
    check:
      "单桶的传出、更新和回传互相依赖，三段分别为 2、3、1 单位时，单个桶要 6。只有足够多的桶才会接近 3 的稳态间隔。",
    boundary:
      "同一 PCIe 链路上的收发、页锁定内存和 CPU 核数可能限制并发，不能直接把三项时间取最大。",
    source: "https://www.usenix.org/conference/atc21/presentation/ren-jie",
  },
  pipeline: {
    standardTitle: "流水并行的微批调度与空泡",
    concepts: ["流水空泡", "微批", "全局批量"],
    check:
      "四个等时阶段、四个微批，理想填充与排空模型的空泡占比为 3/7。增加到八个微批时模型给出 3/11。",
    boundary:
      "固定全局批量时增加微批数会缩小每个 GEMM 的形状，槽时长和激活驻留都会跟着改变。",
    source: "https://arxiv.org/abs/1811.06965",
  },
  "interleaved-pipeline": {
    standardTitle: "1F1B 调度与虚拟流水阶段",
    concepts: ["1F1B", "虚拟阶段", "激活在途数"],
    check:
      "微批完成对应的反向之后才能释放所需激活。多个虚拟块分配给同一物理 rank 后应按块的逻辑顺序数跨卡边界。",
    boundary: "气泡公式建立在阶段耗时和调度假设上；虚拟块数本身不能给出整步加速。",
    source: "https://arxiv.org/abs/2104.04473",
  },
  "global-grad-norm": {
    standardTitle: "分片梯度的全局范数与裁剪",
    concepts: ["梯度裁剪", "复制与分片", "平方和归约"],
    check:
      "先按唯一参数坐标求平方和，再开一次平方根；若把同一份梯度重复两遍，得到的范数被放大 √2。",
    boundary:
      "在 FP16 loss scaling 下，需要先恢复梯度尺度。只把各 rank 的局部 L2 范数相加也不等于全局范数。",
    source: "https://docs.pytorch.org/docs/2.9/fsdp.html",
  },
  "auto-parallel": {
    standardTitle: "自动并行的约束搜索与模型校验",
    concepts: ["自动并行", "显存约束", "策略排序"],
    check:
      "候选策略先通过显存约束，再比较调度时间。教材中规划器的并列最优只能说明该成本模型给两者相同的分数。",
    boundary:
      "异构链路、分配器峰值或不均匀阶段耗时可改变可行集，搜索预测与训练实测应保留两份记录。",
    source:
      "https://openaccess.thecvf.com/content/CVPR2025/papers/Lin_UniAP_Unifying_Inter-_and_Intra-Layer_Automatic_Parallelism_by_Mixed_Integer_CVPR_2025_paper.pdf",
  },
  "moe-routing": {
    standardTitle: "稀疏专家路由、分发与合并",
    concepts: ["专家并行", "路由矩阵", "加权合并"],
    check:
      "一条 top-k 分配只对应一个专家贡献。返回时按原 token 汇集所有保留的贡献，再按该路由权重求和。",
    boundary: "按专家总计数的直方图丢失了来源信息，无法由它推出跨节点发送量。",
    source: "https://jmlr.org/papers/v23/21-0998.html",
  },
  "moe-aux-loss": {
    standardTitle: "MoE 负载均衡辅助目标与梯度",
    concepts: ["辅助损失", "硬路由计数", "门控概率"],
    check:
      "在硬选择固定的小邻域，梯度通过每个 token 的软概率传回；专家 A、B 各接一半时，跨 rank 的流量仍可完全不同。",
    boundary:
      "top-k 分配的硬计数需说明除以 T 还是 T·k；还要区分容量裁剪前后及在哪些 rank 上统计。",
    source: "https://jmlr.org/papers/v23/21-0998.html",
  },
  "expert-placement": {
    standardTitle: "专家放置、复制与迁移成本",
    concepts: ["专家放置", "迁移阈值", "梯度同步"],
    check:
      "在原每步 96 KiB、交换后 32 KiB、一次迁移 160 KiB 的算例中，第三步累计才严格省字节。",
    boundary:
      "复制专家改变优化器状态与梯度同步；放置策略的预测轨迹不应包含未来路由信息。",
    source:
      "https://ppopp22.sigplan.org/details/PPoPP-2022-main-conference/20/FasterMoE-Modeling-and-Optimizing-Training-of-Large-Scale-Dynamic-Pre-Trained-Models",
  },
  "grouped-gemm": {
    standardTitle: "分组 GEMM 的专家形状与 tile 调度",
    concepts: ["Grouped GEMM", "边缘 tile", "专家负载"],
    check:
      "计算 M 轴 tile 数时对每个专家分别向上取整。总 token 相同，分布 [6,2,4,4] 与 [4,4,4,4] 在块高 4 时分别需 5 和 4 个块。",
    boundary:
      "行槽利用率不能代替张量核吞吐率，实际执行还与 N/K 维分块、布局和调度策略有关。",
    source:
      "https://docs.nvidia.com/cutlass/latest/media/docs/cpp/grouped_scheduler.html",
  },
  "dropless-tiles": {
    standardTitle: "无丢弃 MoE 的块稀疏执行",
    concepts: ["Dropless MoE", "块稀疏", "容量因子"],
    check:
      "计数 [5,1,0,2] 的八份分配在容量 3 下只保留六份；无丢弃执行必须能回收到全部八份有效贡献。",
    boundary: "块填充只改变执行开销；丢掉有效分配则会直接改变模型主任务的前向与梯度。",
    source: "https://arxiv.org/abs/2211.15841",
  },
  "communication-tail": {
    standardTitle: "MoE 通信竞争与训练关键路径",
    concepts: ["All-to-All", "梯度桶", "暴露通信"],
    check:
      "需同时等待梯度规约及交换后的专家计算时，整步尾部由 max(t_grad, t_exchange+C) 决定。延后某个非关键桶有可能缩短步长。",
    boundary: "如果两类流量走不同物理链路，优先级模型中的带宽争用前提便不成立。",
    source: "https://www.usenix.org/conference/atc23/presentation/li-jiamin",
  },
  "parallel-folding": {
    standardTitle: "稠密层与专家层的并行折叠",
    concepts: ["并行折叠", "专家数据并行", "参数身份"],
    check:
      "八卡示例中 rank 5 的 CP 同伴是 4，持有相同专家副本的另一个 rank 是 1。两种并行组对应不同张量身份。",
    boundary:
      "同一局部下标在不同专家上表示不同参数，错误地跨专家做梯度归约会混淆权重。",
    source:
      "https://docs.nvidia.com/megatron-core/developer-guide/0.15.0/api-guide/moe.html",
  },
  checkpoints: {
    standardTitle: "一致性训练检查点与崩溃恢复",
    concepts: ["原子提交", "分片一致性", "训练状态"],
    check:
      "一份提交清单需绑定训练步、代次、预期分片及摘要。文件半数落盘时，可恢复点仍是上一份完整提交。",
    boundary:
      "同文件系统 rename 的可见性保证与断电持久性不同，远端对象存储也不能直接套用本地原子替换语义。",
    source: "https://docs.python.org/3/library/os.html#os.replace",
  },
  "packed-resume": {
    standardTitle: "序列打包、文档边界与精确续训",
    concepts: ["序列打包", "文档掩码", "数据游标"],
    check:
      "把长度 2 和 1 的两个独立文档拼在一起，内部只有一次下一词监督；若跨边界移位，会凭空多出一个标签。",
    boundary: "恢复训练除了样本游标还可能需要打包器的待填行、随机状态与已提交更新号。",
    source:
      "https://docs.nvidia.com/nemo/megatron-bridge/latest/training/packed-sequences.html",
  },
  "cluster-triage": {
    standardTitle: "集群作业时间线与有效进度",
    concepts: ["作业调度", "故障重放", "有效进度"],
    check:
      "示例中 10 分钟的设备训练含 1 分钟重放，净进展只有 9 分钟。重放应与排队、初始化单独归账。",
    boundary:
      "设备占用时长、主作业墙钟与有效训练进展使用不同分母。定位原始故障还须核对不同 rank 的时钟与日志。",
    source: "https://slurm.schedmd.com/job_state_codes.html",
  },
  "backend-check": {
    standardTitle: "集合通信后端的语义与计时验证",
    concepts: ["Gloo", "NCCL", "HCCL"],
    check:
      "两个 rank 分别输入 16384 个 FP32 的 1 和 2，SUM 后每个 rank 的每个元素应为 3；单 rank 逻辑输入为 65536 B。",
    boundary:
      "异步发起返回时通信可能仍在途。需要在明确的同步边界内记录耗时并检查所有参与者的数据。",
    source:
      "https://github.com/Ascend/pytorch/blob/688c8d27e819dd0bb4b435afda09e3ed62fad7ca/README.md#L155",
  },
  "experiment-design": {
    standardTitle: "系统实验设计与配对不确定性",
    concepts: ["配对实验", "实验单位", "置信区间"],
    check:
      "同一分配的连续 step 共享运行条件。若研究目标涉及不同分配，下采样、随机交替和自助抽样的单位要与独立重复相匹配。",
    boundary:
      "一次运行采 2000 步不等于运行 2000 次。短基准中的细小收益还需按目标工作负载复核。",
    source: "https://kar.kent.ac.uk/33611/45/p63-kaliber.pdf",
  },
  "measurement-contracts": {
    standardTitle: "延迟分布与优化器状态统计口径",
    concepts: ["请求均值", "间隔均值", "状态字节"],
    check:
      "一条请求间隔 20 ms，另一条的四个间隔各 2 ms，按请求等权为 11 ms，合并五个间隔为 5.6 ms。",
    boundary:
      "流式事件可含多个 token；不能从一个事件时间戳还原其内部每枚 token 的到达时间。",
    source: "https://docs.vllm.ai/en/stable/benchmarking/cli/",
  },
  "ppl-evaluation": {
    standardTitle: "自回归语言模型的困惑度估计",
    concepts: ["负对数似然", "有效标签", "滑动窗口"],
    check:
      "总 NLL 应按有效 token 求和。一个概率 1/2 和三个概率 1/8 的目标合并后，PPL=2^{5/2}。",
    boundary:
      "滑窗的重叠提供历史上下文；应避免将同一目标重复评分。不同 tokenizer 的每 token 分母并不通用。",
    source: "https://huggingface.co/docs/transformers/perplexity",
  },
  "scaling-experiment": {
    standardTitle: "强弱扩展与训练时间到质量指标",
    concepts: ["强扩展", "弱扩展", "并行效率"],
    check:
      "固定工作量，从一张卡 120 ms 到四张卡 40 ms，加速比 3、效率 75%，总设备时间却从 120 升到 160 卡·毫秒。",
    boundary:
      "若 global batch 或更新次数变化，每秒 token 增幅无法直接换算为达到同等验证损失的时间。",
    source: "https://mlcommons.org/benchmarks/training/",
  },
};

export const systemsAudit = Object.fromEntries(
  Object.entries(records).map(([id, entry]) => [
    id,
    { ...entry, extension: trainingDerivations[id] },
  ]),
) as Record<string, CourseReview>;
