// Topic correspondence, checked against the public AIInfraGuide navigation on 2026-11-28.
export const readingMap = [
  {
    group: "学习路线",
    entries: [
      {
        topic: "学习起点与进阶选择",
        source: "https://caomaolufei.github.io/AIInfraGuide/guides/ai-infra学习路线",
        courses: ["environment", "pointers", "experiment-design"],
      },
    ],
  },
  {
    group: "前置基础",
    entries: [
      {
        topic: "集群互联与通信库",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/communication/collective-communication-primer",
        courses: ["rdma-path", "nccl-source"],
      },
      {
        topic: "GPU 的执行与存储",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/gpu/gpu-basics",
        courses: ["gpu-architecture", "cuda-memory"],
      },
      {
        topic: "GPU 代际与可移植性",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/gpu/nvidia-gpu-evolution",
        courses: ["gpu-generations", "cuda-fatbinary"],
      },
      {
        topic: "PyTorch 第一次完整训练",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/pyroch/pytorch框架入门",
        courses: ["tensors", "reverse-autograd", "lm-training-step"],
      },
      {
        topic: "模型结构与系统开销",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/transformer/31-ai-infra工程师为什么必须懂transformer",
        courses: ["decoder-block", "roofline"],
      },
      {
        topic: "模型全链路与代码",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/transformer/32-transformer全貌及代码实现",
        courses: ["decoder-block", "lm-training-step"],
      },
      {
        topic: "注意力与因果可见性",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/transformer/33-self-attention机制深入理解",
        courses: ["decoder-block", "online-softmax", "attention-variants-mla"],
      },
      {
        topic: "前馈层的门控与宽度",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/transformer/34-transformer前馈网络ffn深入理解",
        courses: ["gated-ffn"],
      },
      {
        topic: "位置编码与增量解码",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/transformer/35-transformer位置编码深入理解",
        courses: ["rotary-position", "decoder-block"],
      },
      {
        topic: "归一化与残差",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/transformer/36-layernorm与残差连接深入理解",
        courses: ["normalization", "residual-jacobian"],
      },
      {
        topic: "解码块组装",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/transformer/37-transformer-decoder-block完整解析",
        courses: ["decoder-block"],
      },
      {
        topic: "自回归循环与采样",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/transformer/38-从transformer到llm自回归生成深入理解",
        courses: ["sampling-policy", "prefill-decode"],
      },
      {
        topic: "分词和嵌入",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/transformer/39-tokenization与词嵌入",
        courses: ["tokenizer-bpe", "embedding-tie"],
      },
      {
        topic: "Transformer 入门",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/transformer/transformer架构快速入门",
        courses: ["tensors", "decoder-block"],
      },
      {
        topic: "系统编程基础",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/第1章-编程语言基础",
        courses: ["pointers", "cpu-locality", "environment"],
      },
      {
        topic: "张量数学与数值分析",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/第2章-数学基础",
        courses: ["tensors", "reverse-autograd", "mixed-precision"],
      },
      {
        topic: "模型组件总览",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/第3章-transformer架构详解",
        courses: ["decoder-block", "gated-ffn", "attention-variants-mla"],
      },
      {
        topic: "张量框架与自动微分",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/第4章-pytorch框架",
        courses: ["tensors", "reverse-autograd"],
      },
      {
        topic: "硬件层次",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/第5章-gpu硬件概论",
        courses: ["gpu-architecture", "gpu-generations"],
      },
      {
        topic: "集合通信入门",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/prerequisites/模块一-前置知识/第6章-集合通信基础",
        courses: ["collectives", "collective-cost"],
      },
    ],
  },
  {
    group: "CUDA 与算子",
    entries: [
      {
        topic: "工具链与目标架构",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/11-cuda开发环境搭建",
        courses: ["environment", "cuda-fatbinary"],
      },
      {
        topic: "线程层级与索引",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/12-cuda编程模型",
        courses: ["cuda-model"],
      },
      {
        topic: "设备内存空间",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/13-cuda内存模型",
        courses: ["cuda-memory"],
      },
      {
        topic: "向量加法的边界",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/14-第一个实用kernel",
        courses: ["grid-stride-add"],
      },
      {
        topic: "warp 执行与调度",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/21-warp与执行模型",
        courses: ["warp-scheduler"],
      },
      {
        topic: "全局访存和共享内存",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/22-内存访问优化",
        courses: ["memory-access", "shared-transpose"],
      },
      {
        topic: "资源限制与驻留率",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/23-occupancy与资源分配",
        courses: ["occupancy-limits"],
      },
      {
        topic: "同步和原子操作",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/24-同步与原子操作",
        courses: ["block-barriers", "atomic-publication"],
      },
      {
        topic: "归约边界与优化",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/31-cuda-reduce算子优化",
        courses: ["reduce", "warp-tail-reduction"],
      },
      {
        topic: "GEMM 分块优化",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/41-cuda-gemm算子性能优化",
        courses: ["gemm-hierarchy", "gemm-pipeline"],
      },
      {
        topic: "稳定的行 softmax 与 CUDA 归约",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/51-cuda-softmax朴素实现优化",
        courses: ["row-softmax", "warp-tail-reduction", "online-softmax"],
      },
      {
        topic: "分块合并 softmax",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/52-cuda-online-softmax实现",
        courses: ["online-softmax", "attention-io-tiling"],
      },
      {
        topic: "FlashAttention 的 IO",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/61-flashattention-v1详解",
        courses: ["attention-io-tiling"],
      },
      {
        topic: "FlashAttention-2 的分工",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/62-flashattention-v2详解",
        courses: ["attention-warp-partition"],
      },
      {
        topic: "Triton 编程",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/71-triton编程框架",
        courses: ["triton"],
      },
      {
        topic: "CUDA 第一条开发路线",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/cuda编程入门指南",
        courses: ["cuda-model", "grid-stride-add"],
      },
      {
        topic: "编写与调试 kernel",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/第1章-cuda编程入门",
        courses: ["grid-stride-add", "cuda-fatbinary"],
      },
      {
        topic: "性能调优入门",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/第2章-cuda性能优化基础",
        courses: ["roofline", "occupancy-limits"],
      },
      {
        topic: "规约算子",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/第3章-经典算子实现-reduce",
        courses: ["reduce", "warp-tail-reduction"],
      },
      {
        topic: "矩阵乘",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/第4章-经典算子实现-gemm",
        courses: ["gemm", "mma-precision"],
      },
      {
        topic: "归一化与融合",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/第5章-经典算子实现-softmax与算子融合",
        courses: ["online-softmax", "fusion-legality"],
      },
      {
        topic: "注意力算子设计",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/第6章-attention算子",
        courses: ["attention-io-tiling", "attention-warp-partition"],
      },
      {
        topic: "AI 编译与后端",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/第7章-ai编译器",
        courses: ["triton", "fusion-legality", "ptx-sass"],
      },
      {
        topic: "性能分析工具链",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/cuda/模块二-cuda编程与算子优化/第8章-性能分析工具链",
        courses: ["trace-critical-path", "profiler-counters"],
      },
    ],
  },
  {
    group: "分布式训练",
    entries: [
      {
        topic: "显存账本与并行维度",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/11-分布式训练总论",
        courses: ["optimizer-state", "parallel-strategies"],
      },
      {
        topic: "分布式启动与验证",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/12-环境搭建与分布式启动",
        courses: ["backend-check", "pytorch-ddp"],
      },
      {
        topic: "集合原语与环算法",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/21-集合通信原语详解",
        courses: ["collectives", "collective-cost"],
      },
      {
        topic: "优化器状态与更新",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/31-优化器原理与显存开销分析",
        courses: ["optimizer-state"],
      },
      {
        topic: "数据并行与样本分配",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/41-数据并行详解",
        courses: ["distributed-sampler", "pytorch-ddp"],
      },
      {
        topic: "PyTorch 多进程训练",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/42-pytorch-数据并行从原理到实战",
        courses: ["pytorch-ddp", "gradient-accumulation"],
      },
      {
        topic: "稀疏专家与通信",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/第10章-moe并行",
        courses: ["moe-routing", "expert-placement"],
      },
      {
        topic: "混合并行进程组",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/第11章-3d并行与混合并行策略",
        courses: ["process-groups", "parallel-folding"],
      },
      {
        topic: "分布式训练全景",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/第1章-分布式训练总论",
        courses: ["parallel-strategies", "auto-parallel"],
      },
      {
        topic: "通信代价与同步",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/第2章-集合通信原语",
        courses: ["collectives", "nccl-source"],
      },
      {
        topic: "优化器与内存",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/第3章-优化器",
        courses: ["optimizer-state", "zero-offload"],
      },
      {
        topic: "数据并行家族",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/第4章-数据并行",
        courses: ["pytorch-ddp", "zero-fsdp"],
      },
      {
        topic: "状态分片与卸载",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/第5章-zero系列",
        courses: ["zero-fsdp", "zero-offload"],
      },
      {
        topic: "张量与序列并行",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/第6章-张量并行与序列并行",
        courses: [
          "tensor-parallel-linear",
          "sequence-context",
          "sequence-context-parallel",
        ],
      },
      {
        topic: "流水线训练",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/第7章-流水线并行",
        courses: ["pipeline", "interleaved-pipeline"],
      },
      {
        topic: "低精度与激活重算",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/第8章-混合精度与显存优化",
        courses: ["mixed-precision", "activation-checkpointing"],
      },
      {
        topic: "长序列并行",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/distributed/模块三-分布式训练/第9章-长序列训练与上下文并行",
        courses: ["ring-attention", "sequence-context-parallel"],
      },
    ],
  },
  {
    group: "推理系统",
    entries: [
      {
        topic: "预填充与逐词生成",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第1章-llm推理基础/11-llm推理基础",
        courses: ["prefill-decode"],
      },
      {
        topic: "启动推理服务",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第1章-llm推理基础/12-vllm快速入门",
        courses: ["deployment-rehearsal", "vllm-diagnostics"],
      },
      {
        topic: "推理基本指标",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第1章-llm推理基础/第1章-llm推理基础",
        courses: ["prefill-decode", "serving-goodput"],
      },
      {
        topic: "分页注意力",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第2章-推理引擎核心技术/21-pagedattention",
        courses: ["paged-attention-cow", "kv-cache"],
      },
      {
        topic: "连续批处理",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第2章-推理引擎核心技术/22-continuous-batching",
        courses: ["continuous-batching"],
      },
      {
        topic: "前缀复用与树索引",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第2章-推理引擎核心技术/23-prefix-cache-与-radixattention",
        courses: ["prefix-radix-cache"],
      },
      {
        topic: "分块预填充与预算",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第2章-推理引擎核心技术/24-chunked-prefill-与统一调度",
        courses: ["prefill-token-budget"],
      },
      {
        topic: "注意力后端与图捕获",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第2章-推理引擎核心技术/25-attention-后端与图优化",
        courses: ["graph-capture-sampling", "backend-dispatch"],
      },
      {
        topic: "引擎调度与内存",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第2章-推理引擎核心技术/第2章-推理引擎核心技术",
        courses: ["continuous-batching", "kv-cache"],
      },
      {
        topic: "轻量推理引擎的分层",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第3章-nano-vllm源码解读/31-项目全景与四层架构",
        courses: ["nano-engine-lifecycle"],
      },
      {
        topic: "入口配置与生成循环",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第3章-nano-vllm源码解读/32-配置入口与推理主循环",
        courses: ["nano-engine-lifecycle", "nano-model-runner"],
      },
      {
        topic: "模型骨架与核心算子",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第3章-nano-vllm源码解读/33-模型与核心算子",
        courses: ["nano-model-runner", "decoder-block"],
      },
      {
        topic: "KV 物理块管理",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第3章-nano-vllm源码解读/34-kvcache与blockmanager",
        courses: ["nano-block-manager"],
      },
      {
        topic: "调度器与请求状态",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第3章-nano-vllm源码解读/35-scheduler与连续批处理",
        courses: ["nano-scheduler"],
      },
      {
        topic: "执行器、CUDA Graph 与计时",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第3章-nano-vllm源码解读/36-modelrunner引擎循环与性能",
        courses: ["nano-model-runner", "graph-capture-sampling"],
      },
      {
        topic: "从源码读懂引擎",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第3章-nano-vllm源码解读/第3章-nano-vllm源码解读",
        courses: ["nano-engine-lifecycle", "nano-scheduler"],
      },
      {
        topic: "量化参数与粒度",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第4章-量化/41-量化基础",
        courses: ["quantized-linear"],
      },
      {
        topic: "激活与权重联合量化",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第4章-量化/42-w8a8与smoothquant",
        courses: ["smoothquant-w8a8"],
      },
      {
        topic: "低比特权重",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第4章-量化/43-weight-only-int4",
        courses: ["gptq-awq", "quantized-linear"],
      },
      {
        topic: "缓存量化",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第4章-量化/44-kv-cache量化",
        courses: ["quantized-kv-cache"],
      },
      {
        topic: "低精度浮点格式",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第4章-量化/45-fp8与nvfp4-mxfp4",
        courses: ["fp4-fp8-formats"],
      },
      {
        topic: "量化模型选型与部署",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第4章-量化/46-量化选型与vllm实战",
        courses: ["gptq-awq", "serving-ablation"],
      },
      {
        topic: "量化的空间与质量",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第4章-量化/第4章-量化",
        courses: ["quantized-linear", "ppl-evaluation"],
      },
      {
        topic: "保分布的投机解码",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第5章-speculative-decoding/51-投机解码核心原理",
        courses: ["speculative-decoding"],
      },
      {
        topic: "草稿产生方式",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第5章-speculative-decoding/52-draft模型与无模型方案",
        courses: ["draft-model-families"],
      },
      {
        topic: "多候选与特征预测",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第5章-speculative-decoding/53-medusa与eagle",
        courses: ["draft-model-families"],
      },
      {
        topic: "投机收益条件",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第5章-speculative-decoding/54-收益边界与限制",
        courses: ["speculative-decoding", "serving-ablation"],
      },
      {
        topic: "投机解码服务对照",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第5章-speculative-decoding/55-vllm投机解码实战",
        courses: ["serving-ablation"],
      },
      {
        topic: "提出、验证与回退",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第5章-speculative-decoding/第5章-speculative-decoding",
        courses: ["speculative-decoding"],
      },
      {
        topic: "分布式推理布局",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第6章-分布式推理/61-推理并行策略总览",
        courses: ["inference-tp", "inference-pipeline", "replica-expert-serving"],
      },
      {
        topic: "张量并行推理",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第6章-分布式推理/62-张量并行推理",
        courses: ["inference-tp"],
      },
      {
        topic: "流水线推理",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第6章-分布式推理/63-流水线并行推理",
        courses: ["inference-pipeline"],
      },
      {
        topic: "数据副本与专家并行",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第6章-分布式推理/64-数据并行与专家并行",
        courses: ["replica-expert-serving"],
      },
      {
        topic: "多节点推理",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第6章-分布式推理/65-多节点部署",
        courses: ["multinode-serving"],
      },
      {
        topic: "分布式服务参数与校验",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第6章-分布式推理/66-vllm分布式部署实战",
        courses: ["multinode-serving", "deployment-rehearsal"],
      },
      {
        topic: "推理并行策略比较",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第6章-分布式推理/第6章-分布式推理",
        courses: ["inference-tp", "replica-expert-serving"],
      },
      {
        topic: "预填充与解码分离",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第7章-pd解耦架构/第7章-pd解耦架构",
        courses: ["disaggregated-prefill"],
      },
      {
        topic: "服务容量与运维",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第8章-生产部署与运维/第8章-生产部署与运维",
        courses: ["serving-goodput", "vllm-diagnostics"],
      },
      {
        topic: "端侧执行约束",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第9章-端侧推理/91-端侧推理基础",
        courses: ["edge-inference"],
      },
      {
        topic: "端侧部署与评测",
        source:
          "https://caomaolufei.github.io/AIInfraGuide/inference/模块四-推理优化/第9章-端侧推理/第9章-端侧推理",
        courses: ["edge-inference"],
      },
    ],
  },
];
