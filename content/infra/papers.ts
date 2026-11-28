export interface Paper {
  id: string;
  name: string;
  year: number;
  venue: string;
  topic: string;
  url: string;
  mechanism: string;
  experiment: string;
  limit: string;
  related: string[];
  lesson: string;
  code?: string;
}
export const papers: Paper[] = [
  {
    id: "flashattention",
    name: "FlashAttention",
    year: 2022,
    venue: "NeurIPS",
    topic: "注意力与访存",
    url: "https://arxiv.org/abs/2205.14135",
    mechanism:
      "利用分块和可合并的 softmax 统计量，在片上累计输出，减少注意力矩阵在 HBM 的读写。",
    experiment: "固定头宽、掩码和序列长度，核对输出与梯度，再读显存流量和端到端耗时。",
    limit: "确切注意力仍保留二次量级的主要算术工作，IO 收益随层级容量与形状变化。",
    related: ["gqa", "pagedattention"],
    lesson: "attention-io-tiling",
  },
  {
    id: "gqa",
    name: "GQA",
    year: 2023,
    venue: "EMNLP",
    topic: "注意力与访存",
    url: "https://aclanthology.org/2023.emnlp-main.298/",
    mechanism:
      "将多组 query 头映射到较少的 key/value 头，减少自回归解码里按历史位置增长的缓存。",
    experiment: "对照 MHA、GQA、MQA 的头数、uptraining 方案、生成质量与延迟。",
    limit: "缓存比例可由头数估算，权重转换后的任务质量和硬件速度需要分别验证。",
    related: ["flashattention", "pagedattention"],
    lesson: "decoder-block",
  },
  {
    id: "pagedattention",
    name: "PagedAttention / vLLM",
    year: 2023,
    venue: "SOSP",
    topic: "推理服务",
    url: "https://arxiv.org/abs/2309.06180",
    mechanism:
      "将逻辑 token 块映射到物理 KV 块，按需增长并支持共享，在固定显存中容纳更多在途请求。",
    experiment: "读吞吐曲线时同时核实请求长度分布、生成策略、页大小和延迟要求。",
    limit: "分页会留下尾块空闲并需要寻址。可服务请求数还受权重、工作区和调度策略制约。",
    related: ["gqa", "sglang", "distserve"],
    lesson: "paged-attention-cow",
  },
  {
    id: "speculative",
    name: "Fast Inference from Transformers via Speculative Decoding",
    year: 2023,
    venue: "ICML",
    topic: "推理服务",
    url: "https://proceedings.mlr.press/v202/leviathan23a.html",
    mechanism:
      "用廉价模型提出若干候选，目标模型并行验证，在拒绝处校正采样以恢复目标分布。",
    experiment:
      "把草稿开销、接受长度分布和目标模型一次验证的成本并列，与同模型单步生成对照。",
    limit:
      "分布保持需要正确的候选概率与拒绝修正，即使接受率较高，草稿和验证开销也可能抵消收益。",
    related: ["gqa", "distserve"],
    lesson: "speculative-decoding",
  },
  {
    id: "distserve",
    name: "DistServe",
    year: 2024,
    venue: "OSDI",
    topic: "推理服务",
    url: "https://www.usenix.org/conference/osdi24/presentation/zhong-yinmin",
    mechanism:
      "将 prefill 和 decode 分给不同资源，按首词和逐词服务目标选择并行与放置方案。",
    experiment:
      "在相同到达轨迹上比较同时满足两项延迟要求的请求率，并列出跨阶段 KV 传输开销。",
    limit: "两池配比与互联条件影响交接成本，长短请求混合程度会改变最优分配。",
    related: ["pagedattention", "sglang"],
    lesson: "disaggregated-prefill",
  },
  {
    id: "sglang",
    name: "SGLang",
    year: 2024,
    venue: "NeurIPS",
    topic: "推理服务",
    url: "https://arxiv.org/abs/2312.07104",
    mechanism:
      "为结构化语言模型程序组织执行，借助 RadixAttention 管理可共享的前缀缓存。",
    experiment:
      "分别构造几乎无共享与大量共享的 prompt，比较可复用 token 数、排队及首词延迟。",
    limit: "复用依赖相同前缀与兼容的模型和执行状态，工作负载的重复率会改变结论。",
    related: ["pagedattention", "distserve"],
    lesson: "prefix-radix-cache",
  },
  {
    id: "gshard",
    name: "GShard",
    year: 2021,
    venue: "ICLR",
    topic: "路由与放置",
    url: "https://openreview.net/forum?id=qrwe7XHTmYb",
    mechanism:
      "用分片标注描述张量分布，由编译器插入数据移动。分组 Top-2 路由使每组 token 的计算与容量可控。",
    experiment:
      "读多语言翻译实验时，分别追踪模型总参数、每个 token 激活的专家数和 TPU 数量。",
    limit:
      "分组和容量限制会改变实际参与专家计算的 token 数。迁移到 GPU 时须重新检查网络与内核。",
    related: ["switch", "base"],
    lesson: "moe-routing",
  },
  {
    id: "base",
    name: "BASE Layers",
    year: 2021,
    venue: "ICML",
    topic: "路由与放置",
    url: "https://proceedings.mlr.press/v139/lewis21a.html",
    code: "https://github.com/facebookresearch/fairseq/blob/3d262bb25690e4eb2e7d3c1309b1e9c406ca4b99/fairseq/modules/base_layer.py",
    mechanism:
      "训练时用线性分配问题把 token 分给专家，在每个专家接收相同数量 token 的约束下提高总匹配分数。",
    experiment:
      "比较均衡约束、分配求解开销与语言建模质量。单看专家直方图会漏掉求解成本。",
    limit: "负载约束改变分配决策。相同专家计数也可能对应不同跨机流量。",
    related: ["switch"],
    lesson: "moe-routing",
  },
  {
    id: "fastmoe",
    name: "FastMoE",
    year: 2021,
    venue: "arXiv 预印本",
    topic: "运行时与通信",
    url: "https://arxiv.org/abs/2103.13262",
    code: "https://github.com/laekov/fastmoe/blob/55af4f98eee087cf5b3aac34318abf80c3bcbafd/fmoe/layers.py",
    mechanism:
      "将 PyTorch 中的门控和专家与分布式 token 交换连接，让不同设备持有不同专家。",
    experiment:
      "沿着框架示例检查 gate 输出、数据发送、专家执行和恢复 token 顺序四个边界。",
    limit: "单个专家的矩阵乘效率和各 rank 收到的工作量都影响扩展曲线。",
    related: ["fastermoe"],
    lesson: "moe-routing",
  },
  {
    id: "switch",
    name: "Switch Transformers",
    year: 2022,
    venue: "JMLR",
    topic: "路由与放置",
    url: "https://jmlr.org/papers/v23/21-0998.html",
    code: "https://github.com/tensorflow/mesh/blob/e6798a2610a2c2f4c4cd236d8214422cb1ecc00a/mesh_tensorflow/transformer/moe.py",
    mechanism:
      "每个 token 选择一个专家；容量和辅助均衡损失分别约束执行形状与路由学习。",
    experiment: "在相同训练预算下，同时读容量因子、溢出比例、质量与吞吐。",
    limit: "Top-1 简化每个 token 的路径，热门专家仍可能溢出。",
    related: ["gshard", "base", "megablocks"],
    lesson: "moe-routing",
  },
  {
    id: "fastermoe",
    name: "FasterMoE",
    year: 2022,
    venue: "PPoPP",
    topic: "运行时与通信",
    url: "https://ppopp22.sigplan.org/details/PPoPP-2022-main-conference/20/FasterMoE-Modeling-and-Optimizing-Training-of-Large-Scale-Dynamic-Pre-Trained-Models",
    code: "https://github.com/laekov/fastmoe/tree/55af4f98eee087cf5b3aac34318abf80c3bcbafd/fmoe/fastermoe",
    mechanism:
      "用性能模型分析负载，按代价给热点专家建立临时副本，并通过细粒度调度重叠通信与计算。",
    experiment:
      "把 shadowing、调度和拓扑感知门控分别消融；固定路由轨迹后比较最慢 rank 的时间。",
    limit: "复制参数和合并梯度有成本。热点持续时间会改变收支平衡点。",
    related: ["fastmoe", "lina"],
    lesson: "moe-routing",
  },
  {
    id: "deepspeed-moe",
    name: "DeepSpeed-MoE",
    year: 2022,
    venue: "ICML",
    topic: "训练与推理",
    url: "https://proceedings.mlr.press/v162/rajbhandari22a.html",
    code: "https://github.com/deepspeedai/DeepSpeed/tree/f449c46406ae7f9dffe7917c1bfa203445c00cf5/deepspeed/moe",
    mechanism:
      "结合金字塔式残差 MoE、模型压缩和并行推理运行时，把模型质量、训练成本和服务成本放在同一设计中。",
    experiment:
      "比较等质量目标下的训练成本。推理实验另记录并发请求、延迟和专家并行度。",
    limit: "比较等总参数与比较等质量回答不同问题；推理吞吐无法直接预测训练步时。",
    related: ["switch", "tutel"],
    lesson: "moe-routing",
  },
  {
    id: "tutel",
    name: "Tutel",
    year: 2023,
    venue: "MLSys",
    topic: "运行时与通信",
    url: "https://proceedings.mlsys.org/paper_files/paper/2023/hash/5616d34cf8ff73942cfd5aa922842556-Abstract-mlsys2023.html",
    code: "https://github.com/microsoft/Tutel/tree/f6610fd55b6b694ad9f033306b87cf37468f87c3/tutel",
    mechanism:
      "让并行方式和流水深度随专家工作量调整，使用灵活的 All-to-All 和分层通信减少数据移动开销。",
    experiment: "分别读单层微基准和完整模型结果，比较负载变化时静态配置与自适应配置。",
    limit: "动态选择的收益受算子形状、设备互联与切换开销共同影响。",
    related: ["fastermoe", "megablocks"],
    lesson: "moe-routing",
  },
  {
    id: "megablocks",
    name: "MegaBlocks",
    year: 2023,
    venue: "MLSys",
    topic: "专家算子",
    url: "https://proceedings.mlsys.org/paper_files/paper/2023/hash/5a54f79333768effe7e8927bcccffe40-Abstract-mlsys2023.html",
    code: "https://github.com/databricks/megablocks/tree/952db33d6eac334d22c61e47a0d5d41446298784/megablocks/layers",
    mechanism:
      "把按专家分组的动态计算重写为块稀疏运算，使专家接收的 token 数变化时仍然可以执行无丢弃训练。",
    experiment:
      "比较容量填充、丢弃和块粒度内部填充。在相同有效 token 口径下同时记录时间和训练质量。",
    limit: "块粒度取整仍有开销，专家分片之间的通信也继续存在。",
    related: ["switch", "tutel"],
    lesson: "moe-routing",
  },
  {
    id: "lina",
    name: "Lina",
    year: 2023,
    venue: "USENIX ATC",
    topic: "运行时与通信",
    url: "https://www.usenix.org/conference/atc23/presentation/li-jiamin",
    mechanism:
      "训练反向中将通信切成小块，给阻塞专家计算的 All-to-All 更早的带宽使用机会。论文另有面向推理的专家热度资源调度。",
    experiment:
      "读训练时间线时同时标记 All-to-All、梯度 All-Reduce 和下一项依赖计算，比较竞争窗口与剩余归约尾部。",
    limit:
      "优先级造成的收益取决于两类通信能否争用同一资源，以及被推迟的归约是否进入步末关键路径。",
    related: ["fastermoe", "ddp"],
    lesson: "collectives",
  },

  {
    id: "gpipe",
    name: "GPipe",
    year: 2019,
    venue: "NeurIPS",
    topic: "流水线与激活",
    url: "https://proceedings.neurips.cc/paper_files/paper/2019/hash/093f65e080a295f8076b1c5722a46aa2-Abstract.html",
    code: "https://github.com/tensorflow/lingvo/blob/edd1f5dce1c0c19adf5ccf6b07c434041e019085/lingvo/core/gpipe.py",
    mechanism:
      "沿层深切出多个 stage，再将一个 mini-batch 拆成 micro-batch 流过各段。积累全部微批梯度后同步更新参数，配合重计算减少段内激活存储。",
    experiment:
      "手画四个等长 stage。固定全局样本数，先比较 4 与 16 个微批的填充、排空时间，再检查每个微批缩小时矩阵乘效率是否下降。对照论文的模型尺寸与设备数。",
    limit:
      "微批能摊薄空泡，但阶段切分不均、跨段通信和微批内核效率会改变排序。需单独处理依赖 batch 统计量的算子。",
    related: ["sequence-recomputation", "zero"],
    lesson: "pipeline",
  },
  {
    id: "ddp",
    name: "PyTorch Distributed",
    year: 2020,
    venue: "PVLDB",
    topic: "分布式训练与通信",
    url: "https://www.vldb.org/pvldb/vol13/p3005-li.pdf",
    code: "https://github.com/pytorch/pytorch/blob/0fabc3ba44823f257e70ce397d989c8de5e362c1/torch/csrc/distributed/c10d/reducer.cpp",
    mechanism:
      "副本分别执行前向和反向。Reducer 将参数梯度分桶，桶就绪时发起 All-Reduce，使较早就绪的梯度能与后续反向计算重叠。",
    experiment:
      "读图 7 的 bucket size 曲线。比较同模型下过小桶的启动成本和过大桶的等待，再检查更换模型、后端和节点数后，最短迭代时间出现在哪里。",
    limit:
      "分桶只在梯度就绪与通信队列存在可用窗口时隐藏通信。论文的具体最优桶大小受测试栈和拓扑约束；源码链接固定为 PyTorch 2.9 的对应实现。",
    related: ["zero", "lina"],
    lesson: "pytorch-ddp",
  },
  {
    id: "zero",
    name: "ZeRO",
    year: 2020,
    venue: "SC",
    topic: "训练状态与显存",
    url: "https://arxiv.org/abs/1910.02054",
    code: "https://github.com/deepspeedai/DeepSpeed/tree/f449c46406ae7f9dffe7917c1bfa203445c00cf5/deepspeed/runtime/zero",
    mechanism:
      "沿数据并行维度逐级切分优化器状态、梯度与参数。每个 rank 更新本地负责的坐标，通过通信在下次计算前获得所需参数。",
    experiment:
      "先用论文的精度和 Adam 状态口径重算每参数字节，再对照本机实际梯度 dtype、参数聚合缓冲、激活与显存峰值。区分在相同模型上的加速与扩大可训练模型规模。",
    limit:
      "模型状态均分不等于整步峰值按相同比例下降。框架的参数聚合粒度、预取和激活寿命会改变真实峰值与通信暴露时间。",
    related: ["ddp", "sequence-recomputation"],
    lesson: "zero-fsdp",
  },
  {
    id: "sequence-recomputation",
    name: "Reducing Activation Recomputation",
    year: 2023,
    venue: "MLSys",
    topic: "流水线与激活",
    url: "https://proceedings.mlsys.org/paper_files/paper/2023/hash/80083951326cf5b35e5100260d64ed81-Abstract-mlsys2023.html",
    mechanism:
      "在张量并行中按序列拆分部分原先复制的激活，并选择性地重算部分 attention 中间结果。前者调整激活所有权，后者改变中间量的保存期。",
    experiment:
      "分别打开 SP 和选择性重算，比较固定序列长度、微批、精度和模型时每层保存字节、重算 FLOPs 与完整 step。单独记录模型因省显存而首次可运行的配置。",
    limit:
      "不同 attention 后端保留的中间量不同。采用分块、在线 softmax 的内核时，要先清点实际保存的状态，再套用论文的节省量。",
    related: ["gpipe", "zero", "moe-folding"],
    lesson: "sequence-context",
  },
  {
    id: "moe-folding",
    name: "MoE Parallel Folding",
    year: 2025,
    venue: "arXiv v1",
    topic: "多维并行",
    url: "https://arxiv.org/abs/2504.14960v1",
    code: "https://github.com/NVIDIA/Megatron-LM/blob/c550cf6c41c31cd3ec72e05c25ea0c979f2b6631/megatron/core/parallel_state.py#L792",
    mechanism:
      "对同一组物理设备分别生成注意力与专家层的并行组。注意力可选 TP 与 CP，专家层可另选 EP 与专家 TP，布局过渡由分发与还原路径承接。",
    experiment:
      "先列出两类进程组每一个 rank 的成员，再固定模型、路由、全局 token 数和显存限制，分别读取 attention、dispatcher、专家 GEMM 和全步的耗时。",
    limit:
      "允许分别选并行度扩大了策略空间；若专家组跨越较慢链路或切换布局的代价增加，局部的矩阵乘加速可能被抵消。",
    related: ["tutel", "sequence-recomputation", "megablocks"],
    lesson: "parallel-folding",
  },
];
