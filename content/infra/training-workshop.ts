import type { Lesson } from "./types.ts";

const edition = {
  version: "1.0",
  updated: "2026-11-28",
  quality: { reviewed: true, sources: true, code: true, benchmark: false },
};

export const trainingWorkshop: Lesson[] = [
  {
    ...edition,
    id: "gradient-accumulation",
    module: "08",
    title: "四个微批的梯度该除以几",
    english: "Gradient Accumulation with Uneven Token Counts",
    summary:
      "用两份长度不同的训练数据算出 −3 和 −4 两个答案，再用两个 CPU 进程找出它们分别优化了什么。",
    level: "进阶",
    minutes: 35,
    prerequisites: ["pytorch-ddp"],
    papers: ["ddp"],
    goals: [
      "分清样本数、微批数与有效 token 数",
      "在默认 DDP 梯度平均后恢复全局逐 token 均值",
      "处理本地有效 token 为零的更新",
    ],
    sections: [
      {
        depth: "L1",
        title: "先确定一次更新代表谁",
        paragraphs: [
          "一条训练样本是一段序列，微批是一次前向交给一个数据并行副本的一组样本。梯度累积让同一份参数依次处理多个微批，期间保留梯度，直到约定的更新边界才执行一次 optimizer.step()。",
          "两个数据并行副本，每个微批一条序列，每个副本累积两次，这次更新看过四条序列。若四条序列里分别有 3、1、1、1 个参与预测的目标 token，逐 token 目标函数里的分母是 6。计算这个数时，须按实际监督位置过滤 padding 和被屏蔽的标签。将每条序列的平均损失等权相加，会给三枚 token 的长序列和一枚 token 的短序列相同权重。",
        ],
        formula:
          "完整等大微批时，每次更新的序列数 = 数据并行副本数 × 每副本每微批序列数 × 累积次数",
      },
      {
        depth: "L2",
        title: "用铅笔核对一个权重",
        paragraphs: [
          "令所有输入都预测标量 w，每枚 token 的损失是 (w−y)²/2。在 w=0 时，单枚 token 对 w 的梯度恰为 −y。先把四个微批的梯度求和，再除以有效 token 总数，得到 (−3−3−5−7)/6 = −3。",
          "若先在各微批取均值，四个数会变成 −1、−3、−5、−7，再做均值得 −4。这个结果对应按微批等权的目标。用学习率 0.1 做一次普通 SGD，两个目标分别把 w 从 0 更新到 0.3 和 0.4，差异已经出现在第一步。",
        ],
        table: {
          headings: ["副本", "微批", "有效目标 y", "梯度和", "梯度均值"],
          rows: [
            ["0", "0", "1，1，1", "−3", "−1"],
            ["0", "1", "3", "−3", "−3"],
            ["1", "0", "5", "−5", "−5"],
            ["1", "1", "7", "−7", "−7"],
          ],
        },
      },
      {
        depth: "L2",
        title: "DDP 已经做过一次除法",
        paragraphs: [
          "脚本先在各副本累加未归一化的 loss_sum 对应的梯度，各自得到 −6 和 −12。前一个微批用 no_sync() 包住前向和反向，最后一个微批照常同步。默认 DistributedDataParallel 在两个副本上取平均，因而 .grad 此时为 −9。各副本再乘 2/6，都得到 −3。",
          "D 是参与平均的副本数，N 是它们在本次更新中合计的有效 token 数。两者必须属于同一数据并行组。N 通过对所有本地有效 token 计数做 SUM 取得。若同一序列在张量并行或流水线阶段上出现多份，只在负责不同数据的副本间汇总计数。安装了自定义通信 hook 时，先核对该 hook 的规约和缩放规则。",
        ],
        formula: "全局平均梯度 = DDP 默认返回的梯度 × D / N",
      },
      {
        depth: "L3",
        title: "最后一个微批全是 padding",
        paragraphs: [
          "只要全局 N 大于零，某个副本即使没有有效 token，也要与其他副本按同一顺序进入同步。实验用连接在模型输出上的空张量求和，反向得到零梯度，仍然参加 DDP 的规约。若所有副本合计 N=0，整组一起跳过该次更新，以免除零或让动量、权重衰减推进一步。",
          "核验真实训练时，先用同一组数据、相同初始参数，将累积版本的梯度逐参数对齐到单进程拼接整批的参考值，再观察通信次数。若有 AMP，先 unscale 梯度，完成全局归一化后再裁剪。存在按类别加权的交叉熵时，应按所选损失的定义汇总权重分母，脚本采用每枚有效 token 权重都为 1 的目标。",
        ],
      },
    ],
    mentor:
      "找一条长序列，问自己其中一枚 token 在最终平均数里占几分之几。看它的梯度系数，比只看训练日志里的 batch size 更容易发现缩放错误。",
    exercise: {
      question:
        "两个副本一次各处理一个微批。副本 0 的有效目标全是 2，共四枚。副本 1 只有一枚目标 7。w=0 时，默认 DDP 规约未归一化梯度后得到多少，应该如何更新？",
      answer:
        "本地梯度和是 −8、−7，默认规约得到 −7.5。乘 2/5 得 −3，以学习率 0.1 从 0 更新到 0.3。若平均两个本地均值会得到 −4.5。",
    },
    references: [
      {
        title: "PyTorch Distributed 论文 · Reducer 与梯度同步",
        url: "https://www.vldb.org/pvldb/vol13/p3005-li.pdf",
      },
      {
        title: "PyTorch · DistributedDataParallel 与 no_sync",
        url: "https://docs.pytorch.org/docs/stable/generated/torch.nn.parallel.DistributedDataParallel.html",
      },
      {
        title: "PyTorch · CrossEntropyLoss 的权重、忽略标签与均值",
        url: "https://docs.pytorch.org/docs/stable/generated/torch.nn.CrossEntropyLoss.html",
      },
    ],
    lab: {
      file: "gradient-accumulation.py",
      environment: "Python 3.12、PyTorch 2.9.0，CPU 与 Gloo，允许本机进程通信",
      command: "python3 gradient-accumulation.py",
      check:
        "启动两个进程，断言不等长、单个副本全空、最后一个微批全空三组梯度与整批解析解一致，并检查全组无有效 token 时跳过更新。第一组输出 N=6、grad=-3、w=0.3。",
      benchmark:
        "实验在本机验证默认 DDP 与真实反向传播的数值。跨节点集合通信、混合精度和端到端吞吐需另行测量。",
      status: "双进程 CPU Gloo 已运行",
    },
  },
  {
    ...edition,
    id: "activation-checkpointing",
    module: "08",
    title: "反向传播要用的张量，可以再算出来吗",
    english: "Activation Checkpointing and Recomputation",
    summary:
      "沿六个块追踪激活的存活区间，再用带 dropout 的小网络查明为什么两次前向必须重现相同的随机选择。",
    level: "进阶",
    minutes: 40,
    prerequisites: ["tensors"],
    papers: ["sequence-recomputation"],
    goals: [
      "识别跨越前向和反向而存活的张量",
      "手算分段后保存的边界",
      "验证重算的输出、输入梯度和参数梯度",
    ],
    sections: [
      {
        depth: "L1",
        title: "前向用完的输入为什么还占着内存",
        paragraphs: [
          "设一层计算 y=w×x，反向从后面收到梯度 g。计算参数梯度需要 g×x，计算输入梯度需要 g×w。于是 x 的最后一次使用可能在反向。对整条网络，很多层的中间结果都要等到自己的反向才释放，这部分会随序列长度和微批增大。",
          "激活检查点选定一段计算，仅保留重新执行这段前向所需的输入等状态。轮到它反向时，框架从段首重建所需张量，算完梯度就释放。这里的检查点服务于当前训练步的反向。断点续训文件则把模型、优化器等持久化到存储，两者解决的问题不同。",
        ],
      },
      {
        depth: "L2",
        title: "画六个块，标出最后一次使用",
        paragraphs: [
          "设 x₀ 依次经过 B₁ 到 B₆ 得到 x₆，每块反向只需要自己的输入。每个 x 都占 4 MiB，此处只统计前向结束时为反向保留的块输入。普通执行保留 x₀ 到 x₅，共 24 MiB。每两个块分一段时，保留 x₀、x₂、x₄，仅 12 MiB。",
          "当 B₆ 反向需要 x₅ 时，可从 x₄ 再执行 B₅ 得到 x₅，完成 B₆ 后即可释放 x₅。同理用 B₃ 与 B₁ 重建其他段的内部边界。于是理想化执行在最后一段重建 x₅ 的时刻有四个此类张量同时存活，共 16 MiB。输出 x₆、参数、梯度、算子工作区和分配器缓存都排除在本次计数之外。",
        ],
        table: {
          headings: ["分段", "前向结束留下的块输入", "仅这些输入的体积"],
          rows: [
            ["普通链", "x₀、x₁、x₂、x₃、x₄、x₅", "24 MiB"],
            ["每两块一段", "x₀、x₂、x₄", "12 MiB"],
            ["六块一段", "x₀", "4 MiB，段内重建范围最大"],
          ],
        },
      },
      {
        depth: "L2",
        title: "同一个 dropout 掩码为何重要",
        paragraphs: [
          "训练时 dropout 以概率 p 丢掉元素，保留的元素除以 1−p。取 p=1/2，考虑 f(x)=dropout(x)²，令 x=1。原前向若保留这项，输出是 4，对 x 的导数为 8。反向重算若刚好丢掉它，就会拿另一次随机选择下的零值算梯度。",
          "脚本用相同种子分别运行普通模式和 PyTorch 非重入检查点模式。它对输出、输入梯度、权重梯度逐项做断言。保留随机数状态时三者完全相同。关闭恢复后，第一次前向的输出依旧相同，反向梯度则出现差异。把 dropout 设为零即可复核这个差异的来源。",
        ],
      },
      {
        depth: "L3",
        title: "把模型计数接到一次可重复的对照",
        paragraphs: [
          "PyTorch 的非重入实现可以在所需中间量已重建时提前停止。脚本计数的是块入口执行次数，普通模式一次，检查点模式两次。次数无法说明第二次执行了块内的哪些算子。真实模型还有残差分支、多个张量别名和 fused kernel，不能把前面的 12 MiB 当作设备实测节省量。",
          "比较整层重算和选择性重算时，固定模型、输入、微批、精度和随机源，先比梯度，再分别记录完整训练步时间与峰值已分配显存。计时前做预热并对齐设备。若某个跨段张量还有别处持有，画出那条使用路径，它的存活终点会推迟。带可变状态的模块也需检查重算是否重复更新缓冲区。",
        ],
      },
    ],
    mentor:
      "把张量的产生和最后一次读取分别画在时间线上。重算改变的是这两点之间还必须一直保存哪些值。",
    exercise: {
      question:
        "同一简化链有七块，每三块分一段。前向结束时保留哪些输入？仅据此能求出整步显存峰值吗？",
      answer:
        "三段依次覆盖 B₁–B₃、B₄–B₆、B₇，留下 x₀、x₃、x₆，共 12 MiB。求整步峰值还要列出反向期间重建的中间量、梯度、工作区等同时存活的时刻。",
    },
    references: [
      {
        title: "Chen 等 · Training Deep Nets with Sublinear Memory Cost",
        url: "https://arxiv.org/abs/1604.06174",
      },
      {
        title: "PyTorch · checkpoint 的两种实现与随机数状态",
        url: "https://docs.pytorch.org/docs/stable/checkpoint.html",
      },
      {
        title: "PyTorch 2.9 · checkpoint 实现",
        url: "https://raw.githubusercontent.com/pytorch/pytorch/0fabc3ba44823f257e70ce397d989c8de5e362c1/torch/utils/checkpoint.py",
      },
    ],
    lab: {
      file: "activation-checkpointing.py",
      environment: "Python 3.12、PyTorch 2.9.0，CPU，默认 eager 执行",
      command: "python3 activation-checkpointing.py",
      check:
        "跟踪块入口次数，核对恢复随机状态后的三个张量，复现关闭恢复且 p=0.5 时的梯度差异。覆盖 p=0、仅一块及最后一段不足整段的情形。",
      benchmark:
        "CPU 比较验证重算的数值行为。MiB 表来自等尺寸链的推导，脚本没有采集加速器显存或训练速度。",
      status: "CPU PyTorch 已运行",
    },
  },
  {
    ...edition,
    id: "moe-aux-loss",
    module: "09",
    title: "路由器如何收到专家过热的信号",
    english: "MoE Load-Balancing Auxiliary Loss",
    summary:
      "从四行路由概率手算专家接单比例与平均概率，核对 top-k 的分母，再构造一个辅助损失相同、跨卡流量不同的例子。",
    level: "进阶",
    minutes: 40,
    prerequisites: ["moe-routing"],
    papers: ["switch", "gshard"],
    goals: [
      "从同一批有效 token 算出 fᵢ 与 Pᵢ",
      "解释离散分配如何影响可微的训练信号",
      "用来源到目的地的矩阵补足专家直方图",
    ],
    sections: [
      {
        depth: "L1",
        title: "每个专家收到两类信息",
        paragraphs: [
          "路由器先为一枚 token 产生 E 个分数，经 softmax 得到概率，再挑前 k 名执行专家计算。硬选择回答谁接到单，概率回答路由器有多偏爱各位专家。若少数专家长期接走大部分 token，其他专家获得的训练样本会减少，热门专家还可能超过容量。",
          "观察 T 枚有效 token，每枚无重复地选 k 位专家。本节按容量裁剪前的路由选择计数。对专家 i，将它上榜的次数 nᵢ 除以 Tk，得到它在所有分配里所占的份额 fᵢ。把所有 token 分给 i 的原始 softmax 概率相加再除以 T，得到 Pᵢ。两组数各自加起来都是 1。Pᵢ 包含落选专家的概率。α 是训练者设定的辅助项权重，最终将 Laux 加到主任务损失上。",
        ],
        formula: "fᵢ = nᵢ/(T k)　　Pᵢ = (Σₜ pₜᵢ)/T　　Laux = α E Σᵢ fᵢ Pᵢ",
      },
      {
        depth: "L2",
        title: "把硬计数和软概率分两列",
        paragraphs: [
          "令 E=2、k=1，下表四枚 token 中前三枚选 A，最后一枚选 B。于是 f=(0.75, 0.25)。A 列相加为 2.70，除以四得到 P_A=0.675，B 的平均概率是 0.325。带入公式得到 Laux/α=2×(0.75×0.675+0.25×0.325)=1.175。",
          "改成 top-2 后，每枚都选 A 和 B，分母变成 4×2=8，f 变为 (0.5, 0.5)。路由器的原始概率没变，此时 Laux/α=1。Switch 论文讨论 top-1。这里多选的定义对应 Megatron Core 的 switch_load_balancing_loss_func。换用别的目标时，应重新确认分母以及路由裁剪发生的位置。",
        ],
        table: {
          headings: ["token", "p(A)", "p(B)", "top-1"],
          rows: [
            ["0", "0.90", "0.10", "A"],
            ["1", "0.80", "0.20", "A"],
            ["2", "0.60", "0.40", "A"],
            ["3", "0.40", "0.60", "B"],
          ],
        },
      },
      {
        depth: "L2",
        title: "top-k 是离散的，梯度经过哪里",
        paragraphs: [
          "在一次反向里把硬计数 f 当作常数。当前 f_A 较大，P_A 增加会让损失升高，优化器最小化损失时就会受到降低 A 概率的信号。对 token 0 微增 A 的 logit，保持 B 的 logit 不动，在不跨过选择边界的小邻域内，p(A) 导数为 0.9×0.1，p(B) 导数与它相反。",
          "把这一项代入，归一化损失对该 logit 的导数为 (2/4)×(0.75−0.25)×0.9×0.1=0.0225。脚本用正负 0.00001 的扰动独立算中心差分。f 均匀时，在当前硬选择固定的邻域，辅助项为常数，主任务损失依然能训练路由器。靠近并列分数处可能改变硬选择，有限差分需检查是否跨界。",
        ],
      },
      {
        depth: "L3",
        title: "相同的均衡分数，四枚 token 都可能跨卡",
        paragraphs: [
          "两张卡各自产生两枚 token，卡 0 放专家 A，卡 1 放 B。第一组让每枚 token 更偏爱本地专家。第二组把两卡得到的路由概率行整体互换。两组概率的集合相同，A、B 都各接两单，f 与 P 都是 (0.5, 0.5)，Laux/α 均为 1。跨卡分配次数却分别是 0 与 4。",
          "诊断训练时，先明确统计范围是微批、整步还是某个并行组，分别记录裁剪前的上榜数、实际执行数、被丢弃分配数、来源 rank 到专家所在 rank 的矩阵。专家是否等忙还受专家形状、填充和设备速度影响。把这些量与最慢 rank 的时间对齐，才能解释某次路由调整带来的端到端变化。",
        ],
      },
    ],
    mentor:
      "只给你一张专家接单直方图时，试着交换两个来源 rank 的 token。直方图没变，网络上经过的行数却可能完全改变。",
    exercise: {
      question:
        "三枚有效 token，各选两个专家，A、B、C 分别上榜 3、2、1 次。若平均概率为 (0.5, 0.3, 0.2)，Laux/α 是多少？",
      answer:
        "一共有六次分配，f=(1/2, 1/3, 1/6)。乘积和为 1/4+1/10+1/30=23/60，再乘专家数 3 得 1.15。若误除以三枚 token，f 的和会变成 2。",
    },
    references: [
      {
        title: "Switch Transformers · 原论文公式（4）至（6）的 top-1 辅助损失",
        url: "https://jmlr.org/papers/v23/21-0998.html",
      },
      {
        title: "Megatron Core 0.19 · switch_load_balancing_loss_func 的 top-k 口径",
        url: "https://docs.nvidia.com/megatron-core/developer-guide/0.19.0/apidocs/core/core.transformer.moe.moe_utils.html",
      },
      {
        title: "Megatron-LM · 负载均衡损失源码",
        url: "https://github.com/NVIDIA/Megatron-LM/blob/c550cf6c41c31cd3ec72e05c25ea0c979f2b6631/megatron/core/transformer/moe/moe_utils.py",
      },
    ],
    lab: {
      file: "moe-aux-loss.py",
      environment: "Python 3.9+，标准库，CPU",
      command: "python3 moe-aux-loss.py",
      check:
        "复算 1.175 与 0.0225，对照 top-2 和平分时脚本采用的小编号优先规则，拒绝空总体与越界 k，并比较均衡路由的 0 次和 4 次跨卡分配。",
      benchmark:
        "仅验证 softmax、分配、数值导数和逻辑消息计数。实际带宽、丢弃率与训练质量需要用真实路由轨迹和任务指标评估。",
      status: "CPU 数值与边界断言已运行",
    },
  },
  {
    ...edition,
    id: "expert-placement",
    module: "09",
    title: "该移动 token，还是移动专家",
    english: "Expert Placement, Migration and Replication",
    summary:
      "固定同一份路由轨迹，算清原地执行、交换专家和保留副本的训练通信，再用负载反转与副本梯度检验选择。",
    level: "科研",
    minutes: 45,
    prerequisites: ["moe-routing", "collectives"],
    papers: ["fastermoe", "lina"],
    goals: [
      "由来源到专家的矩阵计算跨卡载荷",
      "比较迁移的一次性成本与复制的每步成本",
      "在多份训练副本上重现同一个参数更新",
    ],
    sections: [
      {
        depth: "L1",
        title: "两位专家都接八单，单子从哪来",
        paragraphs: [
          "设有两个 rank，各放一位专家。每个 rank 产生八枚 token，路由器已经决定每枚的 top-1 专家。下表每一列合计都是八，负载在专家之间均分。rank 0 的六枚去 B，rank 1 的六枚去 A。如果原布局是 A 在 0、B 在 1，十六枚里有十二枚需要跨 rank。",
          "交换两位专家后，模型仍选原来的专家。此时 rank 0 只有两枚去异地 A，rank 1 只有两枚去异地 B，共四枚跨 rank。这个比较固定了输入、路由选择、专家参数和容量，只改变哪个 rank 执行已选专家。若同时修改路由，模型输出也可能变化，实验要另设对照。",
        ],
        table: {
          headings: ["token 来源", "选专家 A", "选专家 B", "合计"],
          rows: [
            ["rank 0", "2", "6", "8"],
            ["rank 1", "6", "2", "8"],
            ["专家输入总数", "8", "8", "16"],
          ],
        },
      },
      {
        depth: "L2",
        title: "迁移的成本要经过多少步才能收回",
        paragraphs: [
          "每行隐藏状态 2 KiB，假设专家输入、输出及其梯度等宽同精度。每次远程分配有四段载荷，前向送输入、送回输出，反向送输出梯度、送回输入梯度，合计 8 KiB。按所有发送端的有效发送字节求和，一份消息只计一次。原布局每步 12×8=96 KiB，交换后每步 4×8=32 KiB。",
          "设每个专家需要迁移 32 KiB 的持久训练状态，交换两位要先付 64 KiB。持续使用相同矩阵，执行一步时两种安排累计都发送 96 KiB，第二步后原布局累计 192 KiB，交换方案 128 KiB。若第二步来源偏好反转成对角线上各六枚，原布局两步只发 128 KiB，交换一次再保持新布局反而发 192 KiB。",
        ],
        formula:
          "迁移方案累计字节 = 一次迁移的状态字节 + Σ每步跨 rank 分配数 × 4 × 行字节",
      },
      {
        depth: "L2",
        title: "复制专家之后，谁负责更新权重",
        paragraphs: [
          "让每张卡都保存 A 和 B 的持久副本，并将每枚 token 路由到本地同一位专家。这个设定消除了远程激活，却增加专家状态和梯度同步。假设每个专家的梯度是 10 KiB，用两个 rank 做一次逻辑 SUM all-reduce，按一次归约加结果回传计，总有效发送量为每位专家 20 KiB，两位合计 40 KiB。它介于原布局的 96 与交换布局稳定后的 32 之间。",
          "设专家 A 的某个参数 w=0，本例单独以其八枚 token 求平均损失 (w−y)²/2。rank 0 有两枚目标 1，rank 1 有六枚目标 3，本地梯度和分别为 −2 和 −18。将和同步，除以八，两份副本用相同初始参数、优化器状态与学习率 0.1 都更新到 0.25。若各按本地均值独立更新，会分别走到 0.1 和 0.3，之后简单平均也只到 0.2。",
          "实际模型须沿用原训练目标的权重。如果完整目标按全局所有 token 求均值，专家梯度也要保留那个分母。迁移时需要在安全的更新边界搬运参数、优化器状态、步数以及布局所需的元数据。复制时要么同步梯度并保持各份优化器状态一致，要么由权威副本更新并重新分发参数。同步和分发的流量按各自协议记账。",
        ],
      },
      {
        depth: "L3",
        title: "用相同轨迹做一次能被推翻的对照",
        paragraphs: [
          "先把来源到专家的逐步计数和专家工作量保存下来。比较静态原布局、根据先前窗口求出的交换布局、持久本地副本三组。只用过去的窗口决定放置，随后在下一窗口算收益。若用下一窗口的数据挑布局，应将该结果标为事后最优参照。表中的稳定副本每步 40 KiB 还没有计入首次复制的传输，统计短窗口时也要计入初始成本。",
          "FasterMoE 研究按负载决定专家 shadowing，其实现同时估算发送特征、发送模型和专家计算的代价。本课的持久副本是便于逐步对账的教学模型。真机对照还需固定 global batch、精度、拓扑、路由、丢弃规则和优化器语义，记录每步的最长通信链路、最慢 rank、显存峰值与完整训练时间。仅将两个方向的字节相加无法体现全双工、并行执行和计算重叠。",
        ],
      },
    ],
    mentor:
      "先画谁产生数据、谁持有权重，再追踪反向把什么发给谁。无论选择搬运哪一项，都把第一次搬运和以后的每一步分别计入。",
    exercise: {
      question:
        "若两位专家合计迁移成本从 64 KiB 增到 160 KiB，路由矩阵持续相同，其余条件不变。最早第几步交换的累计字节严格更少？",
      answer:
        "每步节约 96−32=64 KiB，需要 64n>160，故最早第三步。此时原布局 288 KiB，迁移后 160+3×32=256 KiB。若矩阵改变，需要按每一步重新累计。",
    },
    references: [
      {
        title: "FasterMoE · PPoPP 2022 原论文与专家 shadowing",
        url: "https://ppopp22.sigplan.org/details/PPoPP-2022-main-conference/20/FasterMoE-Modeling-and-Optimizing-Training-of-Large-Scale-Dynamic-Pre-Trained-Models",
      },
      {
        title: "FastMoE · 固定版本的 shadow_policy.py",
        url: "https://raw.githubusercontent.com/laekov/fastmoe/55af4f98eee087cf5b3aac34318abf80c3bcbafd/fmoe/fastermoe/shadow_policy.py",
      },
      {
        title: "PyTorch · DistributedDataParallel 的同步语义",
        url: "https://docs.pytorch.org/docs/stable/generated/torch.nn.parallel.DistributedDataParallel.html",
      },
    ],
    lab: {
      file: "expert-placement.py",
      environment: "Python 3.9+，标准库，CPU",
      command: "python3 expert-placement.py",
      check:
        "枚举两个单副本布局，核对训练载荷 96、32 KiB 与迁移的 64 KiB，检查负载反转、零流量和两份专家副本正确更新至 0.25。",
      benchmark:
        "只核算有效载荷和标量更新，排除了协议头、元数据、网络启动延迟及重叠。该小例中的字节排序不能直接预测训练时间。",
      status: "CPU 对照和反例已运行",
    },
  },
];
