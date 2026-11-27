export interface CourseModule {
  id: string;
  name: string;
  topics: string[];
  outcome: string;
}
export const modules: CourseModule[] = [
  {
    id: "00",
    name: "学习路线与环境",
    topics: [
      "SSH、tmux 与远程开发",
      "Git、容器与环境锁定",
      "CMake、GDB、CUDA 与 CANN 工具链",
    ],
    outcome: "让同学在另一台机器上复现你的实验。",
  },
  {
    id: "01",
    name: "系统与编程基础",
    topics: [
      "指针、对象生命周期与 RAII",
      "线程、原子操作与内存一致性",
      "CPU 流水线、Cache、TLB 与 NUMA",
      "Python 与 C++ 扩展",
    ],
    outcome: "画出变量、地址和实际数据的关系。",
  },
  {
    id: "02",
    name: "张量与深度学习计算",
    topics: [
      "Shape、Stride、Broadcast 与 Einsum",
      "自动微分与反向传播",
      "浮点精度与数值稳定性",
      "Attention、GQA、MLA 与 MoE",
    ],
    outcome: "从形状推导一次训练所需的计算和存储。",
  },
  {
    id: "03",
    name: "GPU 体系结构",
    topics: [
      "SM、SIMT 与 Warp 调度",
      "寄存器、Shared Memory 与缓存",
      "Occupancy 与指令延迟",
      "PTX、SASS 与异构加速器",
    ],
    outcome: "沿着一条访存指令解释 GPU 如何保持计算单元忙碌。",
  },
  {
    id: "04",
    name: "CUDA 与高性能算子",
    topics: [
      "Grid、Block 与 Thread",
      "内存空间、Stream 与 Event",
      "Reduce、GEMM、Softmax 与 Attention",
      "CUTLASS、CuTe 与 Grouped GEMM",
    ],
    outcome: "从正确的基线出发，每改一项都检验其收益。",
  },
  {
    id: "05",
    name: "性能分析与系统建模",
    topics: [
      "Roofline 与算术强度",
      "Nsight Systems、Nsight Compute 与时间线",
      "MFU、显存峰值与统计误差",
    ],
    outcome: "把一条优化建议写成可以被测量推翻的预测。",
  },
  {
    id: "06",
    name: "PyTorch 框架内部",
    topics: [
      "Storage、Dispatcher 与 ATen",
      "Autograd、CUDA allocator 与 Stream",
      "DDP、FSDP、DTensor 与 DeviceMesh",
      "Dynamo、AOTAutograd 与 Inductor",
    ],
    outcome: "跟踪一个张量从 Python 表达式到梯度同步。",
  },
  {
    id: "07",
    name: "网络与集合通信",
    topics: [
      "PCIe、NVLink、InfiniBand 与 RDMA",
      "Ring、Tree 与分层集合通信",
      "NCCL 拓扑、算法与协议",
      "带宽竞争与通信重叠",
    ],
    outcome: "从每个 rank 的缓冲区推导通信量。",
  },
  {
    id: "08",
    name: "大模型分布式训练",
    topics: [
      "DP、TP、PP、CP、SP 与 EP",
      "ZeRO、FSDP 与激活重计算",
      "多维进程组、异构训练与自动并行",
    ],
    outcome: "明确每个张量在哪张卡上、什么时候移动。",
  },
  {
    id: "09",
    name: "MoE 训练系统",
    topics: [
      "Top-k、容量与负载均衡",
      "Dispatch、Grouped GEMM 与 Combine",
      "专家放置、复制与 Parallel Folding",
      "跨节点拥塞与性能建模",
    ],
    outcome: "从一批 token 的目的地推导通信矩阵与专家工作量。",
  },
  {
    id: "10",
    name: "工业框架源码",
    topics: [
      "Megatron-Core 与 DeepSpeed",
      "NCCL、PyTorch FSDP 与 CUTLASS",
      "Tutel、MegaBlocks、Galvatron 与 UniAP",
    ],
    outcome: "在固定提交里确认调用链、张量形状和同步边界。",
  },
  {
    id: "11",
    name: "AI 编译器与算子生成",
    topics: [
      "IR、SSA 与图优化",
      "Triton、MLIR、LLVM 与 TileLang",
      "Tiling、Fusion、自动调优与并行编译",
    ],
    outcome: "检查一次融合怎样改变中间张量和访存次数。",
  },
  {
    id: "12",
    name: "推理系统",
    topics: [
      "Prefill、Decode 与 KV Cache",
      "PagedAttention、连续批处理与前缀复用",
      "vLLM、SGLang、TensorRT-LLM 与服务 SLO",
    ],
    outcome: "在延迟约束下衡量批处理带来的吞吐收益。",
  },
  {
    id: "13",
    name: "工程与集群基础设施",
    topics: [
      "Slurm、Kubernetes 与镜像",
      "数据加载、Checkpoint 与故障恢复",
      "集群可观测性、Ascend 与 HCCL",
    ],
    outcome: "把一次作业失败定位到设备、通信、数据或调度。",
  },
  {
    id: "14",
    name: "系统科研方法",
    topics: [
      "可证伪假设与强基线",
      "消融、规模实验与误差分析",
      "Artifact Evaluation 与研究问题追踪",
    ],
    outcome: "为研究结论说明证据、适用范围与反例。",
  },
];
