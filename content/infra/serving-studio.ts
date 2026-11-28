import type { Lesson } from "./types.ts";

const edition = {
  module: "12",
  updated: "2026-11-28",
  version: "1.0",
  quality: { reviewed: true, sources: true, code: true, benchmark: false },
};
const nanoCommit = "bb823b3e06983d71485a8e1f23715ebd87d98ef8";
function nanoSource(path: string, line: number, title: string) {
  return {
    title,
    url: `https://github.com/GeeeekExplorer/nano-vllm/blob/${nanoCommit}/nanovllm/${path}.py#L${line}`,
  };
}
function studioLab(name: string, check: string): NonNullable<Lesson["lab"]> {
  return {
    file: "serving-studio.py",
    environment: "Python 3.9+，CPU，标准库",
    command: `python3 serving-studio.py ${name}`,
    check,
    benchmark:
      "程序在合成输入上验证本节推导。设备端延迟、峰值内存与模型质量需在指定软硬件上测量。",
    status: "对应场景的 CPU 断言已运行",
  };
}
function nanoLab(name: string, check: string): NonNullable<Lesson["lab"]> {
  return {
    file: "nano-source-reader.py",
    environment: "Python 3.9+，CPU，标准库。源码定位另需 Git 与 nano-vllm 固定提交。",
    command: `python3 nano-source-reader.py ${name}\n# 下载上游源码后核对函数位置和调用\ngit clone https://github.com/GeeeekExplorer/nano-vllm.git\npython3 nano-source-reader.py ${name} --source-root nano-vllm`,
    check,
    benchmark: "纯 CPU 输入推演与固定 Git 对象的 AST 检查，未启动 nano-vllm GPU 服务。",
    status: "本地固定提交与 CPU 数例均已核对",
  };
}

