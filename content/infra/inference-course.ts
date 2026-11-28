import type { Lesson } from "./types.ts";

export const inferenceCourse: Lesson[] = [
  {
    id: "prefill-decode",
    module: "12",
    title: "第一颗 token 和下一颗 token 为什么速度不同",
    english: "Prefill, Decode and Latency",
    summary:
      "跟着四个提示词走过线性层与 KV 缓存，再从逐 token 到达时间找出用户实际等在哪一步。",
    level: "基础",
    minutes: 32,
    prerequisites: ["tensors", "roofline", "kv-cache"],
    goals: [
      "画出产生首 token 与后续 token 的依赖顺序",
      "分开计算矩阵乘的 FLOP 和最低数据搬运量",
      "从客户端时间戳求 TTFT、TPOT 与最大间隔",
    ],
    sections: [
      {
        depth: "L1",
        title: "给模型四个词，它何时能回答？",
        paragraphs: [
          "把提示词的位置记作 1 到 4。它们的编号在请求开始时就已知。一层内可以并行计算四个位置的线性投影，因果掩码保证第 2 个位置只看到前两个位置。穿过所有层后，从位置 4 的 logits 采样出第一个输出。处理整段提示词的这个阶段叫 prefill。",
          "如果还需要第二个输出，就把刚才采出的 token 喂回模型。各层为这个新位置写入 K、V，并用新 query 读取可见历史。第三个输出的输入取决于第二次采样。一个请求内有串行依赖，不同请求当前各自的一步却能组成一个批次。普通自回归模型生成 4 个输出，一般经历 1 次完整 prefill 和 3 次 decode。",
        ],
      },
      {
        depth: "L2",
        title: "算相同的 1024 FLOP，要搬多少字节",
        paragraphs: [
          "只取一个无偏置线性层，输入宽 8，输出宽 16，每元素 2 B。处理 M 行需要读输入 M×8 和权重 8×16，写输出 M×16。假定矩阵乘内部完美复用，输入和权重在本次调用开始时都需从目标内存层级读取，每次调用后不保留权重。按一次乘加 2 FLOP 计。",
          "同一 prompt 的 4 个位置和 4 个请求的各一个 decode 位置，对该线性层都是 M=4。单请求分四步解码则会在这个模型中读四遍权重。真实缓存驻留、KV 读取、量化和内核融合都会改变访存量。",
        ],
        formula: "工作量 = 2 × M × 8 × 16；模型流量 = 2 × (8M + 128 + 16M) B",
        table: {
          headings: ["输入", "FLOP", "流量", "算术强度"],
          rows: [
            ["4 行合算", "1024", "448 B", "2.286 FLOP/B"],
            ["1 行", "256", "304 B", "0.842 FLOP/B"],
            ["1 行分四次", "1024", "1216 B", "0.842 FLOP/B"],
          ],
        },
      },
      {
        depth: "L2",
        title: "从请求提交到最后一个 token",
        paragraphs: [
          "客户端在 0 ms 提交请求，在 40、47、58、64 ms 分别收到四个输出。TTFT 是 40 ms，包含排队、输入处理、首轮计算和传输等可能的开销。后续三个间隔是 7、11、6 ms。对单条请求，TPOT 为这三个间隔的均值 8 ms，端到端时延为 64 ms。只返回一个 token 的请求没有相邻间隔，计算 TPOT 时要单独处理。",
          "流式接口一条消息若包含多个 token，客户端时间戳只能确定整条消息何时可见，无法还原包内 token 各自的采样时刻。服务端采样日志能回答何时生成；若想观察客户端逐 token 可见间隔，需让输出事件逐 token 返回，并检查代理是否再次合并。报告均值时还应注明按请求还是按间隔加权。",
        ],
        formula:
          "TPOT = (最后一个输出的到达时间 − 首个输出的到达时间) / (输出 token 数 − 1)",
      },
      {
        depth: "L3",
        title: "同样的服务端曲线，用户为何等得更久",
        paragraphs: [
          "在固定模型和输出长度下，分别改变提示长度与到达率。每条请求打点为提交、入队、开始 prefill、首输出、后续输出及完成。若 TTFT 增长而服务端 prefill 时长稳定，先看队列等待。若单请求 TPOT 随上下文增长，检查注意力读取的 KV 字节和真实 HBM 计数器。",
          "对普通全注意力，长度 P 的因果 prefill 有 P(P+1)/2 个逻辑 query–key 对。已有 P 个缓存位置时，单个新 query 要与 P+1 个位置比较。前面的 448 B 只描述线性层，无法概括整个模型的瓶颈。用 profiler 分别检查线性层、注意力、同步和主机调度。",
        ],
      },
    ],
    mentor:
      "看到首 token 慢，先把客户端 TTFT 拆成排队与执行。看到 decode 慢，再问每步有多少请求分摊读权重的代价。",
    exercise: {
      question:
        "另一个请求在第 30 ms 才进入服务端计算，首 token 仍在第 40 ms 到达。把排队缩短 10 ms 且别的阶段不动，TTFT 和 TPOT 各如何变化？",
      answer:
        "首 token 提前至 30 ms，后续三个输出也整体提前 10 ms。TTFT 从 40 降到 30 ms，相邻间隔仍是 7、11、6 ms，TPOT 仍是 8 ms。",
    },
    references: [
      {
        title: "Pope 等 · Efficiently Scaling Transformer Inference",
        url: "https://arxiv.org/abs/2211.05102",
      },
      {
        title: "NVIDIA NIM · 客户端推理指标定义",
        url: "https://docs.nvidia.com/nim/benchmarking/llm/metrics",
      },
    ],
    lab: {
      file: "prefill-decode.py",
      environment: "Python 3.8+，CPU，标准库",
      command: "python3 prefill-decode.py\npython3 prefill-decode.py --rows 8",
      check:
        "默认算出 448 B 与 1216 B、TTFT 40 ms、TPOT 8 ms。八行合算为 640 B，八次独立调用为 2432 B。脚本检查单输出、时间相等和非法时间顺序。",
      benchmark: "演示中的时间戳与流量均为例题输入或模型计算，未采集设备性能。",
      status: "CPU 计算与边界断言已运行",
    },
    updated: "2026-11-28",
    version: "1.0",
    quality: { reviewed: true, sources: true, code: true, benchmark: false },
  },
  {
    id: "continuous-batching",
    module: "12",
    title: "逐轮装批，谁能先拿到下一个 token",
    english: "Continuous Batching and Queueing",
    summary:
      "把两个错峰到达的请求在纸上排四轮，分别跟踪每轮可算的 token 与跨轮占用的 KV 行。",
    level: "进阶",
    minutes: 38,
    prerequisites: ["prefill-decode"],
    goals: [
      "区分队列、活动请求、每轮计算预算和 KV 预留",
      "复算分块 prefill 时的首输出轮次",
      "识别同一种排队症状背后的不同限制",
    ],
    sections: [
      {
        depth: "L1",
        title: "取餐号相邻的两个请求",
        paragraphs: [
          "A 在第 0 轮到达，提示长 2，要 4 个输出。B 在第 1 轮到达，提示长 4，要 2 个输出。每轮最多算 4 个输入位置。若批次从开始到结束都不换成员，B 必须等 A 生成完毕。Orca 把调度粒度降到一次迭代，请求能在服务期间进出批次。",
          "本例先给每个正在生成的请求一个 decode 位置，再把剩余位置按到达顺序给提示词。同一轮中刚拿到首 token 的请求要到下一轮才能继续解码。把提示词分段时，各段接着读同一个请求的 KV。最后一段完成后才产生首输出。",
        ],
      },
      {
        depth: "L2",
        title: "一张表同时记算力与缓存",
        paragraphs: [
          "为避免中途无处写 KV，教学调度器在准入时为整条请求预留上界。提示 P、输出 O 的需要 P+O−1 行，最终输出无需再作为输入。A 与 B 各预留 5 行，总容量为 10。P 表示处理提示词位置，D 表示解码一个位置。表中 KV 已写数在本轮释放前取值。",
        ],
        table: {
          headings: ["轮次", "工作", "预算已用 / 4", "KV 已写 / 预留", "新输出"],
          rows: [
            ["0", "A P2", "2", "2 / 5", "A1"],
            ["1", "A D1，B P3", "4", "6 / 10", "A2"],
            ["2", "A D1，B P1", "2", "8 / 10", "A3、B1"],
            ["3", "A D1，B D1", "2", "10 / 10", "A4、B2，均完成"],
          ],
        },
      },
      {
        depth: "L2",
        title: "为什么还有三个位置，B 却一个都算不了",
        paragraphs: [
          "整段调度要求 B 的四个位置一次放进批次。第 1 到 3 轮各有一个 A 的 decode，只剩三个位置，B 虽已准入也无法开始。第 4 轮才收到 B1，第 5 轮收到 B2。允许分块后，B 从第 1 轮起先做能做的部分。",
          "把 KV 容量从 10 降到 9，继续允许分块。A 占着 5 行预留，B 需要另外 5 行，只能等 A 结束，第 4 轮才开始。这次阻塞发生在准入阶段。实际引擎可能按页增量申请、抢占和重算，排查时应同时看排队请求、可用页与每轮已调度 token。",
        ],
      },
      {
        depth: "L3",
        title: "轮数缩短，墙钟能缩短多少",
        paragraphs: [
          "混合批次中的 3 个 prefill 位置与 1 个 decode 位置可能让一轮的耗时增加。要检验分块是否改善服务，重放同一组到达时间和长度，固定硬件、模型及采样配置，分别记录每轮时长、队列等待、TTFT、相邻输出间隔与完成吞吐。按短提示和长提示分别画尾部分布。",
          "若高负载下每轮都被 decode 填满，严格优先策略会让新提示长期等待。反之，过大的 prefill 块会拉长已有请求的输出间隔。可比较不同块大小和最小 prefill 配额，观察超过服务时限的请求比例。Sarathi-Serve 提供了围绕分块与混合执行的实机设计，脚本只验证调度顺序。",
        ],
      },
    ],
    mentor:
      "第 1 轮 B 没有输出可能是正常分块、等待四个计算位置，也可能连 KV 都没申请到。分别查它是否准入、是否已处理过提示词。",
    exercise: {
      question: "若每轮 token 预算为 3，容量仍为 10，整段与分块策略分别会发生什么？",
      answer:
        "B 的提示长 4，不能放进任何一个预算为 3 的整段批次，脚本直接报告不可调度。允许分块时第 1、2 轮各处理两个 B 的提示位置，B1 仍在第 2 轮产生。",
    },
    references: [
      {
        title: "Orca · OSDI 2022",
        url: "https://www.usenix.org/conference/osdi22/presentation/yu",
      },
      {
        title: "Sarathi-Serve · OSDI 2024",
        url: "https://www.usenix.org/conference/osdi24/presentation/agrawal",
      },
    ],
    lab: {
      file: "continuous-batching.py",
      environment: "Python 3.8+，CPU，标准库",
      command:
        "python3 continuous-batching.py\npython3 continuous-batching.py --whole-prompt\npython3 continuous-batching.py --capacity 9",
      check:
        "B 默认第 2 轮首输出、第 3 轮完成。整段处理和容量 9 都在第 4、5 轮返回。断言逐轮核对已写 KV、预留和 token 预算。",
      benchmark: "轮次只表示调度迭代，脚本不估计每轮毫秒数。",
      status: "三种调度路径已在 CPU 重放",
    },
    updated: "2026-11-28",
    version: "1.0",
    quality: { reviewed: true, sources: true, code: true, benchmark: false },
  },
  {
    id: "quantized-linear",
    module: "12",
    title: "四位权重怎样还原一个线性层的输出",
    english: "Groupwise Weight Quantization",
    summary: "从四个浮点数开始，手算整数码与零点，读回五字节权重并量出一次点积的偏差。",
    level: "进阶",
    minutes: 38,
    prerequisites: ["tensors", "prefill-decode"],
    goals: [
      "手算一组权重的尺度、零点和整数码",
      "从真实字节拆出低四位和高四位",
      "把权重误差传播到点积，并计入每组元数据",
    ],
    sections: [
      {
        depth: "L1",
        title: "为何还需要一把尺",
        paragraphs: [
          "四位无符号整数只有 0 到 15 共 16 个刻度。让同一组权重共用一个刻度间距 s 和表示实数零的整数 z，码 q 还原为 s(q−z)。按输出行沿输入维度切组，可以让不同范围的权重用不同的尺。输入、累加器和输出的精度依然可以单独选择。",
          "看一行权重 [−1, −0.1, 1.05, 2.75]。最小到最大差 3.75，分 15 个间隔，s=0.25。实数零对应整数 4。−1 对应码 0，2.75 对应码 15。−0.1 与 1.05 分别舍入到码 4 和 8。",
        ],
      },
      {
        depth: "L2",
        title: "从 00 34 04 40 f8 读回权重",
        paragraphs: [
          "本课的文件格式先存小端 FP16 尺度 00 34，再用一个字节 04 存零点，每两个码合成一字节，偶数位置占低四位。40 拆成 0 和 4，f8 拆成 8 和 15。解码得到 [−1,0,1,2.75]。这是教学格式，部署时要核对内核实际支持的布局和元数据类型。",
          "令输入为 [1,2,−1,0.5]。全精度点积为 −0.875，读回的权重点积为 −0.625。第二个权重增大 0.1 被输入 2 放大成 0.2，第三个权重减小 0.05 乘以 −1 贡献 0.05，总输出偏移为 0.25。衡量同一层的输出误差还需要考虑输入激活分布。",
        ],
        formula: "q = clamp(round(w/s) + z, 0, 15)；输出误差 = Σᵢ xᵢ(ŵᵢ − wᵢ)",
      },
      {
        depth: "L2",
        title: "元数据为何会吃掉压缩收益",
        paragraphs: [
          "四个码只用 2 B，加尺度 2 B 和零点 1 B，一组共 5 B。原 FP16 行需 8 B，压缩比 1.6。换成 4096×4096 的矩阵，每行 32 个满的 128 元素组。每组占 64+3=67 B，共 8,781,824 B，原 FP16 为 33,554,432 B，压缩比约 3.82。",
          "奇数长度组最后一个字节有半个空位。实际文件可能还有矩阵描述符、对齐填充及采用其他精度的层，运行时还会占用激活、临时缓冲与 KV。按独立组取整，再乘行数，才得到这个打包格式的载荷。",
        ],
        formula: "每行载荷 = Σ组 [3 + ceil(该组权重数 / 2)] B",
      },
      {
        depth: "L3",
        title: "何时减小组能改善输出",
        paragraphs: [
          "把四个权重拆成两组，脚本用实际存入的 FP16 尺度编码，示例点积绝对误差降至约 0.116333，每行却回到 8 B。若组内有极大离群值，缩小分组有机会让其他位置获得更细刻度。若多个位置误差在原点积中恰好抵消，减小单个权重误差也未必减小单个输出的绝对误差。",
          "教学量化把零纳入每组范围，全零组约定 s=1、z=0。舍入到最近整数，恰好半整数时取偶数。若组内的尺度无法存成有限正 FP16，脚本报告该组超出格式范围。要评估真实模型，可在独立评测数据上记录层输出相对误差、困惑度与任务质量，再测不同批量和序列长度的延迟。GPTQ 还用校准激活估计二阶信息并补偿误差，可以对照它的目标与这里的逐组舍入。",
        ],
      },
    ],
    mentor:
      "先从打包数据恢复浮点点积，再谈性能。漏算零点、把两个半字节次序读反，都有可能生成表面上看似合理的数。",
    exercise: {
      question:
        "每组 3 个权重，一行 5 个权重采用本课格式，要多少字节？直接按 5×0.5 向上取整会漏什么？",
      answer:
        "两组分别有 3 个和 2 个权重，载荷为 (3+2)+(3+1)=9 B。其中 6 B 用于两个尺度和两个零点。第一组的第 4 个半字节为空。",
    },
    references: [
      {
        title: "ONNX QuantizeLinear · 饱和、舍入与分组语义",
        url: "https://onnx.ai/onnx/operators/onnx__QuantizeLinear.html",
      },
      { title: "Frantar 等 · GPTQ", url: "https://arxiv.org/abs/2210.17323" },
    ],
    lab: {
      file: "quantized-linear.py",
      environment: "Python 3.8+，CPU，标准库 struct",
      command: "python3 quantized-linear.py\npython3 quantized-linear.py --group 2",
      check:
        "默认字节流 00340440f8，点积从 −0.875 变为 −0.625。断言检查全零组、非对称范围、奇数组尾、矩阵总字节数。",
      benchmark: "脚本用 CPU 解包核对数值，未运行 GPU 低位 GEMM 或测量模型速度。",
      status: "CPU 字节流往返与误差断言已运行",
    },
    updated: "2026-11-28",
    version: "1.0",
    quality: { reviewed: true, sources: true, code: true, benchmark: false },
  },
  {
    id: "speculative-decoding",
    module: "12",
    title: "草稿模型猜错后应当采哪一个词",
    english: "Exact Speculative Decoding",
    summary:
      "用三词词表推导接受率与补偿分布，再枚举所有三词输出，检验生成分布与速度收益的不同条件。",
    level: "科研",
    minutes: 45,
    prerequisites: ["prefill-decode"],
    goals: [
      "写出每个草稿 token 的接受概率",
      "解释首次拒绝、补偿采样和额外 token",
      "从草拟与验证耗时判断何时可能变慢",
    ],
    sections: [
      {
        depth: "L1",
        title: "先写三词草稿，再批量校对",
        paragraphs: [
          "小模型按顺序猜出三个 token。大模型把它们接到同一前缀后，一次前向可获得多个位置的条件分布，因为这些输入已经给定。按从左到右的顺序验证，遇到第一次拒绝就丢弃此处及以后的草稿，并用校正分布采一个词结束本轮。后面的草稿是沿着错误前缀写的。",
          "若三词都接受，大模型还计算了第三词之后的位置，可从目标分布再采一个奖励 token。一次验证可能交付 1 到 4 个 token。实际遇到 EOS 或输出预算耗尽应停止，后面期望值的例题假设这两件事都不发生。",
        ],
      },
      {
        depth: "L2",
        title: "接受的质量加上补回的质量",
        paragraphs: [
          "固定某个已确认前缀，把目标模型记为 p，草稿模型记为 q。若草稿提出 i，以 min(1,pᵢ/qᵢ) 的概率接受，因此通过该分支得到 i 的总概率是 min(pᵢ,qᵢ)。qᵢ=0 时草稿不会提出 i，无须除零。拒绝后，在目标质量尚未补够的词之间按比例分配。",
          "本例接受分支共承担 2/3 的概率，剩余 1/3 全属于 C。假如拒绝后直接从 p 重抽，A 的质量会变成 1/4+(1/3)(1/4)=1/3，已高于目标。使用归一化残差后，C 的质量变成 1/6+1/3=1/2，整行恰好恢复 p。p=q 时没有拒绝分支。",
        ],
        table: {
          headings: ["词", "目标 p", "草稿 q", "提出后接受率", "未补质量"],
          rows: [
            ["A", "1/4", "1/2", "1/2", "0"],
            ["B", "1/4", "1/3", "3/4", "0"],
            ["C", "1/2", "1/6", "1", "1/3"],
          ],
        },
        formula: "残差采样概率 rᵢ = max(pᵢ−qᵢ,0) / Σⱼ max(pⱼ−qⱼ,0)（发生拒绝时）",
      },
      {
        depth: "L2",
        title: "把单词的等式推广到连续三个输出",
        paragraphs: [
          "若每个可达前缀的下一个 token 都服从相应的目标分布，则整条序列的联合概率等于沿途条件概率的乘积。实验让当前词决定下一步三词的概率排列，用分数枚举全部 27 个三词序列。它分别累加接受并继续验证、拒绝并开启新轮、全接受后奖励这三类路径，对照目标模型逐词采样的精确联合分布。",
          "实际推理时计算 p 和 q 应匹配真正用于采样的分布，包括温度、截断与重归一化。若只比较两个模型的 argmax，会改成另一种生成规则。实现还要在拒绝时回退多余 KV，在已确认前缀上继续。",
        ],
      },
      {
        depth: "L3",
        title: "准确但慢，何时发生",
        paragraphs: [
          "单步目标解码记为 1，单步草拟耗时 c，一轮整块验证耗时 v。若每个已通过前缀的下一草稿都以 α 被接受，一轮期望产出为 1+α+⋯+αᵞ。另设一组用于成本估计的假想参数 γ=3、α=0.8、c=0.1、v=1.2，可得 2.952 个 token 和 1.5 个时间单位，模型速度比 1.968。这里 α=0.8 与三词分布例题相互独立。速度比针对足够长的生成，末尾截断和提前 EOS 会减少某些轮次的产出。",
          "将 c 改为 0.75，耗时变 3.45，速度比降至 0.856。要在真实工作负载判断，记录各草稿位置的条件接受率、草拟与验证耗时、回退成本、两套模型的内存，以及并发带来的额外等待。在有长短混合请求的服务中还要比较相同到达率下的 TTFT 与尾延迟。",
        ],
        formula: "模型速度比 = (1 + α + ⋯ + αᵞ) / (v + γc)",
      },
    ],
    mentor:
      "证明分布时看每个前缀上的概率质量。判断是否快时看实际墙钟。一条满足正确性等式的实现，仍然可能花更多时间生成同一段输出。",
    exercise: {
      question:
        "同一前缀上目标只给 C，草稿永远猜 A。一次验证实际交付几个词？算法还能复现目标分布吗？",
      answer:
        "A 的接受率为零，第一次就拒绝。残差全部在 C，只返回一个 C，后续草稿丢弃。目标分布得到保留，但额外的草拟工作没有换来多词进展。",
    },
    references: [
      {
        title: "Leviathan 等 · ICML 2023 论文与算法 1",
        url: "https://proceedings.mlr.press/v202/leviathan23a.html",
      },
    ],
    papers: ["speculative"],
    lab: {
      file: "speculative-decoding.py",
      environment: "Python 3.8+，CPU，标准库 Fraction",
      command:
        "python3 speculative-decoding.py\npython3 speculative-decoding.py --draft-cost 3/4",
      check:
        "接受质量 2/3，条件残差全给 C，27 个序列的联合概率逐项相等。默认模型速度比 1.968，调高草拟成本后为 0.856。",
      benchmark:
        "概率相等经过精确枚举。速度比来自合成成本模型，未加载草稿模型或目标模型。",
      status: "CPU 精确联合分布与边界断言已运行",
    },
    updated: "2026-11-28",
    version: "1.0",
    quality: { reviewed: true, sources: true, code: true, benchmark: false },
  },
];
