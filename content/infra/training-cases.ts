import type { Lesson } from "./types.ts";
const edition = {
  version: "1.0",
  updated: "2026-11-27",
  quality: { reviewed: true, sources: true, code: false, benchmark: false },
};
export const trainingCases: Lesson[] = [
  {
    ...edition,
    id: "pipeline",
    module: "08",
    title: "流水线的一个空槽从哪里来",
    english: "Scheduling Pipeline Microbatches",
    summary:
      "从两个阶段、两个微批开始，推导 GPipe 的时间线，再观察 1F1B 对激活寿命的影响。",
    level: "进阶",
    minutes: 40,
    prerequisites: ["parallel-strategies"],
    goals: ["用依赖约束排出前反向时间槽", "区分空泡占比与相对理想计算的额外开销"],
    simulator: "pipeline",
    sections: [
      {
        depth: "L1",
        title: "梯度还没有回来时，可以做什么",
        paragraphs: [
          "将四层网络按深度均分给 S0 和 S1。微批 0 的第一个激活离开 S0 后，S1 开始算后半段，S0 则能处理微批 1。不同阶段持有不同参数，后半段无法在输入到达前启动。反向传播要沿相反方向送回边界激活的梯度。",
          "本章的流水线使用同步权重，一个全局批次所有微批完成梯度累加后才更新各自的优化器状态。若每个微批的损失按相同数量的有效样本取平均，累加微批梯度时再除以微批数就得到整批平均。若每个微批的有效 token 数不同，要按各自有效 token 数加权。",
        ],
      },
      {
        depth: "L2",
        title: "手排六个时间槽",
        paragraphs: [
          "每格能放一次前向或反向。阶段内按时间从左读到右，F0 是微批 0 前向，B0 是它的反向。为方便追踪，这个示例先完成全部前向，再优先反向最近完成的微批。两个阶段各有四个忙碌槽，空闲两个。",
          "若 p 个阶段、m 个微批，首个微批经过 p 个阶段，需要 p 个槽才到达最后一个阶段的出口，后续 m−1 个微批每槽完成一个。即使 m 小于 p，这个计数也成立。反向镜像，全部历时 2(m+p−1) 个槽。在任一阶段上，空闲的 2(p−1) 槽除以实际历时 2(m+p−1)，得到空泡占比。若把同一段空闲时间除以理想忙碌时间 2m，则额外开销比为 (p−1)/m。",
        ],
        table: {
          headings: ["阶段", "1", "2", "3", "4", "5", "6"],
          rows: [
            ["S0", "F0", "F1", "空", "空", "B1", "B0"],
            ["S1", "空", "F0", "F1", "B1", "B0", "空"],
          ],
        },
        formula: "空泡占比 = (p−1)/(m+p−1)",
      },
      {
        depth: "L3",
        title: "改变排程后，要重算显存与时间",
        paragraphs: [
          "GPipe 的早期阶段需为多个已前向微批保留反向所需状态；启用重计算会改变保留内容。同步 1F1B 在预热后穿插一次前向和一次反向，能更早释放部分缓存。把每个激活从产生到最后一次使用画成区间，逐槽相加才能得到峰值。",
          "Interleaved pipeline 让每个物理 rank 持有多个虚拟 stage，改变填充排空与 P2P 次数。公平比较时固定全局批量、序列长度、精度、总卡数，报告各 stage 的前反向实测时长、最慢阶段、跨机边界及激活峰值。阶段不等长时，用逐操作的依赖模拟替换等长槽公式。",
        ],
      },
    ],
    mentor:
      "先遮住 B0，找到 S0 可以执行它所需的两个条件：来自 S1 的梯度已经到达，且本地有对应的前向状态。",
    exercise: {
      question:
        "p=4、m=4 的等长同步流水，空泡占实际时间多少？固定全局批量，将微批数翻倍会怎样？",
      answer:
        "占比是 3/7。m 增为 8 时槽模型给出 3/11；同一全局批量意味着每个微批变小，GEMM 形状和每槽耗时会改变，真实加速需重新测量。",
    },
    references: [
      {
        title: "GPipe 原始论文 · 微批与重计算",
        url: "https://arxiv.org/abs/1811.06965",
      },
      {
        title: "Megatron-LM · 非交错及交错调度",
        url: "https://arxiv.org/abs/2104.04473",
      },
    ],
  },
  {
    ...edition,
    id: "grouped-gemm",
    module: "09",
    title: "相同数量的 token，为什么需要更多 tile",
    english: "Grouped GEMM and Expert Shapes",
    summary:
      "将四个专家的输入逐一分块，核对有效 FLOP、取整后的块数与单次 grouped launch 的不同作用。",
    level: "科研",
    minutes: 45,
    prerequisites: ["moe-routing", "gemm"],
    goals: [
      "从专家直方图得到分组 GEMM 的矩阵形状",
      "用公平基线区分重排、调度与块填充成本",
    ],
    simulator: "grouped",
    papers: ["megablocks", "tutel"],
    sections: [
      {
        depth: "L1",
        title: "同一层里同时出现四个 M",
        paragraphs: [
          "专家 e 的第一层投影为 Xₑ[Mₑ,H] 乘 Wₑ[H,F]。H 和 F 可以对齐，行数 Mₑ 取决于当前批次的路由。一个专家有零行时，无需为它计算输出。四个专家各处理四行与分布 [6,2,4,4] 都是 16 行，按 2·MₑHF 计的有效 FLOP 总数相同。",
          "沿 M 每四行为一块，均匀输入恰好四块。把两行从第二个专家移到第一个，第一个需要两块，第二个仍需一块，一共五块。这个差别在单个平均 M 中已经丢失。",
        ],
      },
      {
        depth: "L2",
        title: "沿着一个 tile 找到它属于哪个专家",
        paragraphs: [
          "固定 M、N 两维块宽 Bₘ 与 Bₙ，专家的输出 tile 数为 ceil(Mₑ/Bₘ)·ceil(F/Bₙ)。对每个专家的 tile 数做前缀和，便可把全局 tile 序号还原为专家编号和该专家内部的坐标。以 [2,1,1,1] 为例，编号 0、1 属于专家 0，2 属于专家 1。",
          "CUTLASS 文档中的 persistent grouped kernel 将多个问题合到一次 launch，其文档描述的调度器按轮转顺序把全局 tile 编号分给常驻 threadblock；同一个 block 可以连续处理属于不同问题的多个 tile。这能改变 launch 数和工作分配；每个 tile 的边缘屏蔽、寄存器用量、有效数学运算仍须另外计数。同一输出行和专家权重必须按原路由对应。",
        ],
        formula: "有效 FLOP = 2HF Σₑ Mₑ     输出块数 = Σₑ ⌈Mₑ/Bₘ⌉⌈F/Bₙ⌉",
      },
      {
        depth: "L3",
        title: "检验分组是否改善端到端训练",
        paragraphs: [
          "先把专家输入与权重冻结。比较逐专家库调用、相同精度的 grouped 库实现，及适用时的块稀疏实现。用高精度小矩阵逐专家核对输出和梯度，允许适合该精度的相对与绝对误差。同步记录 GEMM 时间之外的排序、通信以及回程。",
          "对于只靠估算所得的额外 tile，需用诊断工具确认具体 kernel 的边缘处理。若模型预测 20% 的行槽空余，只能推断所选分块的形状利用率；warp 并发、缓存和相邻专家的数据复用会影响实际延迟。",
        ],
      },
    ],
    mentor:
      "以 [6,2,4,4]、每块四行为起点。怎样只移动两行，把五个块减到四个？若只移动一行，块数还会减少吗？",
    exercise: {
      question:
        "Bₘ=4、四位专家的 M=[1,1,1,13]，假设 N 恰好一个 tile。有效行占分配行容量的比例是多少？",
      answer:
        "块数 1+1+1+4=7，容量 28 行，比例为 16/28。它只度量本题 M 轴取整，不能视为 SM 利用率。",
    },
    references: [
      {
        title: "CUTLASS · Grouped Kernel Schedulers",
        url: "https://docs.nvidia.com/cutlass/latest/media/docs/cpp/grouped_scheduler.html",
      },
      { title: "MegaBlocks · 块稀疏训练", url: "https://arxiv.org/abs/2211.15841" },
    ],
  },
  {
    ...edition,
    id: "communication-tail",
    module: "09",
    title: "当 All-to-All 遇上梯度桶",
    english: "Communication Contention on the Critical Path",
    summary:
      "改变共享链路上的传输顺序，检验一次更快的 token 交换能否让优化器更早开始。",
    level: "科研",
    minutes: 40,
    prerequisites: ["collectives", "moe-routing"],
    goals: ["从依赖关系判断哪些通信暴露在步末", "给优先调度找到一个没有收益的反例"],
    simulator: "contention",
    papers: ["lina", "fastermoe"],
    sections: [
      {
        depth: "L1",
        title: "哪一次通信结束后才能启动专家计算",
        paragraphs: [
          "考虑反向的一小段：token 交换完成后才能做一段专家计算；一个已就绪的梯度桶也要经过同一条链路，优化器在两条支路都完成后才能前进。设交换的有效载荷为 2 个单位，归约占用等效链路工作量 G 个单位，带宽为每槽 1 个单位。G 已折算成链路量，不能直接代入逻辑梯度张量大小。",
        ],
      },
      {
        depth: "L2",
        title: "缩短一项操作，而步长保持相同",
        paragraphs: [
          "取 G=4、专家计算 C=2。若同时传输时平分带宽，交换完成于 t=4；归约此时尚余 2。专家计算和剩余归约同时于 t=6 结束。若优先交换，它在 t=2 完成；专家于 t=4 结束，归约于 t=6 结束。两个策略都需要六槽。",
          "把 C 改为 4，其他参数不变：均分策略的专家支路需要八槽，优先策略的两支均需六槽。收益来自提前释放计算依赖。模型里的时间槽是演算输入，现实中分块粒度、通信数据量与可用带宽均可能变化。",
        ],
        formula: "Tstep = max(tgrad_end, texchange_end + C)",
      },
      {
        depth: "L3",
        title: "从论文时间线回到可证伪的实验",
        paragraphs: [
          "Lina 的训练机制把通信划分为小操作，在可行时为关键的 All-to-All 让出带宽。检验该机制前，要确认竞争窗口内两类通信经过重叠的物理链路。把其他流上的操作排队时间和执行时间分开标记，观察最慢 rank。",
          "用相同路由轨迹、拓扑、微批和同步边界，对比调好的默认 bucket 配置、顺序通信和分块优先策略。报告孤立通信、并发通信、步尾等待与整步时间。若交换减少的时间全部转移到梯度尾部，应记录这个零收益域；若改变分块还改变了有效带宽，还须对单操作分块开销做消融。",
        ],
      },
    ],
    mentor: "先找出最晚完成的支路，再决定能否从交换加速推导出训练加速。",
    exercise: {
      question: "在本章模型中，交换量 2、G=6、C=1，两种策略的整步时间分别是多少？",
      answer:
        "归约在 t=8 完成。均分时专家在 t=5 完成，优先时在 t=3 完成；两种策略均为 8。",
    },
    references: [
      {
        title: "Lina · 训练期带宽争用及分片调度",
        url: "https://www.usenix.org/conference/atc23/presentation/li-jiamin",
      },
    ],
  },
];
