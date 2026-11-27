import type { Lesson } from "./types.ts";
const edition = { version: "1.0", updated: "2026-11-27" };
const reviewed = { reviewed: true, sources: true, code: false, benchmark: false };
const sourceRoot =
  "https://github.com/NVIDIA/Megatron-LM/blob/c550cf6c41c31cd3ec72e05c25ea0c979f2b6631/megatron/core/transformer/moe/";

export const distributed: Lesson[] = [
  {
    ...edition,
    id: "collectives",
    module: "07",
    title: "沿着四张卡追踪一次 All-Reduce",
    english: "Ring All-Reduce",
    summary:
      "把缓冲区切成四块，用六次邻居交换完成求和与分发，再推导每个 rank 的发送量。",
    level: "进阶",
    minutes: 45,
    prerequisites: ["reduce"],
    goals: ["手工验算两阶段的数据所有权", "区分集合通信语义、算法与可见通信时间"],
    simulator: "ring",
    sections: [
      {
        depth: "L1",
        title: "先写出结果应当是什么",
        paragraphs: [
          "四个进程各持有四个数。列代表同一个模型参数，行代表不同 rank 算出的局部梯度。每一列求和后，四个进程都需要得到完整的四列。若列号不一致，通信即使顺利结束，训练也会更新错误的参数。",
          "集合操作定义了输入和结果。实际后端可根据互联和消息大小选择不同算法；本章选定一个单向环来计算收支。",
        ],
        table: {
          headings: ["rank", "块 0", "块 1", "块 2", "块 3"],
          rows: [
            ["0", "10", "11", "12", "13"],
            ["1", "20", "21", "22", "23"],
            ["2", "30", "31", "32", "33"],
            ["3", "40", "41", "42", "43"],
            ["列和", "100", "104", "108", "112"],
          ],
        },
      },
      {
        depth: "L2",
        title: "先让每个块在一个 rank 上归约完",
        paragraphs: [
          "令右邻是 (r+1) mod p。Reduce-Scatter 的第 s 轮从零计数，rank r 向右邻发送块 (r−1−s) mod p，从左邻收到块 (r−2−s) mod p，并累加到本地同一块。各 rank 同时取出发送值，再统一接收，保证各步看到的都是上一步结束时的值。",
          "当 p=4，块 0 从 rank 1 出发，沿 1→2→3→0 得到 20→50→90→100。三个接收步骤之后，rank r 持有块 r 的最终和，恰好落在表的对角线上。All-Gather 的轮数重新从零计，rank r 在第 s 轮发送块 (r−s) mod p，收到后直接写回。再过三轮，每个 rank 都有 [100,104,108,112]。",
        ],
      },
      {
        depth: "L3",
        title: "算出流量，再问哪些时间暴露在整步中",
        paragraphs: [
          "若每个 rank 的输入为 S 字节且可被 p 等分，每轮发送和接收各 S/p 字节。两阶段共 2(p−1) 轮，下式按每个 rank 的发送方向计量。若用发送加接收口径，字节数再乘二。",
          "以 p=4、S=16 MiB 举例，每卡每轮发送 4 MiB，六轮共 24 MiB。启动时间 α 以秒计，有效单向带宽 B 以 byte/s 计。模型忽略归约算术、分块流水和拓扑争用，因此不能用它给某型号网卡报实测速度。",
          "把 All-Reduce 放入反向传播后，还要定位最后一个阻塞 optimizer.step 的梯度桶。比较隔离通信、与计算并发和完整 step 三种时间线，核对被隐藏的通信与未隐藏的尾部。",
        ],
        formula: "Vsend = 2(p−1)S/p     T ≈ 2(p−1)α + Vsend/B",
        math: [
          {
            terms: [
              { subscript: ["V", "send"] },
              "=",
              { fraction: [[2, "(", "p", "−", 1, ")", "S"], "p"] },
            ],
            spoken:
              "每个 rank 的发送字节数等于二乘以 p 减一，再乘以每卡输入字节数 S，最后除以 p。",
          },
          {
            terms: [
              "T",
              "≈",
              2,
              "(",
              "p",
              "−",
              1,
              ")",
              "α",
              "+",
              { fraction: [{ subscript: ["V", "send"] }, "B"] },
            ],
            spoken:
              "环式通信耗时 T 近似为二乘以 p 减一乘以每轮启动时间阿尔法，再加上每卡发送字节数除以有效单向带宽 B。",
          },
        ],
      },
    ],
    mentor: "先只给块 0 涂色，记下每一轮它累积了几个 rank 的值。其余三块只需旋转编号。",
    exercise: {
      question:
        "8 个 rank，各有 64 MiB 输入，按此环算法每卡发送多少？若只需自己的归约分片，能省哪一步？",
      answer:
        "每卡发送 2×7×64/8 = 112 MiB。只保留 Reduce-Scatter 时发送 56 MiB；后续算子必须能够直接消费自己的分片。",
    },
    references: [
      {
        title: "NCCL User Guide · Collective Operations",
        url: "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/usage/collectives.html",
      },
    ],
    lab: {
      file: "collectives.py",
      environment: "Python 3.9+，标准库，CPU",
      command: "python3 collectives.py 4",
      check:
        "单步比较交互图与脚本中 rank 0 的缓冲区。脚本在 Reduce-Scatter 末尾核对每个 rank 的负责分块，再核对 All-Gather 后的全部列。已测试 2 至 16 个 rank。",
      benchmark:
        "计数发送块以验证流量公式；Python 循环只模拟数据依赖。实机带宽另需 nccl-tests 与拓扑记录。",
      status: "CPU 逻辑已运行",
    },
    notes: [{ title: "集合通信笔记", anchor: "distributed-training-collectives" }],
    papers: ["lina"],
    quality: { ...reviewed, code: true },
  },
  {
    ...edition,
    id: "parallel-strategies",
    module: "08",
    title: "一个 MLP 的三种切法",
    english: "Data, Tensor and Pipeline Parallelism",
    summary: "沿输入、特征与层深三个轴，逐项核算参数、激活、梯度与优化器状态。",
    level: "进阶",
    minutes: 60,
    prerequisites: ["collectives", "gemm"],
    goals: ["定位每一种并行组中持有的训练状态", "推导列并行与行并行之间的通信边界"],
    simulator: "parallelism",
    sections: [
      {
        depth: "L1",
        title: "先画一层，再给维度命名",
        paragraphs: [
          "展平 batch 和 sequence，记输入 X 为 [T,H]，第一层权重 W₁ 为 [H,F]，第二层 W₂ 为 [F,H]，中间插入逐元素激活。这两层共有 P 个参数，数据并行副本数为 d，张量并行组大小为 t。约定每个参数的权重、梯度、优化器状态（含可能的主权重副本）占用字节分别为 w、g、o。以下忽略偏置、碎片、临时 workspace 和通信缓冲。",
          "DP 让每个副本看不同的样本，TP 让多个设备合作算同一层，PP 让一批样本沿不同层前进。画图时先写清哪个轴在变化，再谈一张卡能省多少显存。",
        ],
      },
      {
        depth: "L2",
        title: "数据并行与全分片",
        paragraphs: [
          "普通 DP 的每卡常驻模型状态约 P(w+g+o) 字节。各 rank 持有完整参数，在各自本地 batch 上保存激活并求梯度。相同本地样本数、相同 loss 归一方式下，对各卡平均梯度再独立执行相同优化器更新，等价于对合并 batch 求平均。若各卡有效 token 数不同，先求全组有效 token 总数 C。默认 DDP 最后还会把梯度除以 d，因此本地应对 d × 本地损失之和 / C 做反向传播。",
          "DDP 在反向梯度桶就绪后发起集合通信。增大 bucket 可能提高带宽利用，也可能推迟首个通信。ZeRO-1/2/3 逐级切分优化器、梯度和参数；全分片常驻状态约 P(w+g+o)/d，算一层时必须计入聚合权重、预取与存活激活。前向按需 All-Gather，反向按策略再次聚合参数并 Reduce-Scatter 梯度。",
        ],
        formula: "Bglobal = Bmicro × 梯度累积次数 × 数据并行副本数",
      },
      {
        depth: "L2",
        title: "把两次矩阵乘拼成一对",
        paragraphs: [
          "第一层沿输出特征切列，每个 rank 保留 W₁[:, f段]，输入 X 在 TP 组内复制。各自得到 [T,F/t] 并就地激活。第二层沿输入特征切行，每个 rank 的 W₂[f段,:] 正好能接收自己的激活片段；各自得到 [T,H] 的部分和。一次求和 All-Reduce 得到完整输出。",
          "反向按相同矩阵关系转置追踪。第二层输出梯度在 TP 组内复制，局部可求各自的 dW₂ 和局部 dA。第一层的各个 dX 是部分贡献，需归约到相同的输入梯度。权重和优化器状态随其参数切片驻留；若同一 TP 坐标还有 DP 副本，dW 在对应 DP 组内同步。",
          "理想两层均分时，TP 权重状态是 P(w+g+o)/t。中间激活按 F/t 缩小，入口和出口 [T,H] 仍占完整大小。经典复制输入输出方案中，每个前向归约的消息口径是 T·H·激活字节数；若采用本教材的单环 All-Reduce，每卡发送的有效载荷还需乘 2(t−1)/t。",
        ],
      },
      {
        depth: "L3",
        title: "从层间边界推导流水空泡",
        paragraphs: [
          "按层切 PP 时，每个 stage 驻留本段的参数、梯度和优化器状态。前向发送 [Bmicro,S,H] 激活给下游，反向接回同形状梯度，再发输入梯度给上游。一次前向越过一个边界的字节数是 Bmicro·S·H·wₐ。这个边界使用点对点收发。在本例层间没有共享权重时，每个参数切片的梯度在对应的 DP 副本之间同步。",
          "在各 stage 等长、每个 micro-batch 的前反向耗时分别相等且忽略通信的同步流水模型中，m 个微批与 p 个阶段的填充排空给出下式。1F1B 提早释放一部分激活；不均衡 stage、交错调度和真正暴露的通信会改变时间线。组合 TP×PP×DP 时先给 rank 写三维坐标，再沿一个坐标固定另外两个组通信。",
        ],
        formula: "理想空泡占比 = (p−1)/(m+p−1)",
        math: [
          {
            terms: [
              { text: "理想空泡占比" },
              "=",
              {
                fraction: [
                  ["p", "−", 1],
                  ["m", "+", "p", "−", 1],
                ],
              },
            ],
            spoken:
              "等长阶段的理想流水空泡占比，等于阶段数 p 减一，除以微批数 m 加阶段数 p 减一。",
          },
        ],
      },
    ],
    mentor:
      "把两张卡上同名的张量画出来，再判断它们是副本、互补片段，还是有待求和的部分贡献。",
    exercise: {
      question:
        "T=128、H=1024，TP=4，以 BF16 输出的行并行线性层需要什么归约？每卡环式发送多少？",
      answer:
        "每卡持有 128×1024 个部分和。归约的逻辑张量为 256 KiB，环式 All-Reduce 每卡发送 2×3/4×256 = 384 KiB，接收另计。",
    },
    references: [
      { title: "Megatron-LM · 层内张量并行", url: "https://arxiv.org/abs/1909.08053" },
      {
        title: "Megatron · 多维并行与交错流水",
        url: "https://arxiv.org/abs/2104.04473",
      },
      { title: "ZeRO · 分片状态分析", url: "https://arxiv.org/abs/1910.02054" },
      {
        title: "PyTorch DDP 设计说明与版本备注",
        url: "https://docs.pytorch.org/docs/2.9/notes/ddp.html",
      },
    ],
    notes: [{ title: "多维并行笔记", anchor: "distributed-training-parallelism" }],
    quality: reviewed,
  },
  {
    ...edition,
    id: "moe-routing",
    module: "09",
    title: "从路由表推导专家负载与流量",
    english: "MoE Dispatch and Combine",
    summary:
      "把 Top-k 结果转成一个可验算的发送矩阵，找出专家计算、跨机流量与训练关键路径的区别。",
    level: "科研",
    minutes: 50,
    prerequisites: ["parallel-strategies"],
    goals: [
      "区分 token 个数、路由副本数和远端传输量",
      "在保持 gate 权重的前提下重建 token 输出",
    ],
    simulator: "moe",
    sections: [
      {
        depth: "L1",
        title: "每份路由副本都带着回程地址",
        paragraphs: [
          "把四个专家按两两一组放到两张卡上。每个 token 选择两个不同专家；发送前记录源 token 编号、目标专家和权重。专家执行各自的 FFN 后，将结果按原 token 编号汇合，加权求和。一个 token 的两个副本可能落到同一张卡，也可能都不离开原卡。",
        ],
        formula: "yᵢ = Σₑ∈TopK(i) gᵢₑ · FFNₑ(xᵢ)",
        math: [
          {
            terms: [
              { subscript: ["y", "i"] },
              "=",
              { sumFrom: ["e", "∈", "TopK", "(", "i", ")"] },
              { subscript: ["g", ["i", "e"]] },
              "·",
              { subscript: ["FFN", "e"] },
              "(",
              { subscript: ["x", "i"] },
              ")",
            ],
            spoken:
              "第 i 个 token 的输出是对它选中的 Top K 专家 e 求和。每一项为门控权重 g 下标 i、e，乘以专家 e 在输入 x 下标 i 上的输出。",
          },
        ],
      },
      {
        depth: "L2",
        title: "一张表记工作量，另一张表记网络",
        paragraphs: [
          "记 nₑ 为专家 e 接收的路由副本数，Mᵣⱼ 为 rank r 上发往 rank j 的副本数。无丢弃时 ∑nₑ=Tk；M 的行和是本卡发送的副本数，列和是目标卡接收的工作量。对角线上的副本计入专家计算，通常无需走跨卡链路。",
          "在未压缩、逐副本传输、无 padding、EP-only、每元素 b 字节的模型中，dispatch 的全组远端有效载荷为 H·b·∑ᵣ≠ⱼ Mᵣⱼ。Combine 若按相同路径送回 H 维结果，再传一次。元数据、TP、同节点去重或网络多跳会改变实物计数。反向还需按链式法则将输出梯度送往专家，再送回输入梯度。",
          "容量上限把 nₑ 截断时，应分别记录原始选择、接受副本和完全未被专家服务的 token。Dropless 保留所有选择，热点专家可能拉长关键 rank 的执行时间；Grouped GEMM 让不同 M 维的专家共享一次调度机会。",
        ],
      },
      {
        depth: "L3",
        title: "为什么相同的总流量可以得到不同的步时",
        paragraphs: [
          "让两个 rank 都向同一远端节点发送。如果共享一个出口，经过该出口的字节数除以可用带宽给出通信时长的下界。只有该出口持续饱和且其余依赖都更早完成时，它才决定完成时刻。若同样数量的副本分散在不同出口，先前总字节数公式仍然成立，瓶颈却可能转移到专家计算。记录物理链路映射与每个专家的 nₑ，才能判别。",
          "将真实路由轨迹冻结，重放同一批 token，与随机均匀轨迹作诊断对照。固定门控语义、精度、有效 token 数、参数与内存预算，分别测 packing、通信、专家 GEMM、combine 以及完整训练步。模型答案变了时，需要重新比较训练质量。",
        ],
      },
    ],
    mentor:
      "先算出 M 的对角线之和。脚本默认轨迹中各专家的计数是否相同？只把最后一个 token 的专家 0 换成专家 2，哪些格子和专家的计数会变化？",
    exercise: {
      question:
        "若 8 份副本中有 4 份在原卡，H=8，元素宽度为 2 字节，按本章模型前向跨卡激活有效载荷合计多少？",
      answer:
        "每次传输 4×8×2=64 字节。Dispatch 与 Combine 合计 128 字节，全组按发送方向求和；不含元数据、协议与反向。",
    },
    references: [
      { title: "Switch Transformers", url: "https://jmlr.org/papers/v23/21-0998.html" },
      {
        title: "Megatron-Core All-to-All dispatcher",
        url: sourceRoot + "token_dispatcher.py#L602",
      },
      { title: "MegaBlocks 原始论文", url: "https://arxiv.org/abs/2211.15841" },
    ],
    papers: [
      "gshard",
      "switch",
      "base",
      "fastmoe",
      "fastermoe",
      "deepspeed-moe",
      "tutel",
      "megablocks",
      "lina",
    ],
    notes: [{ title: "MoE 个人学习笔记", anchor: "distributed-training-moe" }],
    lab: {
      file: "moe-routing.py",
      environment: "Python 3.9+，标准库，CPU",
      command: "python3 moe-routing.py",
      check:
        "核对逐 token 的加权和，以及每对端点的发送计数和每位专家的工作量。默认发送矩阵为 [[2,2],[2,2]]，四位专家各接收两行。",
      benchmark:
        "该例验证排列与数值，不测网络带宽。性能实验应保存真实路由轨迹并测完整训练步。",
      status: "CPU 数值检查已运行",
    },
    quality: { ...reviewed, code: true },
  },
  {
    ...edition,
    id: "megatron-dispatch",
    module: "10",
    title: "跟读 Megatron-Core 的一趟 token 往返",
    english: "Reading the All-to-All Dispatcher",
    summary:
      "在 core_v0.13.0 固定提交中，从路由概率走到本地专家，再还原 token 原始顺序。",
    level: "科研",
    minutes: 55,
    prerequisites: ["moe-routing"],
    goals: [
      "定位 token 置换、跨 rank 发送和逆置换的真实函数",
      "用可控输入检查专家编号、split sizes 和接收行数",
    ],
    sections: [
      {
        depth: "L1",
        title: "先限定这次阅读的执行路径",
        paragraphs: [
          "选取 NVIDIA/Megatron-LM 的 core_v0.13.0（c550cf6c）。从 megatron/core/transformer/moe/moe_layer.py 的 MoELayer.forward 开始，限定 All-to-All dispatcher、专家 TP=1、禁用共享专家及重计算。切换 dispatcher 会进入另一条实现路径。",
          "用三个名字区分同一 token 的位置：输入序列中的行号、本 rank 发往目标的发送行号、目标 rank 上为本地专家排好的行号。进入专家之前会改变所有权和排序。",
        ],
      },
      {
        depth: "L2",
        title: "跨文件检查每一次形状变化",
        paragraphs: [
          "router_and_preprocess 在第 174 行取得 probs 和 routing_map，第 175 行把 hidden_states 与路由信息交给 dispatch_preprocess。token_dispatcher.py 第 592 行的 permute 按路由映射重排。把序列与 batch 的 token 维展平后，宽度仍为 H，行数可能随 Top-k 扩张。",
          "在 token_dispatch 第 621、624 行，可以看到 hidden states 和 probabilities 分别调用 all_to_all。此处逐项读参数，不应把仅计算激活有效载荷的简化公式当作本版本实际传输的全部字节。接收缓冲区的行数由对端 split sizes 决定。",
          "回到 moe_layer.py 第 204–208 行，dispatch_postprocess 准备好本地专家的输入、计数和权重，self.experts 执行专家，再进入 combine_preprocess。第 219–220 行执行回程通信和后处理。token_dispatcher.py 第 765–767 行交换 input_splits 和 output_splits 的传参位置，完成回程 All-to-All；第 788 行调用 unpermute 恢复 token 顺序。",
        ],
      },
      {
        depth: "L3",
        title: "写出能抓住错位的观测量",
        paragraphs: [
          "先跑“从路由表推导专家负载与流量”的 CPU 参考程序。为每个输入行采用不同数值，让不同专家乘不同系数。把某两行对调应使断言失败。若所有专家是相同恒等函数，逆置换或权重应用错误可能被掩盖。",
          "在装有相应环境的多卡进程中，只记录每个 rank 的发送计数、接收计数与各缓冲区 shape。检查每对源与目的的计数相符，再在小输入上对照数值。采集性能时间线时移除逐步同步的调试输出，单独记录框架版本、dispatcher 配置和 TP/EP 组。",
        ],
      },
    ],
    mentor:
      "给每次 permute 的逆映射取个名字。能从最终一行反推出它的两个专家来源，才算读通这条路径。",
    exercise: {
      question:
        "若发送总行数与接收总行数相同，是否足以验证 All-to-All 的 split sizes？",
      answer:
        "还须检查每一对源与目的的对应 split 数相等，并验证每段的专家归属和段内行序。总数相同可以掩盖目的 rank 对调。",
    },
    references: [
      { title: "固定版本 · MoELayer.forward", url: sourceRoot + "moe_layer.py#L225" },
      {
        title: "固定版本 · dispatch_preprocess 与 token_dispatch",
        url: sourceRoot + "token_dispatcher.py#L547",
      },
      {
        title: "固定版本 · combine_postprocess",
        url: sourceRoot + "token_dispatcher.py#L770",
      },
    ],
    quality: reviewed,
  },
];
