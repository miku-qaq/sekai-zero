import type { Lesson } from "./types.ts";

const metadata = {
  updated: "2026-11-28",
  version: "1.0",
  quality: { reviewed: true, sources: true, code: true, benchmark: false },
};

export const systemsWorkshop: Lesson[] = [
  {
    ...metadata,
    id: "cpu-locality",
    simulator: "lru-cache",
    module: "01",
    title: "同一个矩阵，为什么要按行读？",
    english: "Cache lines, strides and reuse distance",
    level: "基础",
    minutes: 22,
    prerequisites: ["pointers"],
    summary: "用纸笔模拟一块只能放两条缓存行的 CPU 缓存，算出两种循环各搬多少字节。",
    goals: [
      "把二维下标换成字节地址与缓存行号",
      "从一个地址序列推导命中、淘汰与填充流量",
    ],
    sections: [
      {
        depth: "L1",
        title: "先把二维数组摊在纸上",
        paragraphs: [
          "一块连续内存存着 4 行、8 列 FP32 数，每个数占 4 字节。首地址取 0，按 C 的行优先顺序排列。a[0][7] 在字节 28，a[1][0] 紧接着在 32。按行访问相邻元素相距 4 字节，按列访问相邻元素相距 32 字节。",
          "为方便手算，让每条缓存行装 16 字节。第一次读字节 0 时，模型同时把字节 0～15 装进缓存。接下来读字节 4 可以直接使用已经取回的内容。这就是空间局部性。",
        ],
        formula: "address(r,c) = 4 × (8r + c)；line = floor(address / 16)",
      },
      {
        depth: "L2",
        title: "跟踪最久没用的那一行",
        paragraphs: [
          "初始缓存为空，可以容纳任意两条缓存行。每次触碰一行，就将它记为刚用过；发生缺失且缓存已满时，淘汰最长时间没被访问的行。这条规则称为 LRU。",
          "按列扫描第 0 列时，依次触碰行号 0、2、4、6。读第 1 列还会用相同四行，但缓存里此时只剩 4、6。为装回 0、2 又得依次淘汰 4、6，于是连续两列都全缺失。自己把容量扩大到四条再画一遍。",
        ],
        table: {
          headings: ["次序", "最先访问的 8 个缓存行号", "全矩阵缺失数（容量 2）"],
          rows: [
            ["按行", "0 0 0 0 1 1 1 1", "8"],
            ["按列", "0 2 4 6 0 2 4 6", "32"],
          ],
        },
      },
      {
        depth: "L2",
        title: "区分有效载荷和缓存填充流量",
        paragraphs: [
          "两种写法都读了 32 个数，有效数据都是 128 字节。按行的填充流量是 8×16＝128 字节，按列则为 32×16＝512 字节。给按列循环配四条缓存行后，四行的同组列可以反复命中，填充流量又回到 128 字节。",
          "复用距离可以解释这个拐点。两次访问行号 0 之间出现了其他三条不同的行。在全相联 LRU 中，容量至少为四条才能留住它。真实缓存有组映射，几条常用的行也可能撞到同一组。",
        ],
      },
      {
        depth: "L3",
        title: "把结论带到真实机器上",
        paragraphs: [
          "实验程序记录每条地址落入哪一行，再独立维护缓存中的次序。先运行得到容量扫描，再把首地址从 0 改成 4。按行仍然读同样多的数，覆盖范围却从 8 条冷行变为 9 条。",
          "若要测自己的 CPU，可用编译后的两种循环做相同校验和，记录优化参数、矩阵布局与规模，并分别测热缓存和超出缓存容量的输入。实际行大小、硬件预取、向量化、内存级并行、页表和共享缓存都可能改变耗时；模拟缺失数无法换算成固定的加速比。",
        ],
      },
    ],
    mentor:
      "遇到 stride，先问它的单位是元素还是字节。再写出前三个具体地址，很多关于连续访问的误会就能当场发现。",
    exercise: {
      question:
        "若数据改成 FP64，仍是 4×8、16 字节一行、两条缓存行且首地址对齐，行扫与列扫各缺失几次？",
      answer:
        "每条缓存行只能装两个数。行扫每两个数有一次缺失，共 16 次。列扫连续四次访问四条不同的行，下一列想复用时它们已被淘汰，共 32 次。",
    },
    references: [
      {
        title: "Valgrind 官方手册 · Cachegrind 的缓存模型与准确性",
        url: "https://valgrind.org/docs/manual/cg-manual.html",
      },
    ],
    lab: {
      file: "cpu-locality.py",
      environment: "Python 3.9+ 标准库，CPU",
      command: "python3 cpu-locality.py",
      check: "容量为 2 时按行缺失 8 次、按列 32 次；容量为 4 时均为 8 次。",
      benchmark: "脚本计算理想缓存的填充次数。真实 CPU 耗时需要另行采样。",
      status: "已运行容量扫描与未对齐起点检查",
    },
  },
  {
    ...metadata,
    id: "decoder-block",
    module: "02",
    title: "一个 token 怎样走完 Transformer 解码层？",
    english: "A causal decoder block, GQA and cached decoding",
    level: "基础",
    minutes: 38,
    prerequisites: ["tensors"],
    summary:
      "从整数 ID 追到下一个词的分数。在一个 584 参数的小模型里，逐项核对因果掩码、共享 KV 头和梯度。",
    goals: [
      "写出序列、头和词表在各步的形状",
      "用相同权重验证整段与带缓存解码的等价性",
      "正确对齐预测下一个 token 的标签",
    ],
    sections: [
      {
        depth: "L1",
        title: "输入是三个编号，监督信号只有两个",
        paragraphs: [
          "假设分词器已将一句话编码为 [2,5,1]，词表有 11 个条目。嵌入表的每一行有 8 个可学习的数，查表后得到 3×8 的矩阵。位置 0 读到 2，要预测 5；位置 1 读到 2、5，要预测 1。最后一个位置没有给定的下一词标签。",
          "训练时我们已知道整段输入，可以一次求出三个位置的分数，前提是每个位置都看不到它后面的内容。生成时下一个输入还没产生，只能在选出一个 token 后再向前走一步。脚本用两条等长序列，把批维 B 放在最前面。",
        ],
      },
      {
        depth: "L2",
        title: "同一行 Q 到底能和哪些 K 相乘？",
        paragraphs: [
          "设 B=2，序列长度 S=3，每个头的宽度 D=2。归一化后的隐藏状态经过三个线性投影。4 个查询头各自提出问题，头 0、1 共享第一个 KV 头，头 2、3 共享第二个。对 K 和 V 的共享叫 grouped-query attention（GQA）。",
          "在本例中每头只有一对坐标。RoPE 把位置 p 的 Q 和 K 旋转 p 弧度，然后计算点积并除以 √2。两个向量都旋转后，点积受它们的相对位置影响。位置 1 只在位置 0、1 的分数上做 softmax，禁止的位置在归一化前填成负无穷，再按所得权重求 V 的加权和。",
        ],
        table: {
          headings: ["中间量", "形状", "每个轴的意义"],
          rows: [
            ["嵌入", "[2,3,8]", "样本、位置、模型宽度"],
            ["Q / K、V", "[2,4,3,2] / [2,2,3,2]", "样本、头、位置、头宽"],
            ["整段注意力分数", "[2,4,3,3]", "样本、查询头、查询位置、键位置"],
            ["下一词 logits", "[2,3,11]", "样本、位置、词表编号"],
          ],
        },
      },
      {
        depth: "L2",
        title: "把注意力接回残差，再过门控前馈层",
        paragraphs: [
          "把四个头的输出拼为宽度 8，过一次输出投影，与原输入 x 相加得到 y。接下来对 y 做第二次 RMSNorm。对归一化后的 u 分别做两个 8→12 的投影，将第一份结果经过 SiLU 后与第二份逐元素相乘，再投影回 8 维，最后与 y 相加。每次残差相加的两端都要同形。",
          "末端直接乘嵌入表的转置得到 11 个 logits，和输入查表共享参数。这里选用一层、无偏置、无额外末端归一化，便于手算。嵌入 88 个，Q/K/V/O 各 64/32/32/64 个，前馈 3×96 个，两组归一化尺度共 16 个，合计 584。真实模型的层数、头宽与末端归一化可不同。",
        ],
        formula:
          "y = x + O(Attention(RMSNorm(x)))\nh = y + Down(SiLU(Gate(u)) ⊙ Up(u))，其中 u = RMSNorm(y)",
      },
      {
        depth: "L3",
        title: "用分块解码找出掩码里差一位的错误",
        paragraphs: [
          "已有位置 0 的缓存，现在一次送入位置 1、2。新 Q 有两行，拼接后的 K 有三列。正确的可见矩阵为 [[1,1,0],[1,1,1]]。若只按新块的行号从零画三角形，第一行会漏掉自己的 K。RoPE 的位置也必须从缓存长度继续。",
          "脚本先整段前向，再按 1+1+1、1+2、2+1 分块，逐项比较所有词表分数。它还改掉最后一个 token，检查前两个位置的分数保持一致，随后将 logits 去尾、标签去头，计算交叉熵并检查所有参数梯度。与只比较最终选中的词相比，这些检验更容易暴露掩码错误。",
          "缓存保存两个原始 KV 头。演示实现为了方便矩阵乘，在计算时临时展开到四个头；高效内核可以直接索引同一个头。长序列下反复拼接也会额外复制数据，因此这份 CPU 代码适用于验证定义。",
        ],
      },
    ],
    mentor:
      "调试自己的模型时，固定权重与输入，把整段的 logits[:,1] 和读完第二个 token 后的 logits 单独打印出来。掩码、位置编号与 KV 头映射都能沿着这一个位置查。",
    exercise: {
      question:
        "若把 KV 头从 2 个改成 1 个，查询头、头宽、序列长度都不变，会少多少参数？两条样本的本层缓存还需多少个标量？",
      answer:
        "K 和 V 投影各从 8×4 变成 8×2，一共少 32 个参数。K 与 V 各占 2×1×3×2＝12 个标量，缓存合计 24 个。查询分数仍有四个头。",
    },
    references: [
      {
        title: "Vaswani 等 · Attention Is All You Need",
        url: "https://arxiv.org/abs/1706.03762",
      },
      {
        title: "Ainslie 等 · Grouped-Query Attention",
        url: "https://aclanthology.org/2023.emnlp-main.298/",
      },
      {
        title: "Su 等 · RoFormer 与旋转位置编码",
        url: "https://arxiv.org/abs/2104.09864",
      },
    ],
    papers: ["gqa"],
    lab: {
      file: "decoder-block.py",
      environment: "Python 3.10+，PyTorch 2.9 CPU",
      command: "python3 decoder-block.py",
      check:
        "看到 parameters=584、targets=4、chunkings=3，并通过未来位置扰动和反向传播检查。",
      benchmark: "验证 FP64 张量的数值一致性，不采集 GPU 性能。",
      status: "已运行 CPU 前向、缓存等价与梯度检查",
    },
  },
  {
    ...metadata,
    id: "trace-critical-path",
    simulator: "critical-path",
    module: "05",
    title: "怎样从时间线找出值得优化的那一步？",
    english: "Profiling traces, dependencies and the critical path",
    level: "进阶",
    minutes: 26,
    prerequisites: ["streams"],
    summary: "将一次训练迭代画成五个有依赖的事件，预测缩短哪个事件能让整步提前完成。",
    goals: [
      "分别读出事件耗时、重叠区间和整步延迟",
      "用流顺序、事件和数据依赖解释等待",
      "在优化前给出一个能被 trace 推翻的预测",
    ],
    sections: [
      {
        depth: "L1",
        title: "为什么所有色块加起来比总时间更长？",
        paragraphs: [
          "设一次迭代先用 3 微秒完成 forward，然后两条支路可以同时开始。一支计算 backward，用 6 微秒；另一支压包 pack 用 2 微秒，再传输 transfer 用 3 微秒。最后 update 要等待两边完成，用时 2 微秒。这里给出的数字全是构造的教学输入。",
          "在纸上画两行时间轴：backward 在 3～9，pack 和 transfer 合起来在 3～8。update 从 9 开始，到 11 结束。五项工作量加起来是 16 微秒，而整步只有 11 微秒。两条泳道允许并行才有这个结果。",
        ],
      },
      {
        depth: "L2",
        title: "用前驱的最晚结束时间求每个节点的开始时间",
        paragraphs: [
          "每个节点的开始时间取它所有前驱结束时刻的最大值。没有前驱的节点从 0 开始。沿这个规则推到 update，最长链为 forward → backward → update。通信一支比另一边早完成 1 微秒，这正是它可以多花的时间。",
        ],
        formula: "finish(v) = duration(v) + max(finish(parent))",
        table: {
          headings: ["单独做的改动", "两支结束时刻（µs）", "整步完成（µs）"],
          rows: [
            ["原始", "9 和 8", "11"],
            ["把 transfer 从 3 减到 1", "9 和 6", "11"],
            ["把 backward 从 6 减到 4", "7 和 8", "10"],
          ],
        },
      },
      {
        depth: "L2",
        title: "读真实 trace 时先确认一条依赖边",
        paragraphs: [
          "在 Nsight Systems 里定位一个稳定迭代，为 forward、通信与 update 对应的 CPU 提交阶段加 NVTX 区间。顺着提交对应的设备工作查 stream 和 event。一个主机调用很早返回，可以只是把工作排进队列；设备完成时刻要从对应设备事件读取。",
          "跨流的两个色块在截图上前后出现，只能说明这一次的发生顺序。要确认 update 为什么等，回查数据生产者、同流顺序、显式等待以及 rank 间的依赖。如果 pack、transfer 和 backward 共用一个必须串行的资源，还要在图中加顺序约束。仅靠两条彼此独立的箭头会低估完成时间。",
        ],
      },
      {
        depth: "L3",
        title: "先写优化的预测，再看端到端结果",
        paragraphs: [
          "脚本依次改变一个节点时长，然后为同一条时间线增加 transfer → backward 的约束。最后一种情况所有事件串行，整步变为 16 微秒。测试与手算不一致时，检查图中是否漏掉等待或加入了多余的依赖。",
          "真机上只采短窗口，预热后固定输入形状和并行配置，用多次未开启 profiler 的端到端计时检查改动，再用 trace 解释结果。如果通信变快但 backward 同时变慢，可对照单独与并发执行两种测量，检验它们是否在争用带宽。",
        ],
      },
    ],
    mentor:
      "把你准备修改的 kernel 用手遮住。假设它瞬间结束，最后一个消费者能提前多少？如果答案是零，先检查是否有另一条支路决定了结束时刻。",
    exercise: {
      question:
        "若 pack 因争用从 2 变为 5 微秒，其他时长保持原样，再把 backward 从 6 优化到 4，整步各是多少？",
      answer:
        "通信支路在 3+5+3＝11 微秒结束，update 到 13 才完成。缩短 backward 只把它的完成时刻从 9 改为 7，两种情况整步都是 13 微秒。",
    },
    references: [
      {
        title: "NVIDIA · Nsight Systems User Guide，聚焦采样与时间线",
        url: "https://docs.nvidia.com/nsight-systems/UserGuide/index.html",
      },
    ],
    lab: {
      file: "trace-critical-path.py",
      environment: "Python 3.9+ 标准库，CPU",
      command: "python3 trace-critical-path.py",
      check: "四个模型的完成时刻分别为 11、11、10、16。",
      benchmark: "脚本计算指定时长的依赖图，不读取设备 trace。",
      status: "已运行四种调度的断言",
    },
  },
  {
    ...metadata,
    id: "collective-cost",
    module: "07",
    title: "从两次传输估算一次 Ring All-Reduce",
    english: "Latency, bandwidth and a ring all-reduce cost model",
    level: "进阶",
    minutes: 26,
    prerequisites: ["collectives"],
    summary:
      "根据小包与大包构造一条点对点耗时曲线，推导四卡环的通信量，再用独立样本检验预测。",
    goals: [
      "从尺寸与时长估算启动代价和有效带宽",
      "区别每 rank 的输入字节、发送字节与 busbw",
      "判断一个拟合何时需要重新测量",
    ],
    sections: [
      {
        depth: "L1",
        title: "哪怕只发一个小包也要等",
        paragraphs: [
          "先把一次单向传输简化成两部分：固定启动代价 α，以及搬运 N 个字节所花的 N/B。假设在相同配置下有两个教学数据点，8 KiB 用 6 微秒，72 KiB 用 22 微秒。多发 64 KiB 多用 16 微秒，因此 B=4 KiB/微秒，换成十进制带宽为 4.096 GB/s。",
          "代入第一点，启动代价为 6−8/4＝4 微秒。留一个独立的 40 KiB 数据点作检查：预测 14 微秒。若记录值是 21，残差达 7 微秒。仅用最初两点总能画出一条直线，留出的点才能揭露模型漏掉了什么。",
        ],
      },
      {
        depth: "L2",
        title: "把一个 rank 的消息沿环拆成块",
        paragraphs: [
          "设 P 个 rank，每个 rank 的输入大小均为 N，均匀分成 P 块。Reduce-Scatter 有 P−1 步，All-Gather 再走 P−1 步。每步每个 rank 一边收一边发，其中发送大小为 N/P。假设收发可并行、每步代价相同，同时忽略本地归约和分片尾部。",
          "每个 rank 的累计发送量为 2(P−1)N/P。四个 rank、每卡 16 KiB，单步发 4 KiB，共 6 步。每步启动需 4 微秒，传输需 1 微秒，最终估算 30 微秒。不能再把收和发机械相加，也不需要乘以 rank 数去估计并行完成时间。",
        ],
        formula: "T_ring ≈ 2(P−1)α + [2(P−1)/P] × N/B",
      },
      {
        depth: "L2",
        title: "对齐带宽指标的分子",
        paragraphs: [
          "将每卡输入扩大到 64 KiB，发送总量变为 96 KiB，模型给出 48 微秒。用输入大小除以时间，得到算法带宽 64/48 KiB/微秒；按照 nccl-tests 对 All-Reduce 的换算，再乘 2(P−1)/P，得到 2 KiB/微秒的 busbw。这里它低于 4，因为启动仍然占用时间。",
          "busbw 是从 collective 测得的操作时间和消息大小归一化出的指标。若要判断哪条 NVLink 或网卡在拥塞，还需拓扑、算法、协议与链路计数器。报告时应同时说明输入大小是每 rank 的值，以及不同 rank 的耗时如何汇总。",
        ],
      },
      {
        depth: "L3",
        title: "找出单直线模型的失效区",
        paragraphs: [
          "将消息按对数尺度扫描，记录预热、重复次数、最慢 rank、拓扑和 dtype。在小消息区看延迟，在大消息区看斜率，并为每个区间保留验证点。协议切换、多节点瓶颈或跨 rank 同步都可能造成系统性的残差。",
          "脚本还检查 P=1 的退化情形，此时通信步数为零。直接把点对点拟合值搬进 collective 公式只是第一步：并发收发、链路竞争、本地归约、流水化分块都可能让实机偏离预测。用实测 residual 找原因比再报一位小数更有价值。",
        ],
      },
    ],
    mentor:
      "看到有人写“消息大小 1 GB”时，追问两个问题：这是单个 rank 的输入还是全组之和？这条带宽曲线的分子到底用了什么？",
    exercise: {
      question: "在同一个理想四卡环上，每卡发送多大的输入时，启动项与带宽项各占一半？",
      answer:
        "启动项为 6×4＝24 微秒。令 1.5×N/4＝24，解得 N＝64 KiB。此时估算总时长 48 微秒。",
    },
    references: [
      {
        title: "NVIDIA nccl-tests · Collective bandwidth 与 AllReduce 换算",
        url: "https://github.com/NVIDIA/nccl-tests/blob/master/doc/PERFORMANCE.md",
      },
    ],
    lab: {
      file: "collective-cost.py",
      environment: "Python 3.9+ 标准库，CPU",
      command: "python3 collective-cost.py",
      check: "拟合得到 alpha=4、bandwidth=4，对留出点预测 14；改动其观测后残差为 7。",
      benchmark: "两条拟合样本与留出点均为教学输入。",
      status: "已运行 P=1、四卡与独立样本计算",
    },
  },
  {
    ...metadata,
    id: "fusion-legality",
    module: "11",
    title: "把矩阵乘和偏置改写成 addmm，怎样验证？",
    english: "FX graph rewriting, fusion and semantic checks",
    level: "进阶",
    minutes: 30,
    prerequisites: ["tensors", "gemm"],
    summary:
      "在 PyTorch FX 图里找到 mm → add，改写后检查输出、梯度、非连续输入和多消费者反例。",
    goals: [
      "从一段 Python 表达式找到对应的生产者和消费者",
      "明确一次改写允许的输入与复用条件",
      "给正确性、内存流量和端到端速度各找对应证据",
    ],
    sections: [
      {
        depth: "L1",
        title: "中间结果真的需要写出去吗？",
        paragraphs: [
          "给定 X[M,K]、W[K,N] 和 b[N]，线性层先算 P=XW，再把同一个偏置向量加到每一行。若两个算子分别执行并物化 P，P 会经历一次写回、一次重新读取。用 2×4 的 FP64 输出手算，这两趟逻辑流量合计 2×2×4×8＝128 字节。",
          "若后端能在矩阵乘写出前加上偏置，就有机会省掉中间张量的读写。缓存命中、工作区与底层调度会改变实际经过显存的字节数。上面的 128 字节描述物化 P 的逻辑开销。",
        ],
      },
      {
        depth: "L2",
        title: "在图里确认是哪一个乘法和加法",
        paragraphs: [
          "FX 的 symbolic_trace 记录运算之间的引用关系。脚本只为一种约定的输入签名作变换：实数 FP64、二维稠密矩阵与长度为 N 的一维偏置，无原地修改。它在 operator.add 的左输入找到 torch.mm，将加法和乘法替换成 torch.addmm(bias,x,weight)，默认 alpha、beta 均为 1。",
          "新节点要插在加法之前。将加法的所有使用者改接到新节点后，先删除旧加法，再删除无人使用的乘法。graph.lint() 检查图结构，recompile() 让 GraphModule 的 forward 与新图保持一致。两步都不能代替对数值的验证。",
        ],
        code: {
          language: "Python",
          source:
            "with graph.inserting_before(add):\n    result = graph.call_function(torch.addmm, (bias, *product.args))\nadd.replace_all_uses_with(result)\ngraph.erase_node(add)\ngraph.erase_node(product)",
        },
      },
      {
        depth: "L2",
        title: "找一个会推翻天真规则的程序",
        paragraphs: [
          "考虑函数同时返回 (P+b, P)。删除 P 会破坏第二个输出；如果保留它再额外做一次 addmm，就可能重复算一次矩阵乘。脚本检查乘法节点只有一个使用者，遇到第二个使用者便跳过这次改写。",
          "广播范围、dtype 转换、布局、别名和数值精度也属于规则的前提。这里主动限制模型接口，脚本只对这一族示例工作。扩展为通用编译器变换之前，应先让形状、类型和副作用分析给出可检验的约束。",
        ],
      },
      {
        depth: "L3",
        title: "先验语义，再验后端是否省了时间",
        paragraphs: [
          "用同一组输入运行原图和新图，比较所有输出。再用一个固定的随机上游梯度向两图反传，分别比较 X、W、b 的梯度。实验覆盖非连续的 X、单行输入、单列输出，还构造第二个消费者来检查保护条件。FP64 下使用容差比较以容纳归约舍入顺序差异。",
          "要验证某块 GPU 的融合效果，还需固定版本、dtype 和形状，查看生成的内核或 trace，再独立重复计时。图上出现一次 addmm 本身只能证明图已改写；后端仍可能按布局和硬件选择不同实现。",
        ],
      },
    ],
    mentor:
      "审核一个融合规则时，先写下中间张量的第二个使用者。能解释这个反例，再去讨论省了多少流量。",
    exercise: {
      question:
        "若 P 为 1024×4096 的 BF16 张量，独立的生产者写一次、消费者读一次 P，逻辑流量有多少？能据此直接计算节省的毫秒数吗？",
      answer:
        "P 占 1024×4096×2＝8 MiB，两趟合计 16 MiB。实际耗时还取决于缓存层级、后端实现、并发与是否处于关键路径，需要计数器和重复的端到端计时。",
    },
    references: [
      {
        title: "PyTorch 2.9 · FX 图变换与 GraphModule",
        url: "https://docs.pytorch.org/docs/2.9/fx.html",
      },
      {
        title: "PyTorch 2.9 · torch.addmm 的广播与缩放语义",
        url: "https://docs.pytorch.org/docs/2.9/generated/torch.addmm.html",
      },
    ],
    lab: {
      file: "fusion-legality.py",
      environment: "Python 3.10+，PyTorch 2.9 CPU",
      command: "python3 fusion-legality.py",
      check: "三种形状均比较输出与三个输入的梯度，多消费者图保留原始乘法。",
      benchmark: "已核对 CPU 上的数值语义；GPU 内核数与速度需独立实测。",
      status: "已运行 FX 改写、图检查与梯度对照",
    },
  },
];
