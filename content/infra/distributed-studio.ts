import type { Lesson } from "./types.ts";

type Topic = Omit<Lesson, "updated" | "quality" | "version" | "lab"> & {
  check: string;
};

function lesson({ check, ...topic }: Topic): Lesson {
  return {
    ...topic,
    updated: "2026-11-28",
    version: "1.0",
    quality: { reviewed: true, sources: true, code: true, benchmark: false },
    lab: {
      file: "distributed-studio.py",
      environment: "Python 3.9+，标准库，CPU",
      command: "python3 distributed-studio.py " + topic.id,
      check,
      status: "CPU 案例与数值断言已运行",
      benchmark:
        "脚本核对本章给出的数据、布局或调度模型。真实集群的耗时与资源使用须在记录配置的条件下测量。",
    },
  };
}

const ref = (title: string, url: string) => ({ title, url });

export const distributedStudio: Lesson[] = [
  lesson({
    id: "optimizer-state",
    module: "08",
    title: "优化器究竟为每个参数再存几份数？",
    english: "SGD, AdamW and Optimizer State",
    level: "基础",
    minutes: 28,
    prerequisites: ["reverse-autograd"],
    summary:
      "用同一个权重走一遍 SGD 和 AdamW，再分别给参数、梯度和动量数组按字节记账。",
    goals: [
      "解释两个矩估计的用途",
      "计算明确精度下的每参数存储",
      "区分自适应梯度更新与权重衰减",
    ],
    sections: [
      {
        depth: "L1",
        title: "同一条梯度，优化器要记住哪些历史",
        paragraphs: [
          "普通 SGD 按当前梯度 g 走一步，w←w−ηg。加动量后，每个参数要保存一个随步骤更新的缓冲区，积累最近的下降方向。Adam 记录梯度和梯度平方的指数滑动平均，分别叫一阶矩 m 和二阶矩 v。前者决定方向，后者参与设置各坐标的步长。",
          "取参数 w=2、梯度 g=1、学习率 η=0.1。普通 SGD 把 w 改到 1.9。训练检查点要想准确续上 Adam，不仅需要那个新的 w，还要保存 m、v 和步数。步数关系到早期矩估计的偏差修正。",
        ],
      },
      {
        depth: "L2",
        title: "在第一步看出 AdamW 与耦合正则的差别",
        paragraphs: [
          "令 m、v 初始为零，衰减率 λ=0.1，本例为手算省略 ε，且 g 非零。第一步偏差修正后的两个矩是 g 和 g²。AdamW 先对参数保留 1−ηλ 的比例，再减自适应更新，得到 2×0.99−0.1×1/1=1.88。",
          "若把 λw 加进梯度，优化器收到 1.2，第一步它又会被自己的平方根归一化，最终得到 2−0.1×1.2/1.2=1.9。这两个更新在后续还会形成不同的历史状态。实际实现的 ε 为正，文中的数值是该手算设定的精确结果。",
        ],
      },
      {
        depth: "L3",
        title: "给十个 FP32 参数做一张内存收据",
        paragraphs: [
          "每个 FP32 数 4 B。十个参数占 40 B，已物化的梯度另占 40 B。普通 SGD 合计 80 B，带动量时再加 40 B，AdamW 的 m、v 则合计再加 80 B。取快照的时刻决定能否看到梯度，有些实现到第一次更新才分配状态。",
          "以上只统计列出的数组。换 BF16 参数并保留 FP32 主权重、打开 AMSGrad、使用 foreach 中间张量或 ZeRO 分片时，分别列出额外数组、精度、生命周期和复制组，再求峰值。直接套用“每参数 16 B”会混淆完全不同的配置。",
        ],
        table: {
          headings: ["十个参数", "参数与梯度", "矩/动量", "合计"],
          rows: [
            ["SGD", "80 B", "0", "80 B"],
            ["动量 SGD", "80 B", "40 B", "120 B"],
            ["AdamW", "80 B", "80 B", "160 B"],
          ],
        },
      },
    ],
    mentor:
      "从一个参数追踪到下一步仍需读取的数组，再乘元素数。问清统计时刻，比背一个显存倍数更可靠。",
    exercise: {
      question:
        "另有 100 个 FP32 参数与梯度，AdamW 的状态也为 FP32。若只把 m、v 在两个 rank 均分，每 rank 为这四类数组保留多少？",
      answer:
        "参数和梯度在每 rank 共 800 B，两个矩全局共 800 B，均分后每 rank 400 B，合计 1200 B。步数等标量元数据另外计。",
    },
    references: [
      ref(
        "AdamW 原论文 · Decoupled Weight Decay Regularization",
        "https://arxiv.org/abs/1711.05101",
      ),
      ref(
        "PyTorch 2.9 · AdamW 更新式",
        "https://docs.pytorch.org/docs/2.9/generated/torch.optim.AdamW.html",
      ),
    ],
    check:
      "得到 80、120、160 B，并断言第一步 AdamW 为 1.88、把衰减耦合进梯度的结果为 1.9。",
  }),
  lesson({
    id: "distributed-sampler",
    module: "08",
    title: "五条样本交给两个副本，最后一条给谁？",
    english: "Distributed Sampling and the Last Batch",
    level: "基础",
    minutes: 25,
    prerequisites: ["pytorch-ddp"],
    summary:
      "从无打乱的五条记录列出各 rank 的索引，辨别采样器补样本和 DataLoader 丢尾批各自改变哪一层。",
    goals: [
      "追踪每个 rank 真正看到的索引",
      "区别采样器和加载器的 drop_last",
      "说明分布式验证指标的分母",
    ],
    sections: [
      {
        depth: "L1",
        title: "梯度会同步，输入还要有人分",
        paragraphs: [
          "两个 DDP 副本会同步参数梯度，但给每个进程怎样的输入取决于数据管道。若两个副本拿到完全相同的序列，虽然设备都在工作，本次更新只看到了同一份数据。给每条样本一个不可变的编号，可以直接检查进程间的覆盖和重复。",
          "假设训练集编号 0 到 4、两个 rank、关闭打乱。PyTorch DistributedSampler 在 drop_last=False 时需要每个 rank 拿相等数量。它先把序列补到六项 [0,1,2,3,4,0]，再按 rank 交错取样。",
        ],
      },
      {
        depth: "L2",
        title: "先看切片，再看组成的微批",
        paragraphs: [
          "rank 0 得到 [0,2,4]，rank 1 得到 [1,3,0]。每个 rank 的 DataLoader 若按两条组成微批，两边各有一个满批和一个单样本尾批。若加载器自己 drop_last=True，两边各舍去最后的单条，实际只保留样本 0、1、2、3。",
          "若改成采样器 drop_last=True，它在全局切片前先截到四项，然后各 rank 分到两条。这个例子两种丢弃路径的最终编号碰巧相同，但位置、触发条件不同。例如八条样本、两 rank、每微批三条，采样器无需补或截，每个加载器仍会遇到一条尾批。",
        ],
        table: {
          headings: ["环节", "rank 0", "rank 1"],
          rows: [
            ["采样器补齐后", "0,2,4", "1,3,0"],
            ["加载器 batch size=2", "[0,2] [4]", "[1,3] [0]"],
            ["加载器丢尾批", "[0,2]", "[1,3]"],
          ],
        },
      },
      {
        depth: "L3",
        title: "验证集和新 epoch 要检查什么",
        paragraphs: [
          "若重复的 0 号是唯一分类正确项，按采样后六条计会得 2/6，而原始五条的准确率为 1/5。验证可以让每条记录恰好评一次，再对正确数和观测数求和，或汇集唯一编号后去重。每个 rank 分别算准确率再等权平均，也要求其观测数相等。",
          "训练时要打乱，应在每一轮创建迭代器前调用 sampler.set_epoch(epoch)，使带种子的顺序随 epoch 改变。该解释适用于长度稳定、可按索引访问的数据集。流式输入要另行定义 worker 分片、重启游标与结束协议。",
        ],
      },
    ],
    mentor:
      "调试第一轮日志时，先打印样本编号和各 rank 的批次分隔。只有 loss 曲线，很难发现被重复的是哪条记录。",
    exercise: {
      question:
        "若数据集只有一条，world size=3、采样器补齐，会产生几次处理？它代表多少条独立数据？",
      answer:
        "每个 rank 都拿到编号 0，共三次处理，仍然只有一条独立样本。要报告训练消费量与去重覆盖率，应分别记账。",
    },
    references: [
      ref(
        "PyTorch 2.9 · DataLoader 与 DistributedSampler",
        "https://docs.pytorch.org/docs/2.9/data.html",
      ),
      ref(
        "PyTorch 2.9 · DistributedSampler 源码",
        "https://raw.githubusercontent.com/pytorch/pytorch/v2.9.0/torch/utils/data/distributed.py",
      ),
    ],
    check: "核对补齐与截断后的逐 rank 编号，覆盖空集与样本数少于 world size 两个边界。",
  }),
  lesson({
    id: "tensor-parallel-linear",
    module: "08",
    title: "切开一个线性层，反向的加法应该发生在哪？",
    english: "Column- and Row-Parallel Linear Backpropagation",
    level: "进阶",
    minutes: 34,
    prerequisites: ["parallel-strategies", "reverse-autograd"],
    summary:
      "对同一个 2×2 权重做列切和行切，手算输出、输入梯度及权重梯度，找到两种布局各自的跨卡求和。",
    goals: [
      "区分切片与同形部分和",
      "推导列切时 dX 如何归约",
      "核查行切的输入梯度与 bias 位置",
    ],
    sections: [
      {
        depth: "L1",
        title: "把矩阵的输出列分给两个人",
        paragraphs: [
          "采用行向量写法 y=xW，x=[2,3]，W 的两行是 [1,2]、[3,4]。第一列给出 2×1+3×3=11，第二列给出 2×2+3×4=16。完整输出就是 [11,16]。PyTorch Linear 通常将权重存成 [out,in]，对照实际代码时先核实转置约定。",
          "按 W 的列切分，每个 rank 持有完整 x 和一列权重，可以算出不同输出列。若下一个算子能直接消费对应片段，就可以保留该切分。若最终要显示完整 y，则需要收集不同列。",
        ],
      },
      {
        depth: "L2",
        title: "给两个输出分别送回梯度 5 和 7",
        paragraphs: [
          "设上游 dY=[5,7]。列 0 给输入两个位置的贡献为 [5×1,5×3]=[5,15]，列 1 给出 [7×2,7×4]=[14,28]。它们在同一组输入坐标上相加，得到 dX=[19,43]。各列的 dW 在本地可算，整个矩阵是 xᵀdY，按行写为 [10,14]、[15,21]。",
          "反过来按行切 W，各 rank 拿 x 的不同输入坐标。前向局部输出是 [2,4] 和 [9,12]，两者相加得到 [11,16]。反向时完整 dY 作用在本地权重行，各自产生不同坐标的 dX，已经是输入梯度切片。",
        ],
        table: {
          headings: ["切 W 的维度", "前向得到", "反向的 dX"],
          rows: [
            ["输出列", "不同输出坐标", "同坐标部分和"],
            ["输入行", "同坐标部分和", "不同输入坐标"],
          ],
        },
      },
      {
        depth: "L3",
        title: "为什么一个偏置会被加两次",
        paragraphs: [
          "行并行时若两个 rank 都把完整偏置 b 加进自己的局部输出，归约后会变成 xW+2b。常见做法是先完成部分和归约，再在正确的布局加一次偏置。列并行时每个 rank 持有对应输出维的偏置片段，则可本地相加。",
          "上述 dX 求和对应输入在 TP 内复制的布局。结合序列并行，若下一阶段需要序列切片，可用 Reduce-Scatter 得到目标片段。在数据并行维度上，不同样本还会贡献同一权重切片的 dW，需要沿相应 DP 组汇总。先标张量坐标，再选 collective。",
        ],
      },
    ],
    mentor:
      "两个局部数值若代表不同坐标，就不能直接相加。把每个数字对应的全局行列下标一并写下。",
    exercise: {
      question: "若选 dY=[0,1]，列 0 对 dX 还有贡献吗？最终 dX 和 dW 是什么？",
      answer: "列 0 的贡献为零，dX=[2,4]。dW 是 xᵀ[0,1]，两行分别为 [0,2] 和 [0,3]。",
    },
    references: [
      ref(
        "Megatron-LM · 模型并行 Transformer 原论文",
        "https://arxiv.org/abs/1909.08053",
      ),
      ref(
        "Megatron Core · 张量并行线性层接口",
        "https://docs.nvidia.com/megatron-core/developer-guide/latest/apidocs/core/core.tensor_parallel.layers.html",
      ),
    ],
    check: "分别由行切、列切重建 y=[11,16]，断言 dX=[19,43] 及完整 dW。",
  }),
  lesson({
    id: "sequence-context-parallel",
    module: "08",
    title: "把序列轴换成头轴，Ulysses 如何做注意力？",
    english: "Ulysses Sequence-to-Head All-to-All",
    level: "进阶",
    minutes: 30,
    prerequisites: ["sequence-context", "collectives"],
    summary:
      "给每个张量元素贴上 (位置，头) 标签，走完两次 all-to-all，检查头分片约束与每 rank 的有效发送量。",
    goals: [
      "画出 Ulysses 前后两种轴布局",
      "区别按头换轴与环传 KV",
      "识别 GQA 对直接均分的限制",
    ],
    sections: [
      {
        depth: "L1",
        title: "每个头需要整条序列，但不依赖别的头",
        paragraphs: [
          "先用普通多头注意力，序列四个位置、四个头、头宽一。起初两 rank 各持有两个位置的全部头，本地形状 [2,4]。给标量贴上 (t,h) 标签，例如 (0,3) 表示第零个位置的第三个头。这种表示能看出哪些元素应当通信。",
          "希望 rank 0 负责头 0、1，rank 1 负责头 2、3，同时两者都看到四个位置。这时本地形状变成 [4,2]。每个 rank 在自己的头上做完整序列注意力，最终再把输出送回原来的 token 属主。",
        ],
      },
      {
        depth: "L2",
        title: "逐项数第一次 all-to-all",
        paragraphs: [
          "rank 0 保留前两个位置的头 0、1，将头 2、3 的四个标量送给 rank 1。rank 1 对称地把后两个位置的头 0、1 发给 rank 0。一次换轴总共有八个远程标量，每 rank 发送四个，接收四个。相同规则分别用于 Q、K、V，宽度同形时可合并组织通信。",
          "输出仍是每 rank 两个头、四个位置。按位置属主做逆向 all-to-all，把完整头集合归还给每个 token。脚本来回搬运标签后逐项比较原布局，验证的是置换。计算注意力时还要保留全局位置用于因果或分段掩码。",
        ],
      },
      {
        depth: "L3",
        title: "换轴并行度受哪些维度约束",
        paragraphs: [
          "这里按头等分，要求每个交换的头维能均分。GQA 的 query 头可能有八个而 KV 头只有两个，若想直接把 KV 均分给四个 rank，就无法为每个 rank 分配整数个不重复的 KV 头。可改变组大小，或按实现选择复制 KV、组合其他并行方式，并重新记账。",
          "Megatron 的序列并行主要改变 TP 子层间激活布局。Ulysses 在注意力入口用 all-to-all 把序列片变成头片。环式 CP 则让查询驻留，传递其他 token 的 KV 分块。比较三者要记录头数、KV 头数、序列长、网络拓扑和内核形状，同一标签“sequence parallel”不足以说明实际通信。",
        ],
      },
    ],
    mentor:
      "在纸上圈出 rank 1 的一个头。换轴结束后它是否见到了四个位置？输出逆换轴后，每个位置是否拿回自己的全部头？",
    exercise: {
      question:
        "若序列为 8、普通注意力头数为 4、并行度为 2、头宽一，每 rank 针对单个 Q 张量发送多少标量？",
      answer:
        "起初每 rank 有 4×4=16 个标量。给另一 rank 的两个头各有四个位置，共发 8 个标量。另一半在本地保留。",
    },
    references: [
      ref(
        "DeepSpeed-Ulysses · 长序列训练的 all-to-all 换轴",
        "https://arxiv.org/abs/2309.14509",
      ),
      ref(
        "Megatron Core · Context Parallelism",
        "https://docs.nvidia.com/megatron-core/developer-guide/latest/user-guide/features/context_parallel.html",
      ),
    ],
    check:
      "换轴后每 rank 两个头覆盖全部四个位置，逆变换完整恢复原标签，第一次交换跨 rank 八个标量。",
  }),
  lesson({
    id: "ring-attention",
    module: "08",
    title: "为什么因果注意力的后半条序列更忙？",
    english: "Causal Work Balance in Ring Attention",
    level: "科研",
    minutes: 33,
    prerequisites: ["sequence-context", "online-softmax"],
    summary:
      "数清每个 query 的有效 key 数，用八个位置构造 10 对 26 的失衡，再把首尾分片配对。",
    goals: [
      "按因果约束计数有效配对",
      "构造平衡的查询布局",
      "区别理想配对数和真实 tile 执行量",
    ],
    sections: [
      {
        depth: "L1",
        title: "同样四枚 query，工作量相差多少",
        paragraphs: [
          "因果注意力中第 t 个位置（从零开始）能读取位置 0 到 t，共 t+1 个 key。长度八时，各行有效配对数为 1 到 8，合计 36。让 rank 0 持有前四个 query，rank 1 持有后四个，计算需求按有效配对计分别为 10、26。",
          "环式方案可以让本地查询留下，在不同轮次消费本地或远端的 KV 块。若内核能跳过掩掉的工作，后半段的 rank 完成得更晚。若内核仍对整块做稠密乘法，收益和瓶颈要按实际 tile 执行统计。",
        ],
      },
      {
        depth: "L2",
        title: "首尾两片分给同一个 rank",
        paragraphs: [
          "将序列均分成四个连续小片，每片两个位置。rank 0 分到位置 [0,1,6,7]，rank 1 分到 [2,3,4,5]。第一组有效配对为 1+2+7+8=18，第二组为 3+4+5+6=18。训练内容没有增加，改变的是哪些全局 query 在同一 rank。",
          "位置 6 和 7 虽然与位置 0、1 在本地拼到一起，位置 6 的因果上限仍是全局位置 6。若用本地连续索引生成掩码，就会屏蔽本应参与的历史。远端每块的最大值、分母和加权分子应按在线 softmax 规则合并。",
        ],
      },
      {
        depth: "L3",
        title: "配对平衡之后，再去看环上的等待",
        paragraphs: [
          "对于规则等长因果三角形，首尾配对能平衡本例的算术量。若有多篇文档打包、滑动窗口或可变长样本，应该从实际掩码重新累加。交换顺序、收发缓冲、KV 头宽和网络重叠决定每一轮是否还有暴露的等待，18 比 18 只描述有效配对。",
          "对照实验应保留相同的全局 query-key 对、数值精度和梯度覆盖。分别记录每个 rank 的有效对数、执行 tile 数、通信完成时间和整步最长时长。若有效对数平衡但时长仍不齐，检查对角 tile 的部分屏蔽、块形状和并发传输。",
        ],
      },
    ],
    mentor: "先用原始全局位置数清一枚 query 的历史，再看这枚 query 被放到了哪张卡。",
    exercise: {
      question:
        "八个位置改成双向全注意力，每张卡各四个 query，还会有 10 比 26 的不均吗？",
      answer:
        "每个 query 都有八个有效 key，每 rank 都有 32 对。首尾配对仍保持总工作量，但消除了不平衡的因果三角形前提已经不存在。",
    },
    references: [
      ref("Ring Attention · 分块注意力与环通信", "https://arxiv.org/abs/2310.01889"),
      ref(
        "Megatron Core · 因果负载均衡与 CP 设计",
        "https://docs.nvidia.com/megatron-core/developer-guide/latest/user-guide/features/context_parallel.html",
      ),
    ],
    check: "断言连续布局为 [10,26]、首尾配对为 [18,18]，两者都覆盖 36 个有效配对。",
  }),
  lesson({
    id: "zero-offload",
    module: "08",
    title: "把优化器搬到 CPU 后，哪一个桶最晚回到 GPU？",
    english: "ZeRO-Offload and Bucket Pipelining",
    level: "进阶",
    minutes: 32,
    prerequisites: ["zero-fsdp", "optimizer-state"],
    summary:
      "把梯度下传、CPU 更新和参数回传排成三条时间线，预测分桶的收益与异步执行的正确性约束。",
    goals: [
      "追踪参数所有权和更新依赖",
      "手排三桶三阶段时间线",
      "判断 CPU 或搬运何时决定整步",
    ],
    sections: [
      {
        depth: "L1",
        title: "把暂时用不到的大数组放在哪里",
        paragraphs: [
          "AdamW 的矩与主权重可以占用大量加速器内存。ZeRO-Offload 探索让 CPU 持有部分状态与优化器计算，GPU 负责高计算密度的前反向。节省的设备内存伴随着梯度移出、CPU 更新和更新结果返回的依赖。",
          "先跟踪一个已归约好的权重分片。它的梯度准备好后复制到主机，CPU 读取主权重和矩，算出下一步权重，然后把下一次计算需要的权重复制回设备。哪个状态分片属于哪个 rank、何时需要额外聚合，取决于选定 ZeRO 阶段。",
        ],
      },
      {
        depth: "L2",
        title: "三个桶可以同时走到不同工位",
        paragraphs: [
          "简化为三个独立的资源，D2H 复制用 2 个时间单位，CPU 更新用 3，H2D 返回用 1。每项资源同一时刻只处理一个桶，三桶的梯度在时刻 0 都可用，每个桶须依次走完三站。完全串行要 3×6=18。",
          "分桶流水时，第一个桶依次在 0–2、2–5、5–6 执行。第二个桶虽然在 2–4 复制完，到 5 才轮到 CPU，最终在 9 回到 GPU。第三个最终在 12 完成。稳定间距是 3，因为 CPU 工位占用最长。",
        ],
        table: {
          headings: ["桶", "D2H", "CPU 更新", "H2D"],
          rows: [
            ["0", "0–2", "2–5", "5–6"],
            ["1", "2–4", "5–8", "8–9"],
            ["2", "4–6", "8–11", "11–12"],
          ],
        },
      },
      {
        depth: "L3",
        title: "训练的下一步能否提前开始",
        paragraphs: [
          "若下一次前向要读取某个桶的新权重，必须等待该版本可见。原 ZeRO-Offload 论文还讨论特定的一步延迟更新策略，应核对优化器时序和训练质量。本例比较的是同步更新语义，只有资源处理不同桶时存在重叠。",
          "真实系统可能共享 PCIe 或主机内存带宽，CPU 张量更新也会消耗内存带宽。分小桶增加启动与调度成本，分大桶延迟首个可用梯度。固定模型与 global batch，测峰值显存、主机内存、CPU 时间及端到端步时，再查实哪些传输确实并行。",
        ],
      },
    ],
    mentor:
      "把每个桶的最后一次写和下次前向的第一次读连起来。跨过了依赖边的“重叠”可能会读到旧权重。",
    exercise: {
      question: "若只有一个桶，三阶段耗时仍为 2、3、1，理想分工能把完成时间缩到 3 吗？",
      answer:
        "不能。一个桶内部的三项有依赖，完成时间为 6。稳定的瓶颈服务间隔 3 需要多个桶填满流水后才有意义。",
    },
    references: [
      ref(
        "ZeRO-Offload · USENIX ATC 原论文",
        "https://www.usenix.org/conference/atc21/presentation/ren-jie",
      ),
      ref(
        "DeepSpeed · ZeRO-Offload 教程",
        "https://www.deepspeed.ai/tutorials/zero-offload/",
      ),
    ],
    check: "在独立三资源假设下，核对三个桶完成于 6、9、12，串行完成于 18。",
  }),
  lesson({
    id: "process-groups",
    module: "07",
    title: "rank 6 应该和谁一起做集合通信？",
    english: "Ranks, Device Meshes and Process Groups",
    level: "基础",
    minutes: 28,
    prerequisites: ["parallel-strategies", "collectives"],
    summary: "把八个进程摆进一个三维网格，按轴列出进程组，检查通信发生在机内还是机间。",
    goals: [
      "区分全局 rank、本地 rank 与网格坐标",
      "由固定坐标构造通信组",
      "解释所有参与者为何要使用一致的组顺序",
    ],
    sections: [
      {
        depth: "L1",
        title: "进程编号不自带物理含义",
        paragraphs: [
          "global rank 是当前分布式作业里的编号。local rank 是当前节点内用于启动进程和绑定设备的编号。进程组定义哪些 rank 可以共同调用一次 collective，网格维度则解释这群进程在该次通信中共享或分割什么。",
          "设两台机器，每台四个进程，先假设 rank 0–3 在第一台、4–7 在第二台。给八个进程排入 DP×PP×TP=2×2×2，并人为规定 r=(d×2+p)×2+t。换一个启动器或排列策略，这条映射可能改变。",
        ],
      },
      {
        depth: "L2",
        title: "固定两维，沿剩下的一维枚举",
        paragraphs: [
          "rank 6 对应 (d,p,t)=(1,1,0)。保持 p=1、t=0，只改变 d，DP 组是 [2,6]。固定 d=1、t=0，沿 p 前进，两个流水邻居在 [4,6]。固定 d=1、p=1，改变 t，TP 组是 [6,7]。这里的 PP 组描述阶段成员，流水激活通常在相邻阶段间做点对点传递。",
          "按前述节点编号，TP 组和 PP 组都在第二台机器，DP 组跨两台。真实程序应记录 global rank、主机、设备、本地 rank 和组成员。仅凭 rank 数之差判断链路类型，缺少启动时映射这一前提。",
        ],
        table: {
          headings: ["沿哪一维", "固定坐标", "rank 6 对应组"],
          rows: [
            ["DP", "p=1,t=0", "[2,6]"],
            ["PP", "d=1,t=0", "[4,6]"],
            ["TP", "d=1,p=1", "[6,7]"],
          ],
        },
      },
      {
        depth: "L3",
        title: "形状对了，也可能进了不同的 collective",
        paragraphs: [
          "同一组的各 rank 必须对同一项 collective 使用兼容的调用顺序、形状和类型。在常规 PyTorch new_group 建组方式下，所有主组进程应当按一致顺序创建子组。各 rank 从不同的无序集合生成建组顺序，会让相同的局部编号指向不同成员或造成等待。",
          "把逻辑网格映射到硬件时，先考察每条轴的通信频率、消息大小和拓扑。把所有高频通信放进机内可能有益，但受机内卡数以及其他轴的需求制约。换 rank 排列后先用相同全局输入验证数值，再观察链路流量与端到端时间。",
        ],
      },
    ],
    mentor:
      "给组名补上具体成员，一行写全。若自己无法从坐标重新推出它，就不要拿组名判断流量走向。",
    exercise: {
      question: "同一映射下，rank 3 的 TP、PP、DP 组分别是什么？",
      answer: "rank 3 的坐标为 (0,1,1)。TP=[2,3]，PP=[1,3]，DP=[3,7]。",
    },
    references: [
      ref(
        "PyTorch 2.9 · Distributed，new_group 与 DeviceMesh",
        "https://docs.pytorch.org/docs/2.9/distributed.html",
      ),
      ref(
        "Megatron-LM · 并行组构造实现",
        "https://raw.githubusercontent.com/NVIDIA/Megatron-LM/c550cf6c41c31cd3ec72e05c25ea0c979f2b6631/megatron/core/parallel_state.py",
      ),
    ],
    check: "枚举八个唯一坐标，核对 rank 6 的三个组；只有 DP 组跨越假设的节点边界。",
  }),
  lesson({
    id: "interleaved-pipeline",
    module: "08",
    title: "1F1B 什么时候释放激活，交错分块增加几次发送？",
    english: "1F1B Liveness and Virtual Pipeline Chunks",
    level: "进阶",
    minutes: 34,
    prerequisites: ["pipeline", "activation-checkpointing"],
    summary:
      "给三个微批画一张合法的 1F1B 排程，再把四个逻辑阶段交给两张卡，分别数存活激活和跨卡边界。",
    goals: [
      "按事件追踪未反向微批数",
      "区分物理阶段、虚拟块和微批",
      "给交错排程增加的边界通信记账",
    ],
    sections: [
      {
        depth: "L1",
        title: "先记住一份前向状态要保留到何时",
        paragraphs: [
          "用 F0 表示微批 0 在本阶段前向，B0 表示该阶段反向。每次 F 为该微批留一份状态，等对应 B 完成才能释放。两个阶段、三个微批的同步训练，参数在所有微批反向完成后统一更新。",
          "若第一个阶段先连续执行 F0、F1、F2，再开始反向，它一度持有三份微批状态。1F1B 在预热后交替安排前反向，用更早的 B 结束一部分存活区间。具体先做哪项要根据来自相邻阶段的依赖决定。",
        ],
      },
      {
        depth: "L2",
        title: "手查一张八槽时间表",
        paragraphs: [
          "每次计算占一个槽，跨阶段的结果从下一个槽可以使用，暂忽略传输占时。下表第 2 槽，阶段 1 已经可以为微批 0 反向，而阶段 0 必须等下一槽才收到它的梯度。阶段 0 各槽结束时存活份数依次为 1、2、2、1、2、1、1、0。",
          "这是两个物理阶段的一个非交错例子。两阶段各需要六个忙碌槽，整步八槽，中间含等待前驱结果的空槽。这里单条微批的依赖次序是阶段 0 前向、阶段 1 前向、阶段 1 反向、阶段 0 反向。表中 F、B 后的数字表示微批编号，同一个数字出现在不同阶段代表不同的计算。",
        ],
        table: {
          headings: ["阶段", "0", "1", "2", "3", "4", "5", "6", "7"],
          rows: [
            ["0", "F0", "F1", "空", "B0", "F2", "B1", "空", "B2"],
            ["1", "空", "F0", "B0", "F1", "B1", "F2", "B2", "空"],
          ],
        },
      },
      {
        depth: "L3",
        title: "虚拟阶段让同一张卡在模型深度上出现两次",
        paragraphs: [
          "将同一模型沿深度切成四个逻辑块，依次放在物理卡 [0,1,0,1]。每枚微批的前向经过三个跨卡边界，反向沿反方向再过三个。若每卡只持有一个连续逻辑块，前向只有一个跨卡边界。每条边的张量字节还取决于形状、TP 和实现。",
          "增加虚拟块可在更多调度机会中填充空闲时间，也会带来额外发送、启动和同一物理卡上的资源竞争。比较时固定总层数、global batch 与物理卡数，加入各块实测时长、P2P 延迟和存活激活，再判断气泡和通信哪项占优势。上面的两阶段槽图不能直接视作交错排程的完成时间。",
        ],
      },
    ],
    mentor:
      "先沿一枚微批走完整个前反向，再逐槽数一张物理卡同时欠着几份反向。两个视角分别检查依赖和内存。",
    exercise: {
      question:
        "若四个逻辑块放置从 [0,1,0,1] 改为 [0,0,1,1]，同一微批的前向跨几次卡？是否一定更快？",
      answer:
        "只在第二、第三个逻辑块之间跨一次。排程机会、各卡负载与气泡也随之改变，需给定时长和排程才能比较整步速度。",
    },
    references: [
      ref("Megatron-LM · 交错流水并行与代价分析", "https://arxiv.org/abs/2104.04473"),
      ref("GPipe · 微批流水线原论文", "https://arxiv.org/abs/1811.06965"),
    ],
    check:
      "程序逐微批检验四个前反向事件的先后约束，峰值为两份阶段 0 激活，交错布局每微批前向有三个跨卡边界。",
  }),
  lesson({
    id: "rdma-path",
    module: "07",
    title: "GPU 张量离开一台机器时，数据经过哪里？",
    english: "RDMA Data Paths, Completions and Topology",
    level: "进阶",
    minutes: 32,
    prerequisites: ["collectives", "cuda-memory"],
    summary:
      "顺着 GPU、PCIe、网卡与交换机追踪一次跨节点传输，区分本地完成、远端可读与共用上联口的带宽限制。",
    goals: [
      "解释注册缓冲区、工作请求与完成事件",
      "识别主机中转与 GPUDirect RDMA 路径",
      "按共享链路容量推导下界",
    ],
    sections: [
      {
        depth: "L1",
        title: "先找到搬运数据的部件",
        paragraphs: [
          "普通主机中转路径可以先把发送 GPU 的数据复制到注册的主机缓冲区，网卡读取这块内存并经网络发送，远端也可能先落主机再复制到 GPU。GPUDirect RDMA 在兼容的设备和驱动拓扑上，允许网卡直接访问已正确映射的 GPU 内存。",
          "数据面上大块有效载荷可以绕过主机中转缓冲，而控制面仍要建立连接、注册或映射内存、提交工作、处理完成及正确的同步。应用绑定了某张网卡，也要检查这张网卡与实际计算 GPU 的 PCIe 或 NUMA 拓扑。",
        ],
      },
      {
        depth: "L2",
        title: "四条流不能各自独占同一个出口",
        paragraphs: [
          "假设四个 GPU 各需发送 16 MB，每条独立支路上限为 8 GB/s，共用节点上联口的总容量为 16 GB/s。按十进制单位，单条理想耗时至少 16/8=2 ms。四条共 64 MB 穿同一上联，整组至少 64/16=4 ms。若公平同时发送，每条分得 4 GB/s，恰好也需 4 ms。",
          "若改为两条互不共享瓶颈的 16 GB/s 上联，每条承担两份载荷，则各上联的下界可降至 2 ms。它仍是忽略启动、协议开销和拥塞的容量下界。验证摆放时需记录 GPU→网卡亲和性、交换机出口及同时活跃的其他作业。",
        ],
      },
      {
        depth: "L3",
        title: "一个完成事件能证明什么",
        paragraphs: [
          "verbs 程序把工作请求投到队列，按请求类型和 completion 语义判断什么时候可以重用缓冲区。应用还要保证生产数据的 GPU kernel 已完成，以及远端消费 kernel 在传输完成并满足内存可见性要求后启动。将本地提交、网络完成和远端计算完成当成同一时刻，会得到错误的因果关系。",
          "真机上先分别测固定 buffer 的单流和多流，再保持消息与映射不变调整网卡选择。采集完整 collective 的最慢 rank、网卡有效流量、PCIe 拓扑及主机中转是否启用。单流直连成功并不能决定四流共用出口时的吞吐。",
        ],
      },
    ],
    mentor:
      "拿一条消息给每一段链路标出方向与共享者，再看等待发生在发端、链路还是消费端。",
    exercise: {
      question:
        "四条 16 MB 流共用 8 GB/s 上联，即使 GPU 到网卡的局部链路翻倍，整组的理想下界是多少？",
      answer:
        "共享出口至少需要 64 MB / 8 GB/s = 8 ms。局部链路若已非瓶颈，单独加宽它不会改变该下界。",
    },
    references: [
      ref(
        "NVIDIA CUDA · GPUDirect RDMA，拓扑与同步",
        "https://docs.nvidia.com/cuda/gpudirect-rdma/",
      ),
      ref(
        "NVIDIA · RDMA Aware Networks Programming User Manual",
        "https://networking-docs.nvidia.com/rdmaawareprogramming",
      ),
    ],
    check: "按十进制 MB、GB/s 复核单流 2 ms 与四流共享出口 4 ms 的理想下界，无需网卡。",
  }),
  lesson({
    id: "ddp-buckets",
    module: "06",
    title: "梯度桶越小，同步一定结束得越早吗？",
    english: "DDP Bucket Readiness and Communication Overlap",
    level: "进阶",
    minutes: 32,
    prerequisites: ["pytorch-ddp", "trace-critical-path"],
    papers: ["ddp"],
    summary:
      "把四份梯度的就绪时刻放到时间线上，比较一、二、四个梯度一桶，再提高通信启动代价找出排序反转。",
    goals: [
      "区分梯度就绪和通信可启动时间",
      "手算串行通信流的暴露尾部",
      "解释为何 bucket_cap_mb 不能按常数照抄",
    ],
    sections: [
      {
        depth: "L1",
        title: "第一个梯度出现时，整层同步还不能开始",
        paragraphs: [
          "DDP 在反向传播中收集参数梯度，将它们组织成桶。一个桶里的参数都准备好后才具备规约条件。因此某个很早就绪的权重可能要等桶内最后一个梯度。减小桶可以更早发起集合通信，但每次调用都有启动开销。",
          "假设四份梯度各 1 MiB，在 2、4、7、9 ms 就绪，所有 rank 时刻一致。按照这个顺序分桶，只有一条通信队列，速率 1 MiB/ms，每次启动 α=1 ms，通信不拖慢反向。这些数是教学模型输入。",
        ],
      },
      {
        depth: "L2",
        title: "用上一桶的结束时间推进通信队列",
        paragraphs: [
          "每桶的开始时刻是桶内最晚就绪时刻和上一桶结束时刻两者中的较大值。一份一桶，每次耗时 2 ms，依次结束于 4、6、9、11 ms。两份一桶时第一桶 4 ms 就绪，7 ms 完成，第二桶 9 ms 就绪，12 ms 完成。四份一桶则到 9 ms 才开始，14 ms 完成。",
          "反向计算最后一个梯度在 9 ms 出现，三个方案暴露在它之后的通信尾部分别为 2、3、5 ms。缩短某个已完全被反向覆盖的 collective，只有在释放后续排队通信时才可能让整步提前。",
        ],
        formula: "startᵢ=max(readyᵢ,endᵢ₋₁)，endᵢ=startᵢ+α+bytesᵢ/B",
      },
      {
        depth: "L3",
        title: "把启动开销提高，排序会倒过来",
        paragraphs: [
          "将 α 改为 6 ms，其余不动。每份一桶的四次通信要持续到 30 ms，两份一桶到 20 ms，四份一个大桶反而在 19 ms 结束。选择的依据既有总带宽，又有反向产生梯度的顺序及重复启动。",
          "PyTorch Reducer 需让各 rank 以兼容顺序调用 collective。真实桶构造、首轮与稳态、unused parameters、编译分图及 rank 间就绪偏斜都可能改变时间线。调参时固定模型、批次、精度，先预热，再记录每桶就绪、开始、完成以及最慢 rank 的整步。",
        ],
      },
    ],
    mentor:
      "画完桶内最后一个梯度的时刻，再去画通信条。如果某一桶已经排队很久，提前其 ready 点未必有用。",
    exercise: {
      question:
        "在 α=1 的四份一桶方案中，若前三份梯度都提前到 0 ms，最后一份仍在 9 ms 就绪，完成时间会怎样？",
      answer:
        "该桶仍在 9 ms 才具备条件，通信仍需 5 ms，结束于 14 ms。要提早启动必须改变最后就绪项或桶边界。",
    },
    references: [
      ref(
        "PyTorch Distributed · 梯度桶原论文",
        "https://www.vldb.org/pvldb/vol13/p3005-li.pdf",
      ),
      ref(
        "PyTorch 2.9 · DDP 设计与 Reducer",
        "https://docs.pytorch.org/docs/2.9/notes/ddp.html",
      ),
    ],
    check: "分别断言两种启动代价下三个分桶方案结束于 [11,12,14] 和 [30,20,19]。",
  }),
  lesson({
    id: "global-grad-norm",
    module: "08",
    title: "梯度被分片或复制后，谁来算全局范数？",
    english: "Global Gradient Norm and Distributed Clipping",
    level: "进阶",
    minutes: 30,
    prerequisites: ["gradient-accumulation", "zero-fsdp"],
    summary:
      "从切在两张卡上的梯度 [3,4] 出发，区分分片求和、数据并行副本和按元素裁剪的不同结果。",
    goals: [
      "正确计算切分参数的整体 L2 范数",
      "识别被重复计入的梯度副本",
      "确定裁剪与累积、同步、缩放的次序",
    ],
    sections: [
      {
        depth: "L1",
        title: "给整个向量乘同一个系数",
        paragraphs: [
          "设两个标量参数的最终梯度分别是 3 和 4。全局 L2 范数是 √(3²+4²)=5。把阈值设为 2.5，就给所有坐标乘 0.5，得到 [1.5,2]。长度变短，方向保留。若逐坐标限制到 ±2.5，结果 [2.5,2.5] 的方向和整体长度都不同。",
          "若所有梯度为零，直接保留零向量。实际 API 常在尺度计算中加很小的 ε 以避免除零，结果与这里忽略 ε 的手算有细微差别。",
        ],
      },
      {
        depth: "L2",
        title: "先确认每个独立坐标究竟出现几次",
        paragraphs: [
          "若 rank 0 只持有 3，rank 1 只持有 4，各自算平方和 9、16，在这个分片组做 SUM，开根得 5。若两个 DDP rank 已各持有完整、同步后的 [3,4]，每个 rank 本地已可得到 5。再把两个平方和相加就会得到 √50，导致过度裁剪。",
          "混合并行模型中，不同张量的复制与分片组可能不同。先确认哪些本地缓冲是真实分片、哪些是同步后的副本，再让每个唯一坐标贡献恰好一次。经典 FSDP 在梯度分片时提供集体调用的 clip_grad_norm_，所有 rank 都应进入，具体接口要与采用的分片实现匹配。",
        ],
      },
      {
        depth: "L3",
        title: "同步之前裁剪会改变哪一步",
        paragraphs: [
          "两个 DDP rank 的局部标量梯度若为 6 和 −2，平均后为 2，阈值 1 裁剪后得 1。若先把两个本地梯度各自裁到 1、−1，之后平均会变成 0。原因是裁剪的缩放因子依赖向量长度，本地操作通常不与线性平均交换。",
          "按 global batch 定义的训练，应在整个累积周期和目标归一化结束后，裁剪未缩放的全局梯度，之后才做优化器更新。使用 AMP 时需在相应优化器上完成 unscale，再进行裁剪。记录范数时也要说明记录的是裁剪前还是裁剪后、是否已经同步。",
        ],
      },
    ],
    mentor:
      "在一页纸上列每个参数坐标及其 owner。如果同一份同步梯度写了两遍，平方和就不再是模型真正的范数。",
    exercise: {
      question:
        "三个真实梯度分片为 0、0、6，每个又各有两个完全相同的同步副本。阈值 3 时正确更新前的方向向量是什么？",
      answer:
        "每个分片只计一次，范数为 6，乘 1/2 得 [0,0,3]。若把两套副本都算入，会误得 √72。",
    },
    references: [
      ref(
        "PyTorch 2.9 · FSDP 与 clip_grad_norm_",
        "https://docs.pytorch.org/docs/2.9/fsdp.html",
      ),
      ref(
        "PyTorch 2.9 · AMP 梯度裁剪与累积范例",
        "https://docs.pytorch.org/docs/2.9/notes/amp_examples.html",
      ),
    ],
    check:
      "核验分片范数为 5，裁剪后为 [1.5,2]，并构造先裁再平均等于 0、先平均再裁等于 1 的反例。",
  }),
  lesson({
    id: "packed-resume",
    module: "13",
    title: "同一个样本游标，为什么恢复出的下一包会不同？",
    english: "Sequence Packing and Resumable Data State",
    level: "进阶",
    minutes: 32,
    prerequisites: ["distributed-sampler", "checkpoints"],
    summary:
      "逐条把短文档装入长度四的训练包，列出注意力与预测边界，再从一次已读未提交的状态恢复。",
    goals: [
      "计算独立文档的有效预测数",
      "区分已读游标和未满缓冲区",
      "用文档与位置的轨迹验证恢复",
    ],
    sections: [
      {
        depth: "L1",
        title: "把短文档放进同一块计算空间",
        paragraphs: [
          "设四篇已分词的文档长度分别为 3、2、1、4，记编号 0 到 3，最大包长为 4。采用按顺序装入当前包、放不下就封包的策略，不拆文档。依次得到 [文档0]、[文档1,文档2]、[文档3]，共使用 10 个真实位置。",
          "如果任务将每篇文档作为独立自回归序列，注意力应在各自段内使用因果掩码，位置编码与标签边界遵循同一训练定义。假设无额外 BOS/EOS，长度 n 的文档只有 n−1 个下一 token 预测，四篇合计 2+1+0+3=6。直接将所有 token 串在一起会多出跨文档标签。",
        ],
      },
      {
        depth: "L2",
        title: "生成一个包可能已经读了下一个文档",
        paragraphs: [
          "当装入长度 3 的文档 0 后，装包器需要先读取长度 2 的文档 1，才能知道它放不下。此刻它把第一个包交给训练线程。假设提交该包时读取游标已指向编号 2，文档 1 留在未满缓冲区。保存游标 2 却丢掉缓冲区，恢复后将从文档 2 开始，永久漏学文档 1。",
          "脚本把恢复点明确为已提交第一个包的边界，同时保存下一读取编号和待打包的文档 1。继续处理 2 和 3，就能复原同一包序列。另一种实现可以保存较早的可重放游标和确定性装包规则，重放后跳过已提交输出。",
        ],
      },
      {
        depth: "L3",
        title: "用训练已消费的内容界定检查点",
        paragraphs: [
          "多 worker、预取、随机采样与多个 DP rank 会让读取进度领先于训练真正完成的进度。保存状态应把模型和优化器更新边界，与数据分片、采样 RNG、装包策略及尚未提交的缓存一起对应。若代码允许改变 world size，要说明怎样重新分片以及是否仍保证相同样本顺序。",
          "验证恢复时，在同一初始化下比较连续运行与中断恢复后的前几个包。记录文档 ID、原文位置、有效标签数、包边界与 loss，而不只记录 batch 序号。固定总有效 token 后再比较 packing 的吞吐，还要保证文档间可见性遵循同一训练目标。",
        ],
      },
    ],
    mentor:
      "把“我读过哪条”与“模型已用哪条完成更新”分别写下来。中间那段距离就是恢复时最容易弄丢的状态。",
    exercise: {
      question:
        "文档长度 [2,1] 同装一包，独立文档、不加特殊 token。正确的下一 token 标签数与把包误作单文档时分别是多少？",
      answer:
        "独立边界给出 (2−1)+(1−1)=1。将三枚 token 当成一个连续文档会有 2 个预测，其中一个从前一文档尾部跨到后一文档。",
    },
    references: [
      ref(
        "Megatron Bridge · Packed Sequences 与累积序列长度",
        "https://docs.nvidia.com/nemo/megatron-bridge/latest/training/packed-sequences.html",
      ),
      ref(
        "TorchData · StatefulDataLoader 的恢复接口",
        "https://meta-pytorch.org/data/main/torchdata.stateful_dataloader.html",
      ),
    ],
    check:
      "重放得到 [(0,), (1,2), (3,)]，仅恢复读取游标会漏文档 1，四篇完整文档共有六个监督位置。",
  }),
  lesson({
    id: "cluster-triage",
    module: "13",
    title: "作业跑了 29 分钟，训练到底推进了多久？",
    english: "Queue, Failure and Recovery Accounting",
    level: "基础",
    minutes: 25,
    prerequisites: ["environment", "checkpoints"],
    summary:
      "用一条 Slurm 式作业时间线区分排队、初始化、有效进展和重算，并追踪作业、step 与 rank 的最早失败证据。",
    goals: [
      "拆分排队时间与资源占用",
      "区分重放工作和净训练进度",
      "按层级关联调度器与 rank 日志",
    ],
    sections: [
      {
        depth: "L1",
        title: "先确认作业在哪个阶段",
        paragraphs: [
          "作业在第 0 分钟提交，12 分钟分到节点，14 分钟才执行第一个训练步。提交到分配的 12 分钟属于排队，分配到首步的 2 分钟属于环境和任务初始化。两段都在用户等待时间里，但只有后一段在本例中占着已分配的节点。",
          "在 Slurm 中，PENDING 时可查看调度器给出的等待原因，如 Resources 或 Priority；获得分配后再检查实际 step、节点和 rank 输出。某个作业暂时没有训练日志，可能尚在等待资源，也可能卡在进程初始化，两种情况应读不同的证据。",
        ],
      },
      {
        depth: "L2",
        title: "失败前算过一次，不等于进度保留了一次",
        paragraphs: [
          "第一次训练在 14–20 分钟运行，20 分钟故障；最近持久化点在 19 分钟。25 分钟从该检查点恢复，29 分钟结束。两个运行窗口共 6+4=10 分钟，其中一分钟重放了已经算过但未保存的工作。假设每分钟进度相同，净训练进展相当于 9 分钟。",
          "从提交到结束的 29 分钟分成 12 分钟排队、2 分钟初始化、10 分钟训练执行、5 分钟故障后等待。若比较设备成本，另需知道故障后等待期间是否仍计费、每个时间段的卡数以及资源分配边界。",
        ],
        table: {
          headings: ["区间（分钟）", "现象", "核验记录"],
          rows: [
            ["0–12", "等待分配", "submit/start、pending reason"],
            ["12–14", "启动", "分配、rank 初始化日志"],
            ["14–20 与 25–29", "两次执行", "step 编号、检查点"],
            ["20–25", "恢复等待", "退出原因、重新分配时间"],
          ],
        },
      },
      {
        depth: "L3",
        title: "最后报错的 rank 可能只是在等别人",
        paragraphs: [
          "若一个 rank 先因数据错误退出，其余进程随后可能在下一次集合通信超时。先核对 job、job step 的状态、exit code、时间戳和节点，再找最早异常的进程日志。时钟偏差、缓冲日志和异步设备错误都会让显示顺序偏离真实因果，需同时看最后成功的 step 与对应输入。",
          "观察 Slurm 时可用 squeue -j JOBID 查看运行中的状态，用 sacct -j JOBID 查看作业与各 step 的记录。OOM、TIMEOUT、NODE_FAIL 等是诊断线索。内存字段的粒度、采样与设备类型要看站点配置，单个 MaxRSS 数字无法解释 GPU 峰值。文本中所有分钟数都是构造案例。",
        ],
      },
    ],
    mentor:
      "把第一个失败的执行单元与最后发出超时的执行单元各记一行。只有找到二者之间的依赖，才开始决定复查哪份输入或哪台节点。",
    exercise: {
      question:
        "若最后一次持久化从 19 分钟改为 18 分钟，两段训练执行时长不变，净推进相当于多少分钟？",
      answer:
        "第一次故障会丢失两分钟进度，10 分钟运行中含两分钟重放，净进展相当于 8 分钟。若不同步骤耗时不同，应以已提交的样本或 token 数核对。",
    },
    references: [
      ref("Slurm · Job State Codes", "https://slurm.schedmd.com/job_state_codes.html"),
      ref("Slurm · squeue 与作业等待原因", "https://slurm.schedmd.com/squeue.html"),
      ref("Slurm · sacct 作业和 step 记录", "https://slurm.schedmd.com/sacct.html"),
    ],
    check: "把 29 分钟拆成互不重叠的四类区间，并核对 10 分钟执行中含 1 分钟重放。",
  }),
  lesson({
    id: "dropless-tiles",
    module: "09",
    title: "不丢 token 后，空出来的计算槽去了哪里？",
    english: "Dropless MoE, Sparse Blocks and Ragged Expert Shapes",
    level: "科研",
    minutes: 32,
    prerequisites: ["grouped-gemm", "moe-routing"],
    papers: ["megablocks"],
    summary:
      "让同一批八次分配经过容量裁剪、按专家补块和变长执行，分别核对输出语义与有效行占比。",
    goals: [
      "算清容量限制丢掉哪几次专家分配",
      "把不规则专家行数转成块级占用",
      "区分数值等价基线与系统性能基线",
    ],
    sections: [
      {
        depth: "L1",
        title: "专家满员以后，那一行还会执行吗",
        paragraphs: [
          "设一次 top-1 路由将八枚 token 分给四位专家，计数为 [5,1,0,2]。若每位专家最多接三行，保留数为 [3,1,0,2]，丢掉 A 的两次分配。被丢弃的专家贡献如何通过残差等路径处理，由模型定义决定。dropless 要求每一次有效分配都能进入所选专家。",
          "为了比较输出，将来自每枚 token 的输入和所选专家固定，先写按专家逐条执行的参考，再比较重排、批量乘法和回填结果。一个会丢两个专家输出的基线，其训练语义与全量执行不同。",
        ],
      },
      {
        depth: "L2",
        title: "同一个直方图要分配几块",
        paragraphs: [
          "简化成沿 token 行按四行切块。专家计数 5、1、0、2 分别需要 2、1、0、1 块。如果每块执行整四行，共 16 个行槽中只有 8 行有效。将同样八行改分成 [4,4,0,0]，只需两块、八个槽。有效分配总数相同，块浪费因形状而异。",
          "MegaBlocks 将不规则专家计算表示为块稀疏矩阵乘法。Grouped GEMM 则可在一次调度中描述多组不同形状的乘法问题。两种表述都要处理专家行偏移、块索引、边界和回填，实际填充粒度及是否执行屏蔽行由算子实现决定。上面的槽数只衡量简化的行维取整。",
        ],
        formula: "行槽总数 = Σₑ ceil(nₑ / tile_rows) × tile_rows",
      },
      {
        depth: "L3",
        title: "同时比较保留的训练信号与端到端时长",
        paragraphs: [
          "若 dropless 和带裁剪的运行吞吐不同，同时报告输入 token、送往专家的分配、实际执行的有效分配、丢弃比例及验证集指标。比较两个 dropless 内核时可固定同一条路由轨迹、精度与权重，使输出及梯度与逐专家参考对齐，再分别计打包、通信和矩阵乘法时间。",
          "热点专家即使完全没有填充也可能使持有它的 rank 成为最慢者。反之，单个 grouped launch 节省调度次数，仍可能面对大量小 M 的低利用率。按专家行长分布、块级有效率和最慢 rank 分解原因，才知道应修改布局、算子还是路由策略。",
        ],
      },
    ],
    mentor:
      "为每个被路由的 token 留一个编号。出现丢行、占位行或重复行时，它们对模型语义和设备工作量的影响各不相同。",
    exercise: {
      question:
        "计数 [0,0,1,7]、tile 四行、容量三。dropless 的行槽数与容量策略丢弃分配数是多少？",
      answer:
        "非空专家各需 1 和 2 块，共 12 个行槽。容量策略保留 1+3=4 行，丢掉 4 次分配。",
    },
    references: [
      ref(
        "MegaBlocks · Efficient Sparse Training with Mixture-of-Experts",
        "https://arxiv.org/abs/2211.15841",
      ),
      ref(
        "NVIDIA CUTLASS · Grouped kernel schedulers",
        "https://docs.nvidia.com/cutlass/latest/media/docs/cpp/grouped_scheduler.html",
      ),
    ],
    check:
      "验证在容量三时丢两行，dropless 四行块需要 16 个槽，另一条同总量的路由只需八个槽。",
  }),
  lesson({
    id: "scaling-experiment",
    module: "14",
    title: "四张卡快了三倍，究竟快了什么？",
    english: "Strong Scaling, Throughput and Time to Quality",
    level: "科研",
    minutes: 30,
    prerequisites: ["experiment-design", "gradient-accumulation"],
    summary:
      "让同一个模型分别完成固定 token 的更新与固定每卡工作量的更新，再从耗时、吞吐、卡时和目标质量四种口径审阅结果。",
    goals: [
      "计算强扩展加速比和设备时间",
      "辨认可变全局批次导致的指标变化",
      "设计公平且能推翻结论的对照",
    ],
    sections: [
      {
        depth: "L1",
        title: "先锁定需要完成的工作",
        paragraphs: [
          "固定一次更新的 1200 枚有效 token，包括相同输入、精度与优化器目标。一卡耗 120 ms，四卡耗 40 ms，强扩展加速比为 120/40=3，四卡并行效率为 3/4=75%。这里的一卡与四卡应使用同型号设备和可比较的软件栈。",
          "完成该更新的一卡设备时间为 120 卡·毫秒，四卡为 4×40=160 卡·毫秒。墙钟更短，但消耗了更多设备时间。卡时也不等于能耗，报告能耗还需测功率、测量边界和运行时长。",
        ],
      },
      {
        depth: "L2",
        title: "把每卡工作量固定，会回答另一个问题",
        paragraphs: [
          "若四卡各处理和原来一样多的 token，总量变成 4800，测得耗时 150 ms。一卡吞吐为 1200/0.120=10000 token/s，四卡吞吐为 4800/0.150=32000 token/s，吞吐之比 3.2。此时一次更新处理了四倍样本，不能将其当作同一次 1200-token 更新的时延加速比。",
          "固定总 token 的强扩展对照通常需要调整每卡微批或累积次数，局部 GEMM 形状会受到影响。固定每卡负载的弱扩展则要说明新增的机器是否增加了 global batch，而其他轴如 TP、PP、序列长度如何变化。",
        ],
        table: {
          headings: ["方案", "有效 token/步", "步时", "吞吐"],
          rows: [
            ["一卡", "1200", "120 ms", "10000 token/s"],
            ["四卡，固定全局", "1200", "40 ms", "30000 token/s"],
            ["四卡，固定每卡", "4800", "150 ms", "32000 token/s"],
          ],
        },
      },
      {
        depth: "L3",
        title: "训练质量与系统吞吐的比较各需什么",
        paragraphs: [
          "若研究问题是“哪种系统更快达到验证目标”，在比较前定义验证集、目标阈值、评估间隔与达标规则，记录从起点到达标的墙钟时间、处理 token 和训练配置。更大的 global batch 可能改变达标所需更新数，不能仅用每秒 token 数换算。MLPerf Training 的任务和质量目标提供了一种正式实例。",
          "若研究的是通信优化，优先做同数据、同全局更新、同路由和精度的基线，核对梯度和 loss，重复稳态计时并报告离散程度。若通信区间变短却整步不变，检查是否被另一条路径遮蔽。将吞吐、达标时间和资源成本列在各自明确的分母下，结论才可被复核。",
        ],
      },
    ],
    mentor:
      "听到“快了几倍”，先问两次运行完成了多少等价工作。把这个数写下来，再去除以秒数。",
    exercise: {
      question:
        "同样 1200 个有效 token，八卡耗 30 ms。相对前述单卡的强扩展效率、设备时间及吞吐是多少？",
      answer:
        "加速比为 4，八卡效率为 50%，设备时间为 240 卡·毫秒，吞吐为 40000 token/s。是否更快达到同一验证目标还需训练质量轨迹。",
    },
    references: [
      ref(
        "MLCommons · MLPerf Training 的训练任务与质量目标",
        "https://mlcommons.org/benchmarks/training/",
      ),
      ref(
        "PyTorch Distributed · 桶、通信重叠与扩展评测",
        "https://www.vldb.org/pvldb/vol13/p3005-li.pdf",
      ),
    ],
    check:
      "强扩展加速比 3、效率 75%、四卡设备时间 160 卡·毫秒；放大工作量时吞吐比为 3.2。",
  }),
];
