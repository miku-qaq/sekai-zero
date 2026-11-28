import type { Book } from "./types.ts";
export const servingBook: Book = {
  id: "serving",
  title: "推理系统选读",
  domain: "训练后的模型",
  project: "training",
  intro:
    "复用已经学过的模型表示、内存和通信知识，按一次请求的生命期阅读已有推理专题。这里保留训练教材之外的选读入口。",
  outcome:
    "能区分训练与推理的状态、解释缓存与调度的互相制约，并按请求口径比较部署方案。",
  parts: [
    {
      title: "跟随请求进入执行引擎",
      chapters: [
        {
          id: "request",
          title: "从输入 token 到可复用的前缀",
          lead: "训练时一次使用序列的许多位置计算损失。生成时，下一个 token 必须等待上一个位置产生输出，服务系统因此要为每条尚未完成的请求保留一部分中间状态。",
          concepts: ["prefill", "decode", "KV cache", "前缀共享", "写时复制"],
          lessons: [
            "prefill-decode",
            "kv-cache",
            "continuous-batching",
            "prefix-radix-cache",
            "paged-attention-cow",
            "prefill-token-budget",
            "nano-engine-lifecycle",
            "nano-scheduler",
            "nano-block-manager",
            "nano-model-runner",
            "graph-capture-sampling",
            "vllm-diagnostics",
            "attention-variants-mla",
          ],
          sources: [
            { title: "PagedAttention 原论文", url: "https://arxiv.org/abs/2309.06180" },
          ],
          sections: [
            {
              title: "先保留一层模型的状态",
              paragraphs: [
                "设一层有 2 个 KV 头、每头 4 个特征、每个标量占 2 字节。每个 token 同时写 K 与 V，需要 2×2×4×2=32 字节。十个 token 的逻辑 KV 是 320 字节；若分配单位为每块四个 token，需三块即 384 字节。模型还有多层、请求可能共享前缀，物理占用要把这些条件带回账本。",
                "共享前缀块时，两个请求可以引用同一份只读内容。一条分支要改写尚未填满的共享尾块时需另行分配并复制有效部分，再追加自己的 token。这时比较的是块表与引用计数，不只是一条连续数组的长度。",
              ],
            },
            {
              title: "将调度决策落到一个迭代",
              paragraphs: [
                "先填入请求的上下文，再逐步产生新 token。长 prefill 若占满当前迭代的 token 预算，已在 decode 的短请求可能等得更久。连续批处理允许结束的请求退场、新请求进入，代价是每步活跃集合和缓存映射改变。沿引擎、调度器、块管理器和模型运行器的专题依次读一次调用。",
              ],
            },
          ],
          summary: "先区分逻辑 token 与物理槽位，再追踪活跃请求和块的所有权。",
          exercise: {
            question: "若相同的三块完全由两个读者共享，应把 384 字节算几次？",
            answer:
              "设备物理分配按不同块计一次；逐请求逻辑需求分别记录。发生写时复制后再加新增块。",
          },
          task: "在 KV 缓存专题画出两条共享前缀的请求，分别在追加和释放后核对引用计数。",
        },
        {
          id: "measure",
          title: "量化、并行与逐请求的服务指标",
          lead: "知道每步在做什么后，才能判断部署改动影响的是容量、某一类请求的延迟，还是整个服务的有效吞吐。",
          concepts: ["TTFT", "TPOT", "量化元数据", "推测解码", "goodput"],
          lessons: [
            "quantized-linear",
            "smoothquant-w8a8",
            "quantized-kv-cache",
            "fp4-fp8-formats",
            "gptq-awq",
            "sampling-policy",
            "speculative-decoding",
            "draft-model-families",
            "inference-tp",
            "inference-pipeline",
            "replica-expert-serving",
            "multinode-serving",
            "deployment-rehearsal",
            "serving-ablation",
            "disaggregated-prefill",
            "edge-inference",
            "serving-goodput",
          ],
          sources: [
            {
              title: "DistServe 原论文",
              url: "https://www.usenix.org/conference/osdi24/presentation/zhong-yinmin",
            },
          ],
          sections: [
            {
              title: "两条请求可能给出三种平均数",
              paragraphs: [
                "A 输出三个 token，首个后两个间隔为 2 与 4 ms；B 输出两个 token，间隔为 12 ms。A、B 的逐请求 TPOT 是 3、12 ms，两请求等权为 7.5 ms，所有间隔合并求平均为 6 ms。只输出一个 token 时没有后续间隔，要把缺失值与零区分。批量流式分包还会混淆客户端的逐 token 到达时刻。",
              ],
            },
            {
              title: "一次改动一次对照",
              paragraphs: [
                "量化权重时除 payload 外还要算分组的 scale、对齐和工作区，使用同一任务检验质量。推测解码先提出一段候选再验证，节省多少时间取决于接受长度与草稿成本。拆分 prefill 和 decode 后要搬运 KV，即使两个阶段能分别扩容，也要把边上的传输放回请求的完成时间。",
                "若以满足延迟目标的请求数定义 goodput，应先写出阈值和负载。比较两个服务版本时记录到达时刻、输入输出长度、采样设置与完成状态，同样总吞吐可能掩盖完全不同的尾延迟。",
              ],
            },
          ],
          summary:
            "以真实负载与请求为单位，同时记录质量、容量、延迟和吞吐，再选择并行与服务方案。",
          exercise: {
            question:
              "将上例较长请求 A 的两个间隔都重复一次，哪一个平均数可能保持不变？",
            answer:
              "A 自身的平均仍是 3，因此两请求等权平均仍是 7.5；合并间隔的权重则变化。",
          },
          task: "在服务消融专题选择一种量化或切分策略，以相同请求序列填写基线与候选表，再从测量契约专题核对分母。",
        },
      ],
    },
  ],
};
