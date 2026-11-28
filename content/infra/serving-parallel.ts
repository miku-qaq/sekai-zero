import type { Lesson } from "./types.ts";

const scale = {
  title: "vLLM 0.10.2 · Parallelism and Scaling",
  url: "https://docs.vllm.ai/en/v0.10.2/serving/parallelism_scaling.html",
};
const dp = {
  title: "vLLM 0.10.2 · Data Parallel Deployment",
  url: "https://docs.vllm.ai/en/v0.10.2/serving/data_parallel_deployment.html",
};
const metadata = {
  module: "12",
  updated: "2026-11-28",
  version: "1.0",
  quality: { reviewed: true, sources: true, code: false, benchmark: false },
};
export const servingParallel: Lesson[] = [
  {
    ...metadata,
    id: "inference-tp",
    title: "一层放两张卡，生成一个词要交换什么？",
    english: "Tensor-parallel inference and sharded logits",
    level: "进阶",
    minutes: 25,
    prerequisites: ["parallel-strategies", "decoder-block"],
    summary:
      "从两个分片的矩阵乘与局部词表最大值，推导 TP 解码中不可省略的两次协作示例。",
    goals: ["从张量轴决定何时合并部分和", "区分词表切分时的贪心与概率采样"],
    sections: [
      {
        depth: "L1",
        title: "先证明两张卡算的是同一个线性层",
        paragraphs: [
          "线性层的输入 x=(2,3)，W 两行分别为 (1,4)、(5,2)。把输入特征沿行切给两个 rank，rank 0 得 (2,8)，rank 1 得 (15,6)。相加得到完整输出 (17,14)。若各卡先加同一个偏置再求和，偏置会加两遍；须将偏置放到合并之后或使用等价的单次处理。",
        ],
      },
      {
        depth: "L2",
        title: "每个词的延迟预算都要付启动代价",
        paragraphs: [
          "一个请求逐词生成要反复经过各层。并行让每卡局部矩阵变小，也在需要完整输出的位置引入集合通信。批量很小时，同步启动成本即使在消息很小的情况下也会重复出现。估算时按模型的实际计算图统计每层合并次数，并区分节点内与节点间链路。",
          "以 8 条活跃请求、宽度 4096、BF16 为例，一份整步单层隐藏输出为 8×4096×2＝65,536 字节。它是一个张量的载荷；链路实际传多少还依赖 collective 算法与 TP 大小。",
        ],
      },
      {
        depth: "L3",
        title: "词表切分后，局部冠军如何成为全局冠军？",
        paragraphs: [
          "rank 0 持有词 0、1，logits 为 [2,4]；rank 1 持有词 2、3，logits 为 [5,1]。贪心只需比较两份局部最大值及全局 ID，得到词 2。遇到相同最大值要使用一致的 tie-break 规则。若要按 softmax 精确采样，还需知道跨分片归一化质量及相应抽样步骤。",
          "拿单卡同一批输入作基准，先核对最后一层 logits 或候选排序。再固定输入长度、输出长度与并发，测 TTFT 与逐词间隔，判断缩小局部权重带来的收益能否盖过每层通信。",
        ],
      },
    ],
    mentor: "把“每卡更省显存”和“用户更早读到下个词”分别写在两栏，各找一项证据。",
    exercise: {
      question:
        "若前述矩阵乘偏置为 (1,−1)，两个 rank 都先加偏置再合并会得到什么？正确值呢？",
      answer: "错误结果为 (19,12)，正确结果为 (18,13)。合并前的两份只是部分和。",
    },
    references: [
      scale,
      {
        title: "Shoeybi 等 · Megatron-LM，张量切分",
        url: "https://arxiv.org/abs/1909.08053",
      },
    ],
  },
  {
    ...metadata,
    id: "inference-pipeline",
    title: "两段流水为什么能多服务请求，却未必让一个词更快？",
    english: "Pipeline-parallel serving and autoregressive dependencies",
    level: "进阶",
    minutes: 22,
    prerequisites: ["prefill-decode", "pipeline"],
    summary: "画出四批请求穿过两个推理阶段的甘特图，找出单请求到底在哪里等待。",
    goals: ["分别计算一批与持续输入的完成时间", "识别自回归反馈给流水调度增加的依赖"],
    quality: { ...metadata.quality, code: true },
    sections: [
      {
        depth: "L1",
        title: "两个阶段，一批请求",
        paragraphs: [
          "把相邻层分给两个阶段，一份微批在第一段用 3 ms、第二段用 5 ms，不考虑传输，最终要到 8 ms 才出结果。把两段放在不同设备上，并没有移除该微批在两段间的先后关系。将同一个请求的下一个 token 当作独立微批，会漏掉它对前一次采样结果的依赖。",
        ],
      },
      {
        depth: "L2",
        title: "填满流水需要彼此独立的工作",
        paragraphs: [
          "若有四个彼此独立、同样大小的工作单元，第一段完成于 3、6、9、12 ms。第二段依次在 8、13、18、23 ms 完成，稳态间隔 5 ms。若两段耗时较长的是第一段，后面同样会出现气泡。",
        ],
        formula: "T(m) = t₁ + t₂ + (m−1) × max(t₁,t₂)",
        table: {
          headings: ["工作单元", "第一段区间（ms）", "第二段区间（ms）"],
          rows: [
            ["A", "0～3", "3～8"],
            ["B", "3～6", "8～13"],
            ["C", "6～9", "13～18"],
            ["D", "9～12", "18～23"],
          ],
        },
      },
      {
        depth: "L3",
        title: "搬到真实服务要把哪些成本放回来？",
        paragraphs: [
          "阶段间要发送隐藏张量，后端还需要把采样 token 或元数据返回调度端。prefill 与 decode 的计算形状不同，按层数平分的两个阶段可能只在其中一种负载上平衡。建议先用 microbatch 的实际形状记录每段耗时，再向模型增加链接传输与排队事件。",
          "脚本用两个资源的可用时刻仿真四份独立输入。可以把时长调成 (4,4)，检查四个独立任务的完成时间；然后尝试给同一请求的两轮间增加反馈边，观察并发请求数为什么影响空闲时间。",
        ],
      },
    ],
    mentor:
      "先在时间线上找到一个请求的返回边。没有其他已就绪的请求时，流水无法凭空填满。",
    exercise: {
      question: "两段调整为各用 4 ms，四个独立微批总耗时是多少？单微批延迟改善了吗？",
      answer: "四份耗时 4+4+3×4＝20 ms，单份仍要 8 ms。收益来自稳态阶段更均衡。",
    },
    references: [scale],
    lab: {
      file: "serving-plan.py",
      environment: "Python 3.9+ 标准库",
      command: "python3 serving-plan.py",
      check: "四份独立输入在两段上用时 23；同时核对页数、进程组和阶段边界张量。",
      benchmark: "脚本根据给定时长排程；没有采集设备时延。",
      status: "已运行两段排程与单位检查",
    },
  },
  {
    ...metadata,
    id: "replica-expert-serving",
    title: "请求该送哪个副本，token 又该送哪个专家？",
    english: "Request replicas, expert routing and cache affinity",
    level: "进阶",
    minutes: 23,
    prerequisites: ["moe-routing", "continuous-batching"],
    summary: "沿一个请求追踪两次不同粒度的分流，并用给定路由矩阵计算跨 rank 的载荷。",
    goals: ["分清请求级负载均衡与模型的 token 级路由", "从路由矩阵推导通信和最忙专家"],
    sections: [
      {
        depth: "L1",
        title: "让请求留在一个副本上有什么好处？",
        paragraphs: [
          "两份完整的模型副本可以各自接不同请求。请求 A 已在副本 0 生成了 30 个 token，它的历史 KV 也在那里。把下一步送到副本 1，需要迁移或重建这份状态。入口分发器比较队列长度时，还要知道每条请求的缓存归属和剩余工作。",
        ],
      },
      {
        depth: "L2",
        title: "一层 MoE 里面还有第二次分流",
        paragraphs: [
          "现在看一个分成两组专家的执行组。rank 0 的四个 token 有三个去本地、一个去远端；rank 1 的四个 token 有两个去 rank 0、两个去本地。按源×目的记录 [[3,1],[2,2]]。跨 rank 的路由副本数为 1+2＝3，两个目的 rank 实际接到 5 和 3 份工作。",
          "每个隐藏向量若宽 1024、BF16，则 3 份跨 rank dispatch 净载荷为 6 KiB。若 combine 原路返回同样宽度，再加 6 KiB。尚未计算 token 索引、padding、top-k 多副本和底层协议。副本间入站请求数平衡，并不保证每一层专家都均匀。",
        ],
      },
      {
        depth: "L3",
        title: "让两个调度器各看它真正控制的指标",
        paragraphs: [
          "入口可以测每个副本的排队、首词延迟与缓存命中。模型内部可以测每层的路由计数、各 rank 收发量和最慢专家完成时间。入口无法随意更改训练好的路由函数来平均工作量；若要验证专家冗余，应连同其内存、权重同步策略和输出等价一起审查。",
          "vLLM 的数据并行和专家并行配置会决定 dense 层、MoE 层用哪些组。读具体版本的部署文档时，画出每个 rank 的权重和通信组，再将日志同这张图核对。",
        ],
      },
    ],
    mentor:
      "报告里若只有“负载均衡率”，先补上计数对象。一个请求、一份路由 token 和一次专家调用的含义不同。",
    exercise: {
      question:
        "若 rank 1 又有一个原去本地的 token 改去 rank 0，远端 dispatch 的净载荷多多少？最忙 rank 多收几份？",
      answer:
        "改变后的第二行为 [3,1]。增加一次远端发送，即 2 KiB。rank 0 的输入从 5 份变为 6 份。",
    },
    references: [
      dp,
      {
        title: "Fedus 等 · Switch Transformers",
        url: "https://jmlr.org/papers/v23/21-0998.html",
      },
    ],
  },
  {
    ...metadata,
    id: "multinode-serving",
    title: "在两台机器上摆四个 rank：哪种通信会越过网线？",
    english: "Multi-node inference topology and stage boundaries",
    level: "进阶",
    minutes: 25,
    prerequisites: ["inference-tp", "inference-pipeline", "collective-cost"],
    summary:
      "手画 TP=2、PP=2 的通信组，用一份隐藏张量估算跨节点数据，逐层验证部署拓扑。",
    goals: ["区分逻辑 rank、物理设备与节点", "定位节点内 TP、跨节点 PP 的数据边界"],
    sections: [
      {
        depth: "L1",
        title: "先用笔给四张卡编号",
        paragraphs: [
          "节点 A 有 rank 0、1，节点 B 有 rank 2、3。令 TP=2、PP=2，第一段用 (0,1)，第二段用 (2,3)。在两个阶段保持相同分片编号的安排下，跨段对应关系为 (0,2) 和 (1,3)。这一映射使经常发生的层内协作留在本机，阶段边界跨节点。",
        ],
      },
      {
        depth: "L2",
        title: "别把一个张量和所有链路的总流量混起来",
        paragraphs: [
          "八个 decode 位置、隐藏宽 4096、BF16 时，一个完整激活是 64 KiB。假设协议将它沿 hidden 均分并由两个发送者各发一份，每条对应链路传 32 KiB，全体共 64 KiB。如果实现发送完整的复制张量或者只由 stage leader 完成传输，收发分布会不同。",
          "仅以 10 GB/s 的有效单向带宽估算，64 KiB 的串行传输下界约 6.55 微秒，还未算启动、同步和排队。如果一台机器的两个进程共享同一网卡，不能把同一份设备带宽给每个进程各算一次。",
        ],
      },
      {
        depth: "L3",
        title: "用小输入验证布局，再调并发",
        paragraphs: [
          "先保存版本、进程数、rank 到主机和设备的映射。在已就绪的两节点 Ray 集群里，可从 head 运行 vllm serve $MODEL_DIR --distributed-executor-backend ray --tensor-parallel-size 2 --pipeline-parallel-size 2 --host 127.0.0.1。每台机器须能按同一路径读取模型并有匹配环境。启动后从日志核对 TP 和 PP 大小，送入固定 prompt，确认结果长度与终止标志。然后逐步增加请求数，分别记录阶段计时、通信和最慢请求。校验只看四个进程都活着，无法发现排名交错造成的额外跨机集合通信。",
          "若两个节点 GPU 容量或互联不同，比较单节点、小模型和分阶段配置时应保持请求轨迹相同。模型装得下才有该组单节点对照；实在装不下时，应明确哪些结果只能说明容纳能力。",
        ],
      },
    ],
    mentor: "看集群图时把跨机线画成粗线，再数每 token 要经过几次。",
    exercise: {
      question: "若第一阶段改成 (0,2)，第二阶段改成 (1,3)，硬件位置不变，会发生什么？",
      answer:
        "同一 TP 组分散到两台主机，可能让频繁的层内 collective 跨机；对应 PP 边 (0,1)、(2,3) 则落回各本机。比较应计入通信频次和每次载荷。",
    },
    references: [scale],
  },
  {
    ...metadata,
    id: "deployment-rehearsal",
    title: "一次可复核的 vLLM 服务试运行",
    english: "Serving rehearsal, request semantics and capacity checks",
    level: "进阶",
    minutes: 24,
    prerequisites: ["prefill-decode", "kv-cache"],
    summary:
      "从固定模型和 API 请求走到并发与显存边界，为实际部署保留可比的输入和原始输出。",
    goals: ["复现一次绑定到本机的服务请求", "分别核验模型载入、请求语义和缓存容量"],
    sections: [
      {
        depth: "L1",
        title: "先约定模型、版本和成功条件",
        paragraphs: [
          "选一份已获得使用权、能在设备上装入的本地生成模型，把权重与 tokenizer 固定到同一修订。以下命令按 vLLM 0.10.2 的服务接口编写，环境变量 MODEL_DIR 指向已备好的模型目录。先用短请求验证模型能返回合法的文本和 token 计数，再考虑大并发。",
        ],
        code: {
          language: "bash",
          source:
            'vllm serve "$MODEL_DIR" --served-model-name lab --host 127.0.0.1 --port 8000 --max-model-len 1024',
        },
      },
      {
        depth: "L2",
        title: "把第一条请求固定下来",
        paragraphs: [
          "在第二个终端查看 /v1/models，确认服务回报模型名 lab。使用文本 completions 来绕开聊天模板的附加差异，固定温度和最大输出长度。检查 HTTP 状态、choices、finish_reason 和 usage。max_tokens 是上限，提前命中 EOS 时允许返回更短文本。",
        ],
        code: {
          language: "bash",
          source: `curl --fail-with-body -sS http://127.0.0.1:8000/v1/models
curl --fail-with-body -sS http://127.0.0.1:8000/v1/completions \\
  -H 'Content-Type: application/json' \\
  -d '{"model":"lab","prompt":"A prime number is","temperature":0,"max_tokens":8}'`,
        },
      },
      {
        depth: "L3",
        title: "超容量的请求要在哪一层被发现？",
        paragraphs: [
          "假设每个缓存块 4 个位置，三个互不共享前缀的请求各需要 5、8、9 个位置，要分配 2+2+3=7 块，共占 28 个槽位，只有 22 个有效。将这张容量账本与引擎记录的空闲块数比较时，还要排除预留的块、共享的前缀和不同层的布局。",
          "试验顺序可以是单请求、若干并发短请求、长短混合到达。保存输入文件、启动参数与逐请求时间戳，区分加载失败、输入超过上下文、成功入队后等待过长。此课的命令需要匹配的模型与运行设备；页面中的容量算例可由流水线课程的 CPU 实验独立复算。",
        ],
      },
    ],
    mentor:
      "留下一条别人能重放的请求，再报告服务跑通。模型名、prompt、输出上限和终止原因都是证据的一部分。",
    exercise: {
      question:
        "一条请求的 prompt 已有 1000 token，服务上限 1024，尚未考虑模板新增 token。希望最多再生成 40 个，怎样安排对照？",
      answer:
        "1000+40 超过 1024。先固定分词结果与实际模板，设置不超出剩余的输出预算（本例最多 24），或缩短 prompt。记录服务对超限请求的实际反馈，再比较合法请求的延迟。",
    },
    references: [
      {
        title: "vLLM 0.10.2 · Quickstart 与 OpenAI-compatible server",
        url: "https://docs.vllm.ai/en/v0.10.2/getting_started/quickstart.html",
      },
      {
        title: "vLLM 0.10.2 · serve 命令参数",
        url: "https://docs.vllm.ai/en/v0.10.2/cli/serve.html",
      },
      {
        title: "vLLM 0.10.2 · Completions API",
        url: "https://docs.vllm.ai/en/v0.10.2/serving/openai_compatible_server.html",
      },
      scale,
    ],
  },
  {
    ...metadata,
    id: "serving-ablation",
    title: "把 vLLM 的加速选项拆开测：量化与投机",
    english: "Controlled vLLM quantization and speculative decoding experiments",
    level: "科研",
    minutes: 32,
    prerequisites: ["deployment-rehearsal", "quantized-linear", "speculative-decoding"],
    summary:
      "为同一模型家族写三组可重放配置，用有效输出、质量和延迟判断加速选项是否值得开启。",
    goals: [
      "为权重量化与草稿验证各选一个能回答问题的基线",
      "区分字节节省、目标分布变化和服务速度变化",
    ],
    sections: [
      {
        depth: "L1",
        title: "两个开关同时打开，结论会模糊",
        paragraphs: [
          "假设你既换了 AWQ 权重，又开启了 n-gram 草稿，随后发现生成更快。想知道哪项改动起作用，先建 A：原精度，关闭草稿；B：匹配的 AWQ 权重，关闭草稿；C：原精度，开启草稿。只有当三组分别跑完，才加第四组观察组合效果。",
          "模型修订、tokenizer、输入、种子、输出上限和请求到达轨迹要一致。AWQ 需要另有可兼容的已量化权重；只给原精度模型的路径加上方法名，无法构造同一个量化对照。",
        ],
      },
      {
        depth: "L2",
        title: "在独立进程运行每种配置",
        paragraphs: [
          "下面脚本对应 vLLM 0.10.2 的离线接口，MODEL_DIR 与 AWQ_DIR 指向相同基础修订的本地模型。分别设置 CASE=base、CASE=awq、CASE=ngram 运行，使每次只初始化一个引擎。先用短 prompt 完成功能测试，再换成固定文件中的长短混合输入。",
        ],
        code: {
          language: "Python",
          source:
            'import os\nfrom vllm import LLM, SamplingParams\ncase = os.environ["CASE"]\nassert case in {"base","awq","ngram"}\nmodel = os.environ["AWQ_DIR" if case == "awq" else "MODEL_DIR"]\nopts = {"quantization":"awq"} if case == "awq" else {}\nif case == "ngram":\n    opts["speculative_config"] = {"method":"ngram","num_speculative_tokens":3,"prompt_lookup_max":4}\nengine = LLM(model=model, max_model_len=1024, **opts)\nparams = SamplingParams(temperature=0, max_tokens=16)\nfor item in engine.generate(["red blue red blue red blue"], params):\n    print(item.outputs[0].token_ids, item.outputs[0].finish_reason)',
        },
      },
      {
        depth: "L3",
        title: "算清收益发生在哪个分母上",
        paragraphs: [
          "设普通目标每步耗时 8 ms 出一词；一次提议加验证共 15 ms，平均交付 2.5 个有效输出词，折合 6 ms/词，理想速度比为 8/6≈1.33。如果换一批请求后每轮仅交付 1.5 个词，就变为 10 ms/词。接受率、每轮新增词数和并发度都应记录。此处时长是算例。",
          "服务评测单独记录首词、逐词与有效吞吐，保留提前 EOS、超时和错误数。AWQ 还需和基线在固定验证集比较 NLL 或任务成绩。保分布的投机方法与原目标共享理论分布，也不能据一次随机生成正文不同就断言其实现有错。对极低概率的差异还需考虑设备数值与并列处理。",
        ],
      },
    ],
    mentor:
      "试验日志里把“实际得到几个 token”写在“请求了几个 token”旁边。算吞吐时取错这两个数，提前 EOS 的配置就会显得特别快。",
    exercise: {
      question: "验证一轮耗时 18 ms，基线每词 8 ms，平均要交付超过几词才有吞吐收益？",
      answer:
        "需有 18/E < 8，即 E > 2.25 个有效新词/轮。恰好 2.25 只是持平。尾延迟目标还要另测。",
    },
    references: [
      {
        title: "vLLM 0.10.2 · Speculative Decoding 与 n-gram 配置",
        url: "https://docs.vllm.ai/en/v0.10.2/features/spec_decode.html",
      },
      {
        title: "vLLM 0.10.2 · AutoAWQ 量化模型接口",
        url: "https://docs.vllm.ai/en/v0.10.2/features/quantization/auto_awq.html",
      },
    ],
  },
];