export const servingStudio: Lesson[] = [
  {
    ...edition,
    id: "prefix-radix-cache",
    title: "同一段开场白能复用多少次",
    english: "Prefix Caching and RadixAttention",
    level: "进阶",
    minutes: 34,
    prerequisites: ["kv-cache", "prefill-decode"],
    summary:
      "将两组 token 插入压缩前缀树，找出最长可复用历史，再判断排队中一次命中究竟省了什么。",
    goals: ["由 token 序列画出压缩前缀树", "区分命中位置数、物理页数与首词时延"],
    sections: [
      {
        depth: "L1",
        title: "相同的三个词为什么必须在开头",
        paragraphs: [
          "模型计算某个位置的 KV 时，会通过之前各层依赖它的前缀。旧请求是 [7,8,9,3]，新请求是 [7,8,9,6]，前三个位置具有相同历史，可以复用对应 KV。若新请求是 [8,9,3]，虽然末尾三个数相同，但在旧请求中它们还依赖开头的 token 7，换到新请求，三者的可见历史都变了。",
          "缓存比较输入 token ID，同时要保持模型权重、适配器、位置语义及影响结果的其他输入一致。若两个用户提供相同文本却用了不同模板或图片特征，先检验送入模型的真实身份。",
        ],
      },
      {
        depth: "L2",
        title: "压缩一段边，再在分叉处拆开",
        paragraphs: [
          "先存 [7,8,9,3]，树根可以只有一条标为这四个数的边。再插入 [7,8,4,2]，两串在 7、8 后分开。把边拆成公共 [7,8]，下接 [9,3] 和 [4,2]。查 [7,8,9,6] 时，比到第二层的 9 后才失败，因此最长前缀是 3；查 [7] 只命中长边的一部分，也是有效的长度 1。",
          "SGLang 的 RadixAttention 用这样的结构索引已计算前缀及相关 KV。脚本只保存 token 验证分叉和匹配，不实际存放模型张量。若后端只复用完整的两位置页，长 3 的匹配最多直接复用 2 个位置；还得核对引擎如何恢复最后位置的 logits。",
        ],
      },
      {
        depth: "L3",
        title: "命中率看起来很高，为何首词还在等",
        paragraphs: [
          "两次命中可能各省 1 个或 1000 个输入位置。记录可复用位置数除以总输入位置数，同时分开计新算 token、驱逐、复用页仍占的字节和逐请求队列等待。会话前缀结束后可能仍有其他活跃请求持有同一块，驱逐要尊重引用。",
          "用原始请求顺序重放，然后打乱相同长度的请求比较。若命中位置增加而 TTFT 上升，检查是否为了等到共前缀请求延后了调度，或是否快到容量上限。固定模型、模版和缓存冷暖状态才能解释差异。",
        ],
      },
    ],
    mentor:
      "把命中长度写成 token 下标，再去页表中圈出这些位置。树的匹配上限与内核真正跳过的工作可能不相等。",
    exercise: {
      question:
        "缓存已有 [7,8,9,3]，新请求为 [7,1,9,3]。若只允许复用整页且页长为 2，树匹配多少，能直接复用几页？",
      answer:
        "树只匹配首个 7。后面两枚相同的 token 所处前缀不同。长度 1 填不满一页，可直接复用 0 页。",
    },
    references: [
      {
        title: "SGLang 原论文 · RadixAttention 的匹配、调度与驱逐",
        url: "https://arxiv.org/abs/2312.07104",
      },
    ],
    lab: studioLab(
      "radix",
      "独立插入两串，操作实际的压缩树。五个查询命中长度分别为 3、2、0、1、4。",
    ),
  },
  {
    ...edition,
    id: "paged-attention-cow",
    title: "分叉的两条回答如何安全共享一页 KV",
    english: "PagedAttention and Copy-on-Write",
    level: "进阶",
    minutes: 32,
    prerequisites: ["kv-cache"],
    summary:
      "让两个候选续写同一段提示词，手动复制仍可写的尾页并沿页表读回两份不同答案。",
    goals: ["追踪分支后的页引用计数与写权限", "用页表恢复非连续存储的逻辑顺序"],
    sections: [
      {
        depth: "L1",
        title: "同一个提示词，两种续写",
        paragraphs: [
          "想同时生成两个候选回答。提示词的前六个 token 相同，逻辑位置从 0 到 5，每页四个位置。A、B 两条序列的页表起初都是 [0,1]，物理页 0 保存 [1,2,3,4]，页 1 保存 [5,6]。此时复制页表即可共享六个历史位置，两页的引用计数都是 2。",
          "下一步 A 写 8、B 写 9，两者的逻辑写位置相同。若仍指向同一物理页的第 3 格，后写的值会覆盖先写的。此后即使张量形状正确，注意力读到的历史也会错误。",
        ],
      },
      {
        depth: "L2",
        title: "只复制即将被写的尾页",
        paragraphs: [
          "B 要写时先读引用计数，发现页 1 仍有两个持有者。取空页 2，复制已有 [5,6]，把 B 的最后一个表项改为 2，将旧页引用减为 1、新页引用置为 1。现在 A 尾页是 [5,6,8]，B 尾页是 [5,6,9]。完整页 0 仍由二者共享，总共用三页。",
          "若起点刚好 8 个 token，则两页全满。两个分支都可保留这两张只读页，再各申请一个空页。写时复制针对共享且将被修改的数据，给空槽分配新页不需要复制旧的满页。",
        ],
        formula: "物理槽位 = 页表[i // 页长] × 页长 + i % 页长，逻辑位置 i 从 0 开始",
      },
      {
        depth: "L3",
        title: "页表解决地址，内核还要完成注意力",
        paragraphs: [
          "PagedAttention 按页表定位历史的 K、V，点积和 softmax 的数学依赖仍沿整段可见历史。每一步解码仍需读相关 K、V。节省主要来自降低外部碎片、按需申请和共享前缀，并受尾页空槽、拷贝和表查询影响。",
          "验证分支正确性时可让两个候选写入不同标记，先逆页表读回再对照独立拷贝的序列。测真实性能时同时记录共享前后峰值页数、实际拷贝字节、每步上下文长度和延迟。对没有共同历史的请求，这个写时复制案例不会产生同样收益。",
        ],
      },
    ],
    mentor:
      "先问谁有权写这一页，再问它的地址是多少。只看最后一张表里的页号，很容易漏掉另一条序列仍然引用它。",
    exercise: {
      question:
        "A、B 共享完整页 0 和部分页 1，B 取消且不再生成。此时 A 要写自己的尾页，还需拷贝吗？",
      answer:
        "取消时释放 B 的两个引用。页 1 的计数从 2 减到 1，A 已是唯一持有者，可以原位追加。只有计数归零的页才可回收。",
    },
    references: [
      {
        title: "Kwon 等 · PagedAttention 与并行采样的写时复制",
        url: "https://arxiv.org/abs/2309.06180",
      },
    ],
    lab: studioLab(
      "cow",
      "沿两份页表读得 [5,6,8] 与 [5,6,9]，三个物理页的引用计数为 2、1、1。",
    ),
  },
  {
    ...edition,
    id: "prefill-token-budget",
    title: "长提示词一轮该切多大",
    english: "Chunk Size and Scheduling Budget",
    level: "进阶",
    minutes: 31,
    prerequisites: ["continuous-batching"],
    summary:
      "把批次大小落实到输出间隔的上限，比较三种分块设置，并算出满足时限的最小完成时间。",
    goals: [
      "从 token 总预算算每轮可用提示位置",
      "同时约束提示完成时间与活跃请求的间隔",
    ],
    sections: [
      {
        depth: "L1",
        title: "两个流式输出之间插入多少工作",
        paragraphs: [
          "已有两条请求每轮各解一个 token，这时到来一段长 10 的提示词。调度器给每轮 8 个输入位置，其中两格给 decode，还剩 6 格给 prefill。将块上限设为 8 并不会让提示词一次拿到 8 格。",
          "块越小，活跃请求更快返回下一个 token；长提示会经历更多轮，每一轮都要付调度及启动开销。这个权衡和引擎怎样给已有请求、新请求、KV 页划预算有关。",
        ],
      },
      {
        depth: "L2",
        title: "加入固定启动代价，画三张排程",
        paragraphs: [
          "为便于手算，假定一轮花 2 个固定 tick，加上每个调度位置 1 tick。两条 decode 始终存在。块上限 2 时，10 个提示位置分五轮，每轮花 2+2+2=6 tick。块上限 4 时，按 4、4、2 分成三轮。上限 8 受剩余预算限制，实际按 6、4 分两轮。",
          "以时刻 0 为上一轮输出刚结束的时刻，提示在最后一轮结束时给首词。若已有请求允许最大间隔 8 tick，三种配置中 4 的提示完成时刻最早且符合限制。",
        ],
        table: {
          headings: ["块上限", "各轮提示位置", "提示完成时刻", "最大 decode 间隔"],
          rows: [
            ["2", "2、2、2、2、2", "30", "6"],
            ["4", "4、4、2", "22", "8"],
            ["8", "6、4", "18", "10"],
          ],
        },
      },
      {
        depth: "L3",
        title: "真实 GPU 的一个 token 有多重",
        paragraphs: [
          "在真实混合批次中，不同位置的访问历史长度、张量形状与 kernel 落点都不同。固定的每位置 1 tick 是示例条件。可用 profiler 按 prompt 块长、活跃 decode 数、已缓存长度分别采样迭代时间，再用独立请求轨迹检验分位数。",
          "注意 max_num_batched_tokens 控制整轮可处理位置，max_model_len 限制单请求长度，块上限还可能受策略影响。遇到输出间隔违约时，检查单轮最长执行、抢占重算和网络合包，不能单凭平均批量推断原因。",
        ],
      },
    ],
    mentor:
      "同一个预算数值，先判断它限制的是单条上下文、单轮总工作还是单个提示块，再解释调参结果。",
    exercise: {
      question:
        "若只许最大间隔 7 tick，又允许自己选择整数块上限，最大的可行块和提示完成时间是多少？",
      answer:
        "每轮固定与 decode 占 4 tick，故最多插 3 个提示位置。10 个位置按 3、3、3、1 分四轮，耗时 7+7+7+5=26 tick。",
    },
    references: [
      {
        title: "Sarathi-Serve · 混合迭代的分块设计",
        url: "https://www.usenix.org/conference/osdi24/presentation/agrawal",
      },
      {
        title: "vLLM · V1 的 token 预算与分块调优",
        url: "https://docs.vllm.ai/en/stable/configuration/optimization/",
      },
    ],
    lab: studioLab(
      "budget",
      "三个配置的完成时刻为 30、22、18 个合成 tick，最大间隔为 6、8、10。",
    ),
  },
  {
    ...edition,
    id: "graph-capture-sampling",
    title: "解码图为何为七条请求留八个位置",
    english: "CUDA Graphs, Attention and Sampling",
    level: "进阶",
    minutes: 37,
    prerequisites: ["prefill-decode"],
    summary:
      "沿一轮解码区分 attention 后端、图重放与采样，通过固定输入缓冲和两词概率检查三者的职责。",
    goals: [
      "解释静态地址、批量分桶与填充槽位",
      "区分注意力实现、前向图、logits 和采样分布",
    ],
    sections: [
      {
        depth: "L1",
        title: "每轮都在启动相似的一串内核",
        paragraphs: [
          "解码一次只推进一个位置，但会重复许多 GPU 操作。CUDA Graph 可以记录一组操作与依赖，之后用较少的主机提交工作重放。引擎常按批量准备固定缓冲与多张图。实际请求数 3、7、8、10 向上放入桶 4、8、8、16。",
          "运行前将本轮 token、位置、页表写入图所用的稳定地址。真实行与填充行需分开处理。若填充行误写物理槽 0，潜在后果是其他请求的历史被污染。图覆盖的操作范围取决于引擎实现。",
        ],
      },
      {
        depth: "L2",
        title: "该读哪些 KV，与最终选哪个词",
        paragraphs: [
          "在固定版 nano-vllm，Attention.forward 按阶段调用 varlen attention 或带 KV cache 的 decode 接口。ModelRunner.run_model 在可用配置下重放模型图，再取真实行的输出并计算 logits。Sampler.forward 把 logits 转成 float，除以温度、做 softmax，然后抽样。这三处可以分别检查。",
          "若两个词的 logits 为 [0, ln 4]，温度 1 时权重为 [1,4]，抽中第二个词的概率为 4/5。温度 2 时权重为 [1,2]，概率变成 2/3。两种情况下 argmax 都选第二个词。检验随机采样应比较分布或预期确定性规则。",
        ],
      },
      {
        depth: "L3",
        title: "如何判断图重放确实值得",
        paragraphs: [
          "固定输入、模型与允许的数值误差，分别跑 eager 和捕获图，先对齐有效行 logits。把首次捕获、显存预留、预热与稳态重放分别计时。图重放可能降低 CPU 提交开销，批量很大时 GPU 内核本身可能主导总时间。",
          "对每种真实批量记录所选桶、空行比例、CPU/GPU 时间线和回退条件。若 9 条请求被装进 16 桶，在此轮形状中有 7 个空行。空行的物理代价还取决于内核是否跳过无效槽与元数据设置。更新模型或更换后端时要重新验证图边界。",
        ],
      },
    ],
    mentor:
      "先从 logits 判断数学前向是否一致，再固定采样设置。否则一次输出不同很难指向 graph、attention 或采样中的哪一环。",
    exercise: {
      question:
        "如果每次提交都先分配新的输入张量，直接替换 Python 变量后重放原图，会自动读新张量吗？",
      answer:
        "被捕获的内核使用捕获时绑定的地址。常见做法是将新数据复制到保留的静态输入缓冲，再进行重放。还需确保所选图支持当前形状与依赖。",
    },
    references: [
      {
        title: "NVIDIA CUDA Programming Guide · CUDA Graphs",
        url: "https://docs.nvidia.com/cuda/cuda-programming-guide/04-special-topics/cuda-graphs.html",
      },
      nanoSource("engine/model_runner", 196, "nano-vllm · 图选择与重放"),
      nanoSource("layers/sampler", 8, "nano-vllm · Sampler.forward"),
    ],
    lab: studioLab(
      "graph",
      "核对四个图桶和两种温度的概率。程序为 CPU 形状和概率实验，不调用 CUDA。",
    ),
  },
  {
    ...edition,
    id: "vllm-diagnostics",
    title: "一条请求怎样走过 vLLM 服务",
    english: "vLLM Startup and Request Diagnostics",
    level: "基础",
    minutes: 38,
    prerequisites: ["prefill-decode"],
    summary: "从端口就绪走到第一条生成结果，分开诊断启动失败、排队积压与流式传输。",
    goals: [
      "在本地接口核对模型名和实际生成",
      "从到达与完成计数定位积压，并区分服务端与客户端打点",
    ],
    sections: [
      {
        depth: "L1",
        title: "启动成功的三个观测点",
        paragraphs: [
          "以 vLLM 0.10.2 的接口为例，在已装兼容 vLLM、CUDA、驱动并能读取该模型权重的 GPU 环境，启动下面的服务。让 server 监听本机，另开终端查询 /v1/models，记录返回的 id，再确认 completions 的返回含生成文本、finish_reason 和 token 计数。首次加载要区分下载、加载权重、分配 KV 和预热。",
        ],
        code: {
          language: "shell",
          source:
            'vllm serve Qwen/Qwen2.5-1.5B-Instruct --host 127.0.0.1 --port 8000\n# 在同一机器另一终端运行\ncurl -fsS http://127.0.0.1:8000/v1/models\ncurl -fsS http://127.0.0.1:8000/v1/completions -H \'Content-Type: application/json\' -d \'{"model":"Qwen/Qwen2.5-1.5B-Instruct","prompt":"1+1=","max_tokens":8,"temperature":0}\'',
        },
      },
      {
        depth: "L2",
        title: "从累计计数算出在途请求",
        paragraphs: [
          "在无取消、无失败、起点无积压的合成记录中，0、5、10 秒三次读取。累计进入分别为 0、8、18，累计完成为 0、2、7。在途数是 0、6、11。末段每秒到达 2 条，只完成 1 条，积压增加 5 条。这些在途请求既可能正在跑，也可能在等。",
          "访问相同版本的 /metrics，观察 vllm:num_requests_waiting 与正在运行数，结合队列时长、KV 使用量和客户端 TTFT。若 waiting 涨而 running 接近容量，检查 token/KV 预算和长提示分布。若接口返回 404 或没有识别模型，先看 URL、方法和模型 id，无需立即调内存。",
        ],
      },
      {
        depth: "L3",
        title: "准备好给另一个人复现的诊断记录",
        paragraphs: [
          "保存引擎版本、模型 revision、dtype、设备与内存、启动命令、首个异常栈和一条脱敏的最小请求。若服务启动即 OOM，记录发生在权重载入、KV 池还是图捕获；若只在负载上升时变慢，分别保存不同并发下的等待、运行与输出长度。",
          "流式测试可将同一 body 增加 stream=true 并使用 curl -N 观察输出。服务端产出与客户端收到之间还经历代理和分块传输。比较本地直连与实际客户端的首个非空 token，同时记录客户端实际发送及收到消息的时刻。",
        ],
      },
    ],
    mentor:
      "服务能列出模型、能生成一次、能在目标负载下准时生成，是三种需要分别验证的状态。",
    exercise: {
      question:
        "在 10 秒时记录到在途 11、waiting 7，假设没有其他队列或状态，推得 running 为多少？只凭这个值能确定是 GPU 不够快吗？",
      answer:
        "running 为 4。启动限制、KV 容量、提示词长度分布或 CPU 调度都可能限制准入，需要结合每轮执行和缓存指标再判断。",
    },
    references: [
      {
        title: "vLLM 0.10.2 · 启动与在线接口",
        url: "https://docs.vllm.ai/en/v0.10.2/getting_started/quickstart.html",
      },
      {
        title: "vLLM 0.10.2 · 服务端指标",
        url: "https://docs.vllm.ai/en/v0.10.2/design/metrics.html",
      },
    ],
    lab: studioLab(
      "diagnostics",
      "CPU 重放得在途 0、6、11，末段到达率为完成率的两倍。GPU 部署命令供相应环境复现。",
    ),
  },
  {
    ...edition,
    id: "nano-engine-lifecycle",
    title: "沿着 generate 找到真正执行模型的那一行",
    english: "nano-vllm · Engine and Model Lifecycle",
    level: "进阶",
    minutes: 42,
    prerequisites: ["vllm-diagnostics", "continuous-batching"],
    summary:
      "以固定 Git 提交为读本，把 API、引擎、调度与模型算子的边界连成调用链，再解释结果为何能按输入顺序返回。",
    goals: [
      "用类与函数定位从 prompt 到 completion 的路径",
      "区分 API 返回顺序、请求完成顺序和本轮调度顺序",
    ],
    sections: [
      {
        depth: "L1",
        title: "输入两条提示，输出列表凭什么还是原顺序",
        paragraphs: [
          "假定请求 0 要三个输出，请求 1 提前结束。第一个看到的结果可能是序号 1，但调用者要用 outputs[0] 对应自己的第一条输入。读源码时先写下三个问题：谁分配序号，谁知道请求完成，谁最后把文本排回去。",
          "本课及随后三课固定 nano-vllm 的 bb823b3 提交。按职责读四层：调用者提交 generate；LLMEngine 保存请求与结果；Scheduler 和 BlockManager 决定本轮处理哪些位置；ModelRunner 连到具体的模型、attention 与采样。这个划分用来追踪数据归属。",
        ],
      },
      {
        depth: "L2",
        title: "一次 step 有四件可逐行核对的事",
        paragraphs: [
          '在 engine/llm_engine.py 第 43 行，add_request 把字符串编码成 ID，创建 Sequence 并加入 scheduler。第 49 行 step 先取 (seqs,is_prefill)，调用 model_runner.call("run",...)，用 postprocess 提交新状态，再只收集 is_finished 的 seq_id 与 completion_token_ids。单轮可以一个完成结果都没有。',
          "第 60 行 generate 批量加入请求并循环 step，结束后把完成字典按 seq_id 排序再 decode。练习给三轮完成事件 [(1,[91])]、空列表、[(0,[71,72,73])]，最后得到 [[71,72,73],[91]]。进度条对 prefill 与 decode 使用不同的 token 计数口径，这些瞬时读数不等于客户端吞吐。",
        ],
      },
      {
        depth: "L3",
        title: "从 runner 继续钻到单层 Qwen3",
        paragraphs: [
          "在 models/qwen3.py 第 72 行，Qwen3Attention.forward 做合并 QKV 投影，按 Q 与 KV 的头数拆分、恢复头形状，并在该实现的相应分支执行 Q/K 归一化。随后按位置应用旋转嵌入，调用 self.attn，再经输出投影。模型前向返回隐藏状态，compute_logits 与采样在后续路径完成。",
          "若输出顺序错而 token 内容按某种排列都正确，优先对照 seq_id、完成事件与最终排序。若某个请求第一个 token 就错，先对齐 tokenizer 结果和该位置 logits。脚本可直接从上游 Git 对象解析 Python AST，核对函数所在行及真实调用，即使本机没有 GPU 也可沿链阅读。",
        ],
      },
    ],
    mentor:
      "每跨过一个函数，记下拿到的是 token ID、隐藏状态、logits，还是已完成的序列。类型和请求身份能帮你避开大段无关代码。",
    exercise: {
      question: "两条请求的 prefill 都完成了，step 的 outputs 是否必定包含两条？",
      answer:
        "不一定。step 只收集 is_finished 的序列。尚需继续生成的请求仍交给 scheduler 保持运行，即使已经在内部生成首 token。",
    },
    references: [
      nanoSource("engine/llm_engine", 49, "固定源码 · LLMEngine.step 与 generate"),
      nanoSource("models/qwen3", 72, "固定源码 · Qwen3Attention.forward"),
      nanoSource("engine/model_runner", 214, "固定源码 · run 准备前向与采样"),
    ],
    lab: nanoLab(
      "engine",
      "重排三轮完成事件，复核 generate、step 和 Qwen3Attention.forward 的调用与行号。",
    ),
  },
  {
    ...edition,
    id: "nano-scheduler",
    title: "读 Scheduler，为何还有一格却不让第二条提示进来",
    english: "nano-vllm · Scheduler and Preemption",
    level: "进阶",
    minutes: 41,
    prerequisites: ["nano-engine-lifecycle", "continuous-batching"],
    summary:
      "逐行推演两个等待请求，验证真实版本的分块策略、抢占返回等待队列的条件和何时追加采样结果。",
    goals: [
      "按源码预测每轮选中的请求与 token 数",
      "找到部分 prefill 的提交边界及抢占语义",
    ],
    sections: [
      {
        depth: "L1",
        title: "同样叫分块调度，策略可能不同",
        paragraphs: [
          "在该提交的 scheduler.py 第 25 行，schedule 先检查 waiting 队列。若能选中至少一条 prefill，就以 is_prefill=True 返回；只有没选中 prefill 才走 decode 分支。因此把另一套系统的混合批次图直接套在这段源码上，会预测出错误的 token 时间线。",
          "把 prompt A 长度设为 5、B 长度设为 2，两者均未命中缓存，KV 充足，每轮预算 3，请求上限至少为 2。两条都在第 0 轮前进入 waiting，且要求生成多个 token。",
        ],
      },
      {
        depth: "L2",
        title: "手动执行第 42 行的分支",
        paragraphs: [
          "第 0 轮 A 是本轮第一条，可先处理 3 个提示位置。第 1 轮把 A 剩余 2 个位置处理完，B 需要 2 格，剩余仅 1 格。此时 scheduled_seqs 非空，第 42 行停止装批。第 2 轮整段处理 B 的两个位置。三个 prefill 批次分别为 [A3]、[A2]、[B2]。",
          "partial prefill 阶段模型即便返回了采样值，第 81 行 postprocess 先更新缓存位置计数。若已缓存仍小于该请求长度，第 86 行 continue，丢弃当前不该发送的值。提示处理完毕才 append_token；命中 EOS 或达到 max_tokens 时标记完成并释放页。",
        ],
      },
      {
        depth: "L3",
        title: "无空页时，用谁的未来换现在",
        paragraphs: [
          "decode 分支从 running 左端取队首。当 can_append 失败且队列还有其他请求时，第 62 行从右端抢占候选，释放块并将其放回 waiting 左端。若没有其他候选，可能抢占当前请求。抢占会产生后续重新取得缓存或重新计算的工作，应将它计入系统成本。",
          "要复现等待原因，至少记录 waiting/running 序号、当前 token 预算、拒绝准入时的剩余页与每轮的 is_prefill。连续的新提示可能挤压 decode。这个固定版本的分支顺序属于其自身实现，线上 vLLM 引擎与其他提交需重新阅读相应调度器。",
        ],
      },
    ],
    mentor:
      "观察分支的返回位置。若 prefill 一旦选中就直接 return，同一轮就不会再走下面的 decode 循环。",
    exercise: {
      question: "把 B 改成长 1，其他条件相同。第 1 轮还会留空 1 格吗？",
      answer:
        "A 处理 2 个，剩 1 格，B 也只需 1 格，remaining < num_tokens 为假。两条均可在第 1 轮完成 prefill。",
    },
    references: [
      nanoSource("engine/scheduler", 25, "固定源码 · schedule 的 prefill/decode 分支"),
      nanoSource("engine/scheduler", 75, "固定源码 · preempt 与 postprocess"),
    ],
    lab: nanoLab("scheduler", "推演三轮只调度 A3、A2、B2，定位准入、抢占与提交调用。"),
  },
  {
    ...edition,
    id: "nano-block-manager",
    title: "读 BlockManager，零引用的页为何还能命中",
    english: "nano-vllm · Block Manager and Prefix Hash",
    level: "进阶",
    minutes: 44,
    prerequisites: ["nano-scheduler", "prefix-radix-cache"],
    summary:
      "从哈希链、空闲链表与引用计数解释缓存的两种命中，再复算整页提示为何仍要处理末块。",
    goals: ["区分可回收、实占以及哈希可检索状态", "复算固定版排除最后一块的命中边界"],
    sections: [
      {
        depth: "L1",
        title: "分配器眼中一页可以既空闲又有内容",
        paragraphs: [
          "页的 ref_count=0 表示没有活跃序列持有它，可以加入 free_block_ids。显存里的旧 KV 与对应的哈希映射可能还在。若相同前缀先于其他分配到来，就能把这张页从空闲队列中取回直接复用。若先被别的请求重新分配，则旧的匹配记录会失效。",
          "查看 engine/block_manager.py 第 36 行 compute_hash。它把前一块的哈希与当前 token 序列一起参与哈希。相同的一块局部文本如果接在不同历史之后，通常得到不同键。can_allocate 还检查对应块的 token_ids。",
        ],
      },
      {
        depth: "L2",
        title: "长度 512，为何最多可跳 256",
        paragraphs: [
          "设页长为固定配置允许的 256，全体可查前缀都命中。第 58 行 can_allocate 遍历 range(seq.num_blocks−1)，排除最后一块。长度 256、257、512、513 的命中位置最多分别为 0、256、256、512，仍需计算 256、1、256、1 个位置。请求即使刚好整页也会留下末块。",
          "剩余计算使引擎能取得末位置的 logits。在这个具体策略里保留整块可能多算多个位置；若已有另一种 logits 恢复方法，其他实现可有不同边界。检查容量时，只有命中且当前正被其他请求使用的页才减少新增空闲页需求；命中空闲页仍需从 free 列表取一个名额。",
        ],
      },
      {
        depth: "L3",
        title: "同时追踪映射和所有权",
        paragraphs: [
          "第 75 行 allocate 区分已占用命中页与空闲命中页，前者加引用，后者从空闲队列移到 used。第 94 行 deallocate 倒序解引用，归零即回收。第 110 行 hash_blocks 在这一轮跨越整页边界时登记完成的页；尚未写满的尾部不能当作完整前缀发布。",
          "排查错误时对每页同步打出逻辑块号、物理页、token 哈希、引用计数与 free/used 归属。空闲且保留旧哈希是允许的状态，已回收重用后旧映射仍指向新内容才值得追查。这里实现的是满块前缀复用，前一课的压缩树是另一种索引组织。",
        ],
      },
    ],
    mentor:
      "页面是不是可以分配、在不在哈希索引、有没有人持续引用，是三个独立问题。把状态拆开看才读得懂缓存命中。",
    exercise: {
      question:
        "满页长度为 256，提示长 255，已有完全相同的旧请求。在这一版本里能通过 can_allocate 直接跳过这 255 个位置吗？",
      answer:
        "不能。seq.num_blocks=1，循环 range(0) 不查任何前缀块，需要重算 255 个位置。",
    },
    references: [
      nanoSource(
        "engine/block_manager",
        58,
        "固定源码 · can_allocate 的容量与末块条件",
      ),
      nanoSource("engine/block_manager", 94, "固定源码 · 释放、追加与哈希提交"),
    ],
    lab: nanoLab(
      "blocks",
      "复算 255、256、257、512、513 五个长度的命中边界，并核对分配、释放、发布哈希的函数。",
    ),
  },
  {
    ...edition,
    id: "nano-model-runner",
    title: "读 ModelRunner，把四个 token 送到正确的物理槽",
    english: "nano-vllm · Ragged Batches and Model Runner",
    level: "科研",
    minutes: 46,
    prerequisites: ["nano-block-manager", "graph-capture-sampling"],
    summary:
      "从不等长输入构造 cu_seqlens、position 与 slot_mapping，沿模型骨架定位 KV 写入、后端选择与图重放。",
    goals: [
      "手工生成跨页批次的查询、键长度与写入地址",
      "把逻辑位置、物理槽和输出行对应到固定源码",
    ],
    sections: [
      {
        depth: "L1",
        title: "没有把两条请求补成一样长",
        paragraphs: [
          "A 之前缓存了 254 个位置，本轮追加位置 254、255、256；B 从空缓存写位置 0。打包后的 query 行有 4 个，A 和 B 占的行数分别为 3 和 1。一个累积长度数组 [0,3,4] 就能表示每条请求的切片。",
          "attention 的 key 范围包含已有历史。A 需要看总共 257 个位置，B 看 1 个，所以累积键长度为 [0,257,258]。这串元数据描述逻辑序列边界，共 258 个可见历史位置，并没有要求将 258 行 KV 再拷一遍到同一张连续数组。",
        ],
      },
      {
        depth: "L2",
        title: "逻辑连续的位置可以跨向更小的物理地址",
        paragraphs: [
          "块长 256，A 的页表是 [3,1]，B 的是 [5]。A 前两行写 3×256+254=1022、1023，下一行落在物理页 1 的起点 256。B 写 5×256=1280。因此 positions=[254,255,256,0]，slot_mapping=[1022,1023,256,1280]。把 position 当成写槽，遇到共享池就会出错。",
          "在 engine/model_runner.py 第 129 行 prepare_prefill，分别累计 cu_seqlens_q/k，构造写槽，并在已存在更长 KV 前缀时准备 block tables。第 172 行 prepare_decode 改为每个请求仅取 last_token，计算 context_lens 与当前尾槽。进入 layers/attention.py 第 59 行后，先写 K、V，再按 is_prefill 选择后端。",
        ],
      },
      {
        depth: "L3",
        title: "该数值错误出现在哪一个边界",
        paragraphs: [
          "用两个能独立运行的请求先取 logits 基线，再把它们按上面的相同前缀和查询打成一个批次。若只在第 256 个零基位置错，检查整页边界与最后一块槽区间。若 B 受 A 影响，检查 cu_seqlens、分段因果可见性与页表行。",
          "该版 run 从第 214 行进入，run_model 在第 196 行区分 eager 与 graph 路径。若只有图模式下的填充批次出现异常，再比较静态缓冲、真实行数、填充槽与 replay 后切片。计时应分开主机准备、数据传输、模型前向与取样；CPU 实验只验证地址和形状。",
        ],
      },
    ],
    mentor:
      "cu_seqlens 回答属于哪个请求，position 回答在这条请求的哪个位置，slot_mapping 回答写进池的哪里。同一行数据同时需要三种坐标。",
    exercise: {
      question:
        "将 A 的第二页从物理 1 换到物理 7，但复制历史并更新了页表。哪一个数组必须变，哪两个累积长度保持相同？",
      answer:
        "A 的第三个写槽变为 7×256=1792。cu_seqlens_q 和 cu_seqlens_k 仅取决于逻辑长度，仍为 [0,3,4] 和 [0,257,258]，位置编号也不变。",
    },
    references: [
      nanoSource(
        "engine/model_runner",
        129,
        "固定源码 · prepare_prefill 与 prepare_decode",
      ),
      nanoSource(
        "layers/attention",
        59,
        "固定源码 · Attention.forward 的缓存写入及后端",
      ),
      nanoSource("models/qwen3", 72, "固定源码 · Qwen3 注意力模型骨架"),
    ],
    lab: nanoLab(
      "runner",
      "核对跨页写槽 [1022,1023,256,1280] 与两种累积长度，并静态验证上游四个函数。",
    ),
  },
  {
    ...edition,
    id: "smoothquant-w8a8",
    title: "激活有一个特别大的通道，W8A8 该怎么办",
    english: "W8A8 and SmoothQuant",
    level: "进阶",
    minutes: 37,
    prerequisites: ["quantized-linear"],
    summary:
      "在两个输入通道间搬移量纲，先证明全精度线性输出保持一致，再检验两次整数舍入带来的代价。",
    goals: ["写出可折叠进相邻层的通道变换", "区分全精度等价和 W8A8 数值等价"],
    sections: [
      {
        depth: "L1",
        title: "为什么连输入也要量化",
        paragraphs: [
          "weight-only 主要压缩权重，W8A8 希望权重和输入激活都以 8 位表示，让设备使用相应的矩阵乘路径。困难是同一行激活里某个通道的范围可能比其他通道大很多。若共享一个尺度，为容纳这个大值，其他小值能用到的刻度就少了。",
          "对于线性层 Y=XW，可以给输入的第 j 个通道除以正数 sⱼ，同时把权重第 j 行乘以 sⱼ。在线性代数中两步抵消。SmoothQuant 利用通道变换把一部分量化难度从激活转移到更容易离线处理的权重。",
        ],
      },
      {
        depth: "L2",
        title: "手算一次变换，再手算量化",
        paragraphs: [
          "取 x=[16,2]，w=[0.5,4]，点积是 8+8=16。选通道缩放 s=[4,1]，新 x=[4,2]，新 w=[2,4]，结果仍为 8+8。这个 s 为教学指定。论文从校准激活与权重的各通道幅度构造缩放，超参数控制难度转移的程度。",
          "以新 x、w 分别使用对称 int8、整张量尺度 4/127 为例。4 量成 127，2 对应 63.5，按最近偶数舍入到 64。整型点积是 127×64+64×127=16256，乘回 (4/127)² 约为 16.126。等价变换本身精确，随后两次量化才引入误差。",
        ],
        formula: "XW = (X diag(s)⁻¹)(diag(s) W)；反量化点积 = (sₓ s𝑤) × Σᵢ qₓᵢ q𝑤ᵢ",
      },
      {
        depth: "L3",
        title: "缩放是在帮激活，还是把权重推向饱和",
        paragraphs: [
          "在校准集上选尺度，再在独立数据检查各层饱和比例、输出误差和任务指标。校准只覆盖短对话时，长输入或不同领域可能出现更大的离群值。对多分支共用的激活，折叠缩放要保证每条消费路径仍保持原模型计算。",
          "端到端收益取决于整数内核、激活量化、反量化、数据布局与累加精度。若只有某些矩阵形状有原生路径，其他层回退会抵消节省的计算。将包括量化与重排的整层耗时一并计入，再比较 prefill 和 decode 的不同批量。",
        ],
      },
    ],
    mentor:
      "先不用任何舍入证明新旧模型相等，再逐步加上权重、激活的量化。这样能把错误定位到缩放方向还是编码规则。",
    exercise: {
      question:
        "若将 s 改为 [8,1]，两条新向量是什么？能够只凭新激活峰值宣布它比 s=[4,1] 更好吗？",
      answer:
        "新 x=[2,2]，新 w=[4,4]，该样本点积仍为 16。其他输入与输出通道、各组尺度、舍入和饱和都会影响误差，需用完整校准与独立评测检查。",
    },
    references: [
      {
        title: "Xiao 等 · SmoothQuant 原论文",
        url: "https://proceedings.mlr.press/v202/xiao23c.html",
      },
    ],
    lab: studioLab("smooth", "对照变换前后两个独立点积，核实缩放方向和精确结果 16。"),
  },
  {
    ...edition,
    id: "quantized-kv-cache",
    title: "长上下文的 512 MiB 缓存怎样压到 78 MiB 载荷",
    english: "KV Cache Quantization and Residual Windows",
    level: "进阶",
    minutes: 37,
    prerequisites: ["kv-cache", "quantized-linear"],
    summary:
      "用一段高精度近期窗口和低位历史算 KV 容量，再沿注意力公式区别 K 与 V 量化误差的传播。",
    goals: [
      "把历史、近期窗口和量化元数据分开计费",
      "追踪键误差与值误差如何分别影响注意力输出",
    ],
    sections: [
      {
        depth: "L1",
        title: "刚写入的和几千步以前的数据",
        paragraphs: [
          "每多生成一个 token，各层要保存新的 K、V。一种设计让刚写入的一小段保持原精度，积累到可成组时再压缩较老部分。这样可以处理量化组尚未填满的情况，同时保留近期信息。KIVI 还针对 K 的通道特征和 V 的 token 特征，分别采用按通道和按 token 的量化策略。",
          "固定一次请求，32 层，每层 8 个 KV 头，每头宽 128。每个位置包含 2×32×8×128=65536 个 K/V 标量。头数要取真实 KV 头数；query 头可能更多。这里按模型整体算，分片设备上的常驻量须按其实际切分计算。",
        ],
      },
      {
        depth: "L2",
        title: "先计算载荷，然后把尺度加回来",
        paragraphs: [
          "4096 个位置全部用 FP16，每位置 128 KiB，总计 512 MiB。设前 3968 个位置压到 2 bit，仍有最近 128 个位置保持 FP16。旧段每位置 16 KiB，共 62 MiB；新段 16 MiB，合计 78 MiB。这是指定混合布局的载荷。",
          "若旧段每 64 个标量另需一份 2 B 尺度和 2 B 零点，且每组恰好填满，则元数据还需 3968×65536/64×4 B=15.5 MiB。再加页表、尾页和内核工作区。这个假想分组便于单独计费，未复刻 KIVI 的布局或实测结果。",
        ],
        formula:
          "混合载荷 = 历史位置数 × 每位置标量数 × 历史位宽 / 8 + 近期位置数 × 每位置标量数 × 2 B",
      },
      {
        depth: "L3",
        title: "同样的标量误差，K 与 V 怎么影响输出",
        paragraphs: [
          "注意力输出是 softmax(QKᵀ/√d)V。K 偏差先改变分数，再可能通过 softmax 改变对多个位置的权重；V 偏差在给定注意力权重下直接扰动加权和。可固定 Q 和同一段历史，做只量化 K、只量化 V、二者都量化的消融，对比 logits、长上下文检索正确率和逐词分布。",
          "节省缓存可能让更多请求并存，但读低位数据后的反量化成本、尺度访问和注意力后端支持也会影响单请求 TPOT。短请求若尚未超过近期窗口，几乎没有低位历史可省。质量和速度都需按上下文长度分桶检查。",
        ],
      },
    ],
    mentor:
      "先定位哪个时间窗口真的采用了低位，再报告每个 token 平均多少字节。用名义位宽乘整条上下文会遗漏高精度窗口。",
    exercise: {
      question: "长度仅为 96 且近期窗口为 128，此设计下的纯 KV 载荷是多少？",
      answer: "全部位置留在 FP16 窗口。96×128 KiB=12 MiB，尚无已量化的历史段。",
    },
    references: [
      {
        title: "Liu 等 · KIVI 的 K/V 非对称量化与近期缓存",
        url: "https://arxiv.org/abs/2402.02750",
      },
    ],
    lab: studioLab(
      "kv",
      "复算 512 MiB 全精度与 78 MiB 混合载荷，显式排除尺度、零点和分页开销。",
    ),
  },
  {
    ...edition,
    id: "fp4-fp8-formats",
    title: "同叫四位浮点，为何两个文件不是同样大",
    english: "FP8, MXFP4 and NVFP4 Encodings",
    level: "进阶",
    minutes: 37,
    prerequisites: ["quantized-linear"],
    summary:
      "从 E2M1 能表示的数读起，为相同 1024 个元素分别计算 MXFP4 与 NVFP4 的尺度和载荷。",
    goals: ["区分元素编码、共享尺度和全张量尺度", "用具体规格核对字节与可表示值"],
    sections: [
      {
        depth: "L1",
        title: "位数相同，刻度可以不等距",
        paragraphs: [
          "FP8 常见 E4M3 与 E5M2，指数和尾数分配不同，动态范围与同一数量级内的精度也不同。E2M1 的非负有限值为 0、0.5、1、1.5、2、3、4、6。它们相邻的距离并不都一样。组尺度为 1 时，1.2、2.9、5.9 的最近正值分别是 1、3、6。",
          "共享尺度让一小组元素一起放大或缩小这组刻度。用格式时要同时写出元素类型、组长、组尺度类型和是否还有更高层尺度。单写 FP4 无法唯一决定一个张量怎样解码。",
        ],
      },
      {
        depth: "L2",
        title: "把 1024 个元素放进两种盒子",
        paragraphs: [
          "采用 OCP MX v1.0 中的 MXFP4，每 32 个 E2M1 元素共用一个 8 位 E8M0 尺度。1024 个元素本体 512 B，再加 32 B 尺度，共 544 B。E8M0 的普通尺度是二的幂。",
          "按 NVIDIA NVFP4 的一维分块布局，每 16 个 E2M1 元素共享一个 FP8 E4M3 尺度，并使用一个张量级 FP32 尺度。对应 512+64+4=580 B。这里取整块长向量，忽略内核对齐、转置副本和文件头。两种格式也可以在同一输入上给出不同的舍入结果。",
        ],
        table: {
          headings: ["格式", "1024 个元素", "组尺度", "额外尺度", "总计"],
          rows: [
            ["MXFP4", "512 B", "32 B", "0", "544 B"],
            ["NVFP4", "512 B", "64 B", "4 B", "580 B"],
          ],
        },
      },
      {
        depth: "L3",
        title: "文件能加载并不保证运行时全程低位",
        paragraphs: [
          "后端需要支持格式、缩放方向、分组轴、矩阵形状和硬件指令。若运行时先把整个矩阵解包为较高精度，磁盘文件仍然很小，但推理时的驻留字节和吞吐会变。检查执行图中实际选择的算子、累加类型、临时转换与权重常驻格式。",
          "质量实验可在具有离群值的单组和纯小值组各放一行，再把它们混成一组。分别记录饱和比例、反量化误差及层输出。在分组布局变化时，重新校准并报告软件版本，以免把尺度粒度和位宽的影响混为一谈。",
        ],
      },
    ],
    mentor:
      "看到每参数多少 bit，先写出一整块由哪些字节组成。组是沿哪一维切的，同样会决定内核是否能直接消费文件。",
    exercise: {
      question: "在同一布局下，2048 个元素的 NVFP4 载荷是 2×580 B 吗？",
      answer:
        "若仍是单个张量，全局 FP32 尺度只保存一次。结果为 1024+128+4=1156 B。只有分成两个独立张量时才有两份全局尺度。",
    },
    references: [
      {
        title: "OCP Microscaling v1.0 · 表 1 与元素规格",
        url: "https://www.opencompute.org/documents/ocp-microscaling-formats-mx-v1.0-spec-final-pdf/",
      },
      {
        title: "NVIDIA Transformer Engine · NVFP4 双级尺度",
        url: "https://docs.nvidia.com/deeplearning/transformer-engine/features/low_precision_training/nvfp4/nvfp4.html",
      },
      {
        title: "NVIDIA · FP8 与 FP4 基础",
        url: "https://docs.nvidia.com/deeplearning/transformer-engine/examples/fp8_primer.html",
      },
    ],
    lab: studioLab(
      "formats",
      "验证 E2M1 三个最近值，并计入两种格式的尺度得到 544 B 和 580 B。",
    ),
  },
  {
    ...edition,
    id: "gptq-awq",
    title: "选 GPTQ 还是 AWQ，先问哪些权重误差会被放大",
    english: "GPTQ and Activation-Aware Weight Quantization",
    level: "科研",
    minutes: 39,
    prerequisites: ["quantized-linear"],
    summary:
      "让两套误差在权重空间与输出空间得到相反排名，再制定能同时检查质量和部署兼容性的对照。",
    goals: [
      "用输入二阶矩解释输出重建误差",
      "区分 GPTQ 的二阶补偿与 AWQ 的显著通道缩放",
    ],
    sections: [
      {
        depth: "L1",
        title: "数值错得少的矩阵，输出也更好吗",
        paragraphs: [
          "两种量化结果的权重误差分别为 eA=[0.2,0]、eB=[0,0.4]。只看误差平方和，A 是 0.04，B 是 0.16。可线性层的输出误差是 x·e，输入经常取大值的通道会放大对应误差。用一组代表实际使用分布的激活进行校准，就是让量化器知道哪些偏差更贵。",
          "假设输入二阶矩 E[xᵀx] 为对角阵 diag(9,1)，则输出误差平方的期望分别是 9×0.2²=0.36 和 1×0.4²=0.16，排名反转。此处写出的是二阶矩。若输入均值不为零，它与中心化协方差不同。",
        ],
      },
      {
        depth: "L2",
        title: "同样看激活，改动的是哪一步",
        paragraphs: [
          "GPTQ 面向层输出重建，在逐批确定量化权重的过程中利用校准激活导出的二阶信息，更新后续尚未量化的权重，补偿已引入的误差。若两个通道输入相关，二阶矩还有非零的非对角项，误差的组合也会改变代价。",
          "AWQ 从激活统计识别对量化较敏感的权重通道，以等价缩放保护它们，再进行低位权重量化。保护显著通道并不要求部署时每个显著权重都额外存一份 FP16。前面的两个向量只是目标函数例子，不能当作某种算法必然获胜的证据。",
        ],
        formula: "E[(x·e)²] = eᵀ E[xᵀx] e（x 为行向量，e 为列向量）",
      },
      {
        depth: "L3",
        title: "权重文件之外的选型表",
        paragraphs: [
          "固定原模型版本、位宽、组大小、校准 token 数、独立评测数据和生成配置。先比各层输出、困惑度与目标任务指标，再记录实际可用的权重打包格式、GPU 型号、后端 kernel 及回退、峰值内存、prefill 与 decode 延迟。若两个预量化模型来自不同 revision，先核对对应浮点基线。",
          "同一个算法名可能对应不同的组长、零点、打包顺序、校准样本及硬件内核。若某张卡缺少相应快速路径，质量较好的结果也可能达不到延迟约束。先过滤明确不满足质量或设备约束的候选，再在同一请求分布上比较。",
        ],
      },
    ],
    mentor:
      "权重误差告诉你刻度偏了多少，激活告诉你这处偏差在任务中会被读多少。两者需要一起观察。",
    exercise: {
      question: "当二阶矩对角线从 (9,1) 改为 (1,9)，两套候选的输出误差平方期望是多少？",
      answer:
        "A 为 0.04，B 为 9×0.4²=1.44，A 重新占优。校准与部署分布偏移足以改变排序。",
    },
    references: [
      { title: "Frantar 等 · GPTQ 原论文", url: "https://arxiv.org/abs/2210.17323" },
      { title: "Lin 等 · AWQ 原论文", url: "https://arxiv.org/abs/2306.00978" },
    ],
    lab: studioLab(
      "weights",
      "计算未加权平方误差 0.04、0.16，再由输入二阶矩得到 0.36、0.16，验证排名翻转。",
    ),
  },
  {
    ...edition,
    id: "draft-model-families",
    title: "用历史文本、额外预测头还是小模型写草稿",
    english: "N-gram, Medusa, EAGLE and Multi-Token Prediction",
    level: "科研",
    minutes: 43,
    prerequisites: ["speculative-decoding"],
    summary:
      "从一段可以原样续写的文本出发，比较草稿来源、候选树成本与按草稿位置统计的真实收益。",
    goals: ["区分四种候选来源及所需权重", "由逐位置条件接受率估计每轮实际交付的 token"],
    sections: [
      {
        depth: "L1",
        title: "不用另一个模型也能写出草稿",
        paragraphs: [
          "当前 token 历史为 [1,2,4,9,1,2]。拿最后两个 token [1,2] 在更早历史中寻找，匹配到开头，就可以把它后面的 [4,9] 提作草稿。N-gram prompt lookup 在重复文本中很便宜，也可能因为找不到相同后缀而无候选。候选仍需目标模型验证。",
          "独立草稿模型按自己的条件分布自回归生成；Medusa 在原模型隐藏状态之上训练多个未来位置的预测头，可组织成候选树；原版 EAGLE 借助目标模型特征与偏移的 token 序列训练草稿模块。DeepSeek-V3 的 MTP 则在训练中加入额外模块去预测更远的 token，这些模块也可用于推理草拟。部署需要匹配训练时的接口及相应权重。",
        ],
      },
      {
        depth: "L2",
        title: "第一个词经常对，为何每轮只前进两三词",
        paragraphs: [
          "设沿一条三词草稿路径，三个条件接受率为 0.9、0.5、0.2，均以此前位置都通过为条件。能交付至少两个 token 的概率是 0.9，至少三个为 0.45，至少四个为 0.09。计入拒绝时的校正词或全部通过后的奖励词，期望为 1+0.9+0.45+0.09=2.44。",
          "候选树可以在同一深度试多个分支，但树节点都要消耗验证计算与缓存，最终通常只保留实际路径。仅报告某层候选包含正确词的比例不足以推导端到端收益。对随机生成要明确采用的验证规则，部分方法或配置面向贪心或采用近似接受。",
        ],
      },
      {
        depth: "L3",
        title: "先检查候选来源，再比较服务收益",
        paragraphs: [
          "在有大量复制片段与开放式回答的两个集合上，固定目标模型和输出约束。记录有候选请求比例、每层提出数与通过数、每轮交付数、草拟/验证耗时和两套权重的峰值占用。把无候选、提前 EOS 和预算耗尽纳入统计。",
          "vLLM 0.10.2 文档给出 N-gram 等配置示例。先用该版本支持的方法验证相同输入与采样设置，再分别比较单请求与高并发服务。若验证挤占其他请求的算力，单请求能提速也可能降低满足时限的服务吞吐。",
        ],
        formula: "期望交付 = 1 + a₁ + a₁a₂ + a₁a₂a₃（单链三词、无提前终止）",
      },
    ],
    mentor:
      "草稿能提几个、验证了几个、最终交给用户几个，是三种不同计数。对每个方法把这三列填完整再比较。",
    exercise: {
      question:
        "若第 2 个位置的条件接受率从 0.5 降到 0，第三个位置仍标称 0.2，期望交付变为多少？",
      answer:
        "只有首位置能通过，三项到达概率为 0.9、0、0，期望是 1.9。第三个位置在该链上永远不会到达，其条件统计此时也无法从样本估计。",
    },
    references: [
      { title: "Medusa · 多预测头与树状验证", url: "https://arxiv.org/abs/2401.10774" },
      { title: "EAGLE · 特征层自回归", url: "https://arxiv.org/abs/2401.15077" },
      {
        title: "DeepSeek-V3 技术报告 · Multi-Token Prediction",
        url: "https://arxiv.org/abs/2412.19437",
      },
      {
        title: "vLLM 0.10.2 · 投机解码与 N-gram 配置",
        url: "https://docs.vllm.ai/en/v0.10.2/features/spec_decode.html",
      },
    ],
    papers: ["speculative"],
    lab: studioLab(
      "draft",
      "检索重复前缀得候选 [4,9]，用有理数核对三位置条件接受率对应的期望 2.44。",
    ),
  },
  {
    ...edition,
    id: "disaggregated-prefill",
    title: "把 prefill 和 decode 拆开，缓存过网要多久",
    english: "Prefill–Decode Disaggregation",
    level: "科研",
    minutes: 42,
    prerequisites: ["prefill-decode", "kv-cache"],
    summary:
      "跟踪一条请求从 prefill 池移交给 decode 池的路径，用缓存字节、链路带宽和排队差额估算解耦边界。",
    goals: ["列出移交必须对齐的缓存与元数据", "用链路有效带宽构造可证伪的解耦预测"],
    sections: [
      {
        depth: "L1",
        title: "一个服务为什么分成两组设备",
        paragraphs: [
          "长提示大量并行计算，逐 token 生成反复读取历史。混合部署时，长 prefill 可能拖慢已有请求的下一次输出。DistServe 将两个阶段分配到不同的资源池，使两个池的设备数量、并行与排队策略可以分别选择。代价是请求需要从一个池交给另一个池。",
          "decode 池必须拿到与该前缀一致的各层 KV，并知道请求身份、实际长度、页表映射、模型版本和已采样 token 等所需状态。目标池的物理页号通常独立，跨池迁移必须建立目标侧可读布局。何时可返回首 token 取决于实现中的采样与流式回包位置。",
        ],
      },
      {
        depth: "L2",
        title: "先给网络账单写上单位",
        paragraphs: [
          "仍取 32 层、8 KV 头、头宽 128、FP16。4096 个位置展开后为 512 MiB。若整段都经由同一条连接传输，假定该连接的有效载荷吞吐上限是 32 GiB/s，数据时间下界为 0.5/32 s=15.625 ms。再单列 2 ms 固定准备和映射开销，串行移交至少占 17.625 ms。",
          "假设解耦在关键路径上节约了 25 ms 队列干扰，链路达到上述吞吐上限，新增串行移交恰为 17.625 ms，其余相同，净减 7.375 ms。若仅节约 10 ms，就会净增 7.625 ms。若部分发送与 prefill 重叠，应只计位于关键路径上的未隐藏部分。",
        ],
      },
      {
        depth: "L3",
        title: "切开会不会制造另一条队列",
        paragraphs: [
          "分别记录 prefill 入队、首 token 采样、传输开始结束、decode 可运行与第二个客户端输出。若首 token 已由 P 池发送，移交可能拉长首二词间隔；若客户端等待 D 池就绪，移交会反映在 TTFT。两者报告的 TTFT 可能不同，需明确打点。",
          "在相同 GPU 总预算和到达分布上比较混合部署与分离部署。用多个输入/输出长度比例重放，记录两池占用、通信并发、P/D 各自等待和同时满足两类延迟目标的请求数。网络竞争、KV 分片重排或过量给某池配卡都可能翻转排序。",
        ],
      },
    ],
    mentor:
      "画出第二个 token 的最长依赖路径。只有真的坐落在这条路径上的传输时间，才应完整加进用户可见时延。",
    exercise: {
      question:
        "当前每秒抵达 80 条同样的请求，全部传 512 MiB，所有移交都经过同一条有效载荷吞吐上限为 32 GiB/s 的链路。即使能重叠，本例稳态能接住吗？",
      answer:
        "载荷需求为 80×0.5=40 GiB/s，已超过 32 GiB/s。屏蔽单次延迟无法弥补长期总流量缺口，若持续输入，传输队列会增长。",
    },
    references: [
      {
        title: "DistServe · OSDI 2024 原论文",
        url: "https://www.usenix.org/conference/osdi24/presentation/zhong-yinmin",
      },
    ],
    lab: studioLab(
      "disaggregate",
      "按二进制容量单位复算 512 MiB、15.625 ms 和单次串行移交 17.625 ms。",
    ),
  },
  {
    ...edition,
    id: "edge-inference",
    title: "一部手机能装下模型，为何持续生成仍会变慢",
    english: "On-Device Inference, Memory and Energy",
    level: "进阶",
    minutes: 42,
    prerequisites: ["quantized-linear", "prefill-decode"],
    summary:
      "从权重、KV 与临时张量算出内存余量，追踪落在 CPU 的算子，再用持续生成区间计算焦耳每 token。",
    goals: [
      "列出运行时峰值构成和委托回退路径",
      "分别测冷启动首词、稳态输出和热降频后的能效",
    ],
    sections: [
      {
        depth: "L1",
        title: "文件大小只回答能否下载",
        paragraphs: [
          "在端侧统一内存系统上，权重之外还要容纳运行时、KV、激活、临时缓冲以及其他应用。假设本应用能实际使用 4096 MiB，同时存活的权重 2048、KV 768、激活与工作区 512、运行时 256 MiB，余量仅 512 MiB。设备标称内存与应用进程的可用额度要分开。",
          "以 ExecuTorch 的流程为例，先导出适合的计算图，再将支持的子图委托给设备后端。遇到不支持的算子时，图可能拆成多个分区，部分走通用内核。CPU/NPU 或 CPU/GPU 之间的等待和布局变换，可能比一个单独算子的计算更昂贵。",
        ],
      },
      {
        depth: "L2",
        title: "同一段输出，要记两种能量",
        paragraphs: [
          "假定 20 秒产生 100 个输出 token，该时段整机平均功率 4 W，相同状态的空闲基线 1 W。总能量为 80 J，即 0.8 J/token。扣空闲后的增量能量为 (4−1)×20/100=0.6 J/token。二者的测量边界不同，应分别标注。",
          "记录开始时刻、是否加载权重、首 token 和完成时刻。冷启动包含文件加载、解包、图或后端编译。第二次调用可能复用这些状态。分开比较冷启动、热机单轮、持续运行数分钟后的分位数，才能看见温控和频率调整。",
        ],
      },
      {
        depth: "L3",
        title: "判断是回退、温控还是内存压力",
        paragraphs: [
          "固定模型、提示词、输出上限与显示亮度，保存设备型号、系统版本、供电方式和环境温度。查看分区或 delegate 日志、每个算子真实落点、跨分区拷贝，并在固定时间窗记录热状态、峰值内存、token/s 和能耗。Android Thermal API 可用来观察系统给出的热状态或热余量，具体设备支持程度需实查。",
          "若前几秒很快，数分钟后稳态变慢，同时热状态上升，热约束是可测试的解释。若温度平稳但某个形状立即回退，先查导出算子与 backend 覆盖。若长上下文才使进程被终止，画出 KV 增长与运行时峰值。一次桌面模拟不能代替目标设备上的这些证据。",
        ],
      },
    ],
    mentor:
      "单独保存第一次与第十分钟的数据，它们回答不同问题。只有把能量、输出 token 和设备状态对齐到同一个窗口，J/token 才便于比较。",
    exercise: {
      question:
        "其他量不变，预计长上下文额外增加 640 MiB KV。按当前可用额度够吗？减少 128 MiB 权重就一定能稳定运行吗？",
      answer:
        "原有余量 512 MiB，增加 640 MiB 后缺 128 MiB。恰好减掉 128 MiB 只在这个静态账面达到上限，还应检查加载瞬间副本、临时分配和系统波动带来的峰值。",
    },
    references: [
      {
        title: "ExecuTorch · 导出、后端分区与执行",
        url: "https://docs.pytorch.org/executorch/stable/intro-how-it-works.html",
      },
      {
        title: "Android Developers · Thermal API 与热状态",
        url: "https://developer.android.com/games/optimize/adpf/thermal",
      },
    ],
    lab: studioLab(
      "edge",
      "固定输入下得到 512 MiB 余量、0.8 总 J/token 与 0.6 增量 J/token。电量和温度属于假设输入。",
    ),
  },
  {
    ...edition,
    id: "serving-goodput",
    title: "同样每秒完成两条请求，有多少条真正达标",
    english: "Serving SLOs, Goodput and Load Tests",
    level: "科研",
    minutes: 39,
    prerequisites: ["continuous-batching", "vllm-diagnostics"],
    summary:
      "逐行核算一个同时限制首词与输出间隔的服务目标，比较 offered load、完成率和达标吞吐。",
    goals: [
      "用同一请求上的多个条件计算 goodput",
      "设计不掩盖排队和失败的开放式负载实验",
    ],
    sections: [
      {
        depth: "L1",
        title: "完成一次，与准时完成一次",
        paragraphs: [
          "用户可能既要求首词在 100 ms 内出现，又要求后续输出平均间隔不超过 20 ms。对一条请求把这两个条件同时判断，再加上请求成功，才得到达标标记。分别算出 TTFT 合格率与 TPOT 合格率，再直接相乘，只有在满足相应独立假设时才有效。",
          "本课以固定到达组为统计单位，五条请求全在一个 2 秒观测窗内提交且已得到终态，成功条目都有至少两个输出 token。给每条记录保存成功状态、TTFT 与单请求 TPOT。失败即计为未达标，避免把失败从分母删除。",
        ],
      },
      {
        depth: "L2",
        title: "拿五行记录，算三种速率",
        paragraphs: [
          "下表第一、四条同时达标。因此 offered load=5/2=2.5 req/s，完成吞吐按成功计为 4/2=2 req/s，goodput 为 2/2=1 req/s，达标比例为 2/5=40%。这个 TPOT 是相邻间隔的平均值，若业务要求每个流式间隔都达标，应把条件改成最大间隔等相应定义。",
        ],
        table: {
          headings: ["请求", "TTFT ms", "TPOT ms", "状态"],
          rows: [
            ["0", "70", "18", "通过"],
            ["1", "90", "25", "输出太慢"],
            ["2", "110", "12", "首词太慢"],
            ["3", "80", "19", "通过"],
            ["4", "—", "—", "失败"],
          ],
        },
      },
      {
        depth: "L3",
        title: "提高请求率直到服务承诺开始失效",
        paragraphs: [
          "用开放式到达流按预定时刻发请求，分别跑多个到达率。闭环客户端常等上一条结束后才发送下一条，当服务卡住时实际输入也减慢，可能掩盖排队。记录计划、真实发送、首个非空输出、最后输出、超时与取消。测试平台自身若跟不上发包，标明实际 offered load。DistServe 用负载扫描估计在规定达标比例下每张 GPU 能持续服务的最高到达率。计算这个容量指标需要记录 GPU 数并扫描多个负载点。前面 1 req/s 只计当前窗口内达标完成的请求。",
          "固定模型质量、提示与生成长度分布、缓存状态和总资源，报告延迟分位数、吞吐、达标比例和独立重复结果。若最后一批请求还在运行，注明窗口归属并追踪终态或按统一截止规则判定。若只输出一枚 token，TPOT 无定义，要在实验前明确这组请求的达标规则。",
        ],
      },
    ],
    mentor:
      "把达标条件先写成一行逐请求谓词，再求和。边界里的超时、取消、空输出与单 token 请求都需要有约定。",
    exercise: {
      question:
        "若只把 TPOT 门限放宽到 25 ms，使用小于等于门限，其他条件一致，goodput 变多少？",
      answer:
        "请求 1 也达标，成功满足两项目标共有三条。goodput=3/2=1.5 req/s。容量是否足以承载更高到达率，还需继续运行负载阶梯。",
    },
    references: [
      {
        title: "DistServe · 用同时满足延迟要求的请求定义服务能力",
        url: "https://www.usenix.org/conference/osdi24/presentation/zhong-yinmin",
      },
      {
        title: "NVIDIA NIM Benchmarking · 客户端时延与吞吐",
        url: "https://docs.nvidia.com/nim/benchmarking/llm/metrics",
      },
    ],
    lab: studioLab(
      "goodput",
      "五条请求中四条成功，两条同时满足两个门限。两秒窗口 goodput=1 req/s。",
    ),
  },
];
