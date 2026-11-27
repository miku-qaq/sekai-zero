import type { Lesson } from "./types.ts";

const edition = { version: "1.0", updated: "2026-11-27" };
const checked = { reviewed: true, sources: true, code: true, benchmark: false };
const cpu = "Python 3.9+，标准库，CPU";
const pytorch = "Python 3.12，PyTorch 2.9.0，CPU";
const refs = {
  views: {
    title: "PyTorch 2.9 · Tensor Views",
    url: "https://docs.pytorch.org/docs/2.9/tensor_view.html",
  },
  ddp: {
    title: "PyTorch 2.9 · DistributedDataParallel",
    url: "https://docs.pytorch.org/docs/2.9/generated/torch.nn.parallel.DistributedDataParallel.html",
  },
  fsdp: {
    title: "PyTorch 2.9 · fully_shard 与重分片策略",
    url: "https://docs.pytorch.org/docs/2.9/distributed.fsdp.fully_shard.html",
  },
  folding: {
    title: "Megatron-Core 0.15 · MoE Parallel Folding",
    url: "https://docs.nvidia.com/megatron-core/developer-guide/0.15.0/api-guide/moe.html",
  },
};

export const bridges: Lesson[] = [
  {
    ...edition,
    id: "environment",
    module: "00",
    title: "在第二台机器上重建同一次运行",
    english: "Reproducing a Compute Environment",
    summary: "分清登录节点、作业环境、驱动与编译器，为一次张量实验保存足够的复现信息。",
    level: "基础",
    minutes: 30,
    prerequisites: [],
    goals: [
      "区分设备可见、框架可用和编译扩展三项检查",
      "留下能定位机器间差异的最小实验记录",
    ],
    sections: [
      {
        depth: "L1",
        title: "同一台服务器上的两套 Python",
        paragraphs: [
          "设想你在登录节点运行脚本成功，提交作业后却找不到 torch。SSH 选择远端主机，tmux 保留终端会话，作业调度器分配计算资源。这三者只解决了进入哪台机器、会话是否保留、作业能使用哪些资源的问题。究竟加载哪份包，还取决于作业进程的 Python 解释器和环境。",
          "先在实际启动作业的终端运行下面两行。在同一解释器下查询包，可以避开裸 pip 来自另一环境的歧义。将命令、输出和脚本放在同一份记录中。",
        ],
        code: {
          language: "shell",
          source:
            "python3 -c 'import platform, sys; print(sys.executable, platform.machine())'\npython3 -m pip show torch",
        },
      },
      {
        depth: "L2",
        title: "按故障发生的层次取证",
        paragraphs: [
          "在已分配的 NVIDIA 计算节点执行 nvidia-smi，记录管理工具报告的设备和驱动。CUDA_VISIBLE_DEVICES 可以进一步筛选或重排 CUDA 设备；用同一作业中的 torch.cuda.device_count() 和设备名核对框架实际可见列表。常见版本的 nvidia-smi 将驱动支持的 CUDA 版本记为 CUDA Version。nvcc --version 描述当前 PATH 选中的 CUDA 编译器。预编译的 PyTorch 可以使用与该编译器版本不同的运行时；自己编译扩展时才需要继续核对构建工具链。",
          "用下列张量操作走通框架分配、计算和结果取回。item() 需要拿到主机侧结果，因此也为这个小检查提供了完成点。多卡通信需要另外的进程组测试。昇腾上先核对作业的 NPU 可见性、驱动与 CANN，再核对 torch_npu 及 HCCL 的适配版本，分别记录实际执行设备与通信后端。",
        ],
        code: {
          language: "shell",
          source:
            "nvidia-smi\nnvcc --version\npython3 -c 'import torch; print(torch.__version__, torch.version.cuda); print([torch.cuda.get_device_name(i) for i in range(torch.cuda.device_count())]); print((torch.arange(4, device=\"cuda\") ** 2).sum().item())'",
        },
      },
      {
        depth: "L3",
        title: "让一次结果可以追溯",
        paragraphs: [
          "下载环境脚本，在目标代码仓库内运行，将输出重定向到仓库外的文件。脚本固定记录 Python、架构、框架包、工具链、Git 提交、工作树状态和脚本的 SHA-256。找不到系统命令时对应状态为 missing，未安装的 Python 包版本为空。dirty=true 表示提交号不足以还原运行时的代码，应另存补丁、未跟踪的输入或对应快照。",
          "把全量启动命令、依赖锁文件或镜像摘要、数据版本、种子和资源申请附在记录后面。对比两次结果时，先用相同输入验证数值，再比较计时。若设备型号或通信拓扑不同，它们应成为实验变量。",
        ],
      },
    ],
    mentor:
      "试着把环境交给另一位同学。他能否仅凭记录判断，失败发生在设备发现、框架运行还是扩展编译？",
    exercise: {
      question:
        "同学的 nvidia-smi 可见 GPU，nvcc 缺失。要验证能否跑现有的 PyTorch wheel，下一步做什么？",
      answer:
        "在作业实际使用的解释器中检查 torch、设备分配、一次小计算与结果取回。继续构建 CUDA 扩展时，再检查本地 Toolkit 和主机编译器。",
    },
    references: [
      {
        title: "NVIDIA · 驱动、Toolkit 与架构兼容关系",
        url: "https://docs.nvidia.com/datacenter/tesla/drivers/latest/cuda-toolkit-driver-and-architecture-matrix.html",
      },
      {
        title: "Git · status 与 porcelain 输出",
        url: "https://git-scm.com/docs/git-status",
      },
    ],
    lab: {
      file: "environment.py",
      environment: cpu,
      command: "python3 environment.py",
      check:
        "检查 JSON 中的 script_sha256、commit、dirty、gpu 和 toolkit。已在无 NVIDIA 工具的 macOS 上验证缺失分支。",
      benchmark: "在登录节点和实际计算作业中各生成一份，解释不同字段对实验复现的影响。",
      status: "CPU 清单生成已运行",
    },
    quality: checked,
  },
  {
    ...edition,
    id: "tensors",
    module: "02",
    title: "沿着 stride 找到张量里的一个数",
    english: "Tensor Views and Broadcast Gradients",
    summary: "从一次切片加转置，追踪底层元素地址、广播的零步幅与反向归约。",
    level: "基础",
    minutes: 40,
    prerequisites: ["environment"],
    goals: [
      "从 shape、stride 与 storage_offset 复原元素编号",
      "从前向共享关系推导广播偏置的梯度",
    ],
    sections: [
      {
        depth: "L1",
        title: "一张表的三种读法",
        paragraphs: [
          "把 0 到 11 按行写进 [3,4]。去掉第一行与第一列，剩下 [[5,6,7],[9,10,11]]；转置后，第一行成为 [5,9]。这两次变换可通过更改视图元数据完成，底层十二个数保持原序。",
          "把 storage 画成一维数组。新视图 tile 的左上角在原数组下标 5，所以 storage_offset=5。沿第零维加一步，原位置前进 1；沿第一维加一步，原位置前进 4。PyTorch 的 stride 和 offset 在这里都以元素计数。",
        ],
        formula: "index(i,j) = storage_offset + i·stride[0] + j·stride[1] = 5 + i + 4j",
      },
      {
        depth: "L2",
        title: "什么时候真的需要搬运",
        paragraphs: [
          "tile[2,1] 落到第 11 个下标。两个张量即便 data_ptr() 不同，也可能共享 storage，因为视图可以从中间开始。示例比较 untyped_storage().data_ptr()，再逐元素验证编号。",
          "tile.contiguous() 在本例中创建行主序副本，形状仍是 [3,2]，步幅变成 [2,1]。若输入本身已满足要求，contiguous() 可以直接返回原张量。reshape 在条件满足时可返回视图，不能把它当作固定的零拷贝承诺。",
        ],
        code: {
          language: "python",
          source:
            "x = torch.arange(12).reshape(3, 4)\ntile = x[1:, 1:].T\nprint(tile.shape, tile.stride(), tile.storage_offset())\nprint(tile[2, 1].item())  # 11",
        },
      },
      {
        depth: "L2",
        title: "一次广播，三项梯度",
        paragraphs: [
          "对 tile 的每一行加同一个 b=[1,−1]。expand_as 可用 [0,1] 步幅表示它，三个逻辑行都读同一个 b。若损失为各元素平方和，b[0] 在前向参与三次，反向就要把三项导数相加。",
          "第一列为 [5,6,7]，加 1 后的梯度和为 2×(6+7+8)=42。第二列为 [9,10,11]，减 1 后为 2×(8+9+10)=54。实验分别验证了布局和梯度，任选一列修改数值，重新手算结果。",
        ],
        formula: "L = Σᵢⱼ (tileᵢⱼ+bⱼ)²      ∂L/∂bⱼ = 2 Σᵢ(tileᵢⱼ+bⱼ)",
      },
      {
        depth: "L3",
        title: "为一次显式复制做成本账",
        paragraphs: [
          "在真实算子中，转置后的最内维可能有较大步幅。连续化要支付读旧缓冲和写新缓冲的代价，后续算子则可能受益。比较完整路径时，两版从同一个非连续输入开始，并核对相同的输出。单独计时连续化及其后多个消费者，找出多少次复用可以摊平复制。",
        ],
      },
    ],
    mentor:
      "在图上标出 storage 的起点和视图的第一个元素。这里 tile.data_ptr() 指向后者，与前者相差 5 个元素；若 dtype 为 float64，地址差是多少字节？",
    exercise: {
      question:
        "tile[1,1] 的存储下标是多少？把 tile 连续化后，这个值在新缓冲哪个下标？",
      answer:
        "原存储为 5+1+4=10。新缓冲从 0 起算，步幅 [2,1]，下标为 1×2+1=3，元素值仍为 10。",
    },
    references: [
      refs.views,
      {
        title: "PyTorch 2.9 · Broadcasting semantics",
        url: "https://docs.pytorch.org/docs/2.9/notes/broadcasting.html",
      },
    ],
    lab: {
      file: "tensors.py",
      environment: pytorch,
      command: "python3 tensors.py",
      check: "核对共享 storage、连续副本、零步幅与 db=[42,54] 四类断言。",
      benchmark:
        "这组断言只涉及 12 个元素。性能比较应扩大形状，把复制开销计入完整调用。",
      status: "PyTorch 2.9.0 CPU 数值已运行",
    },
    quality: checked,
  },
  {
    ...edition,
    id: "pytorch-ddp",
    papers: ["ddp"],
    module: "06",
    title: "用两个真实进程验算 DDP 梯度",
    english: "DDP with Unequal Token Counts",
    summary:
      "一次本地 loss.mean() 可以让两个 rank 得到相同但错误的全局梯度。用四个数定位归一化发生在哪一步。",
    level: "进阶",
    minutes: 45,
    prerequisites: ["tensors", "collectives"],
    goals: [
      "推导不同有效 token 数下的全局平均损失",
      "对比双进程 Gloo 与单进程 Autograd 的梯度",
    ],
    sections: [
      {
        depth: "L1",
        title: "四个样本应当各投一票",
        paragraphs: [
          "标量模型 y=wx，w=1，目标为零，损失取 y²。rank 0 负责 x=[1]，rank 1 负责 x=[2,3,4]。四个样本的梯度贡献为 2、8、18、32，以 token 平均应得 15。",
          "若各进程先 mean，两个局部梯度为 2 和 58/3。默认 DDP 再按进程数平均，结果为 32/3，差异来自长短批样本权重改变。该例覆盖常见的 padding mask、变长打包导致的有效 token 数不同。",
        ],
      },
      {
        depth: "L2",
        title: "先把分母变成跨进程一致的量",
        paragraphs: [
          "各 rank 对其有效 token 的损失求和 Sᵣ，整数计数 cᵣ 做一次 All-Reduce SUM 得到 C。DDP 会对参数梯度取平均，因此每卡将 d·Sᵣ/C 交给 backward，其中 d 是参与默认平均的进程数。所有 rank 必须进入同样顺序的集合通信。",
          "实验中 ddp(x) 经本地线性层生成 [cᵣ,1]。反向从局部和的缩放值出发，Autograd 算出 dW；DDP 注册的 hook 在梯度桶就绪后启动通信。backward 返回后，两份 w.grad 都和单进程合并 batch 的参考梯度 15 相等。",
        ],
        formula: "(1/d) Σᵣ ∇(d·Sᵣ/C) = (1/C) Σᵣ∇Sᵣ",
      },
      {
        depth: "L3",
        title: "把等价关系带入实际训练",
        paragraphs: [
          "这个推导固定默认梯度平均、所有 rank 全程参与、浮点误差允许相应容差。若用自定义通信 hook、uneven-input join 或按样本加权的损失，先确定实际除数和目标函数。梯度累积跨多个 micro-batch 时，还须把窗口内所有有效 token 放进同一分母。",
          "定位瓶颈时，Gloo CPU 实验可以验证梯度语义。GPU 上另记 bucket 大小、反向计算就绪顺序、最后一个桶完成时间与优化器开始时间，才能判断重叠是否缩短了完整 step。",
        ],
      },
    ],
    mentor:
      "先求出你希望优化的数学目标，再查一遍 loss、梯度累积和通信后端各自除过什么。",
    exercise: {
      question: "只有一个 rank 本轮有有效 token，还需要空 rank 参与 backward 吗？",
      answer:
        "本例同步策略要求所有 rank 参与同一组 collective。空 rank 可保留连接模型的零损失以产生零贡献；若全组 C=0，所有 rank 应走一致的跳步分支，避免除零。",
    },
    references: [
      refs.ddp,
      {
        title: "PyTorch 2.9 · DDP 设计说明与版本备注",
        url: "https://docs.pytorch.org/docs/2.9/notes/ddp.html",
      },
    ],
    lab: {
      file: "pytorch-ddp.py",
      environment: pytorch + "，Gloo，两进程同机",
      command:
        "torchrun --nnodes=1 --nproc-per-node=2 --rdzv-backend=c10d --rdzv-endpoint=127.0.0.1:0 --local-addr=127.0.0.1 pytorch-ddp.py",
      check:
        "两个 rank 同时对照合并 batch 的单进程参考，rank 0 输出 global_count=4 gradient=15.0。单机 rendezvous 使用回环地址，端口 0 由系统分配空闲端口。",
      benchmark: "本练习验证归一化。Gloo 双进程耗时不能代表多卡 NCCL 步时。",
      status: "PyTorch 双进程 CPU 验证",
    },
    quality: checked,
  },
  {
    ...edition,
    id: "triton",
    module: "11",
    title: "把三次逐元素运算放进一个 Triton 程序",
    english: "Triton Fusion and Tail Masks",
    summary:
      "为 ReLU(αx+y) 写一个有尾部保护的 kernel，用读写字节数解释融合，并检验长度 257 的边界。",
    level: "进阶",
    minutes: 50,
    prerequisites: ["cuda-model", "memory-access", "roofline"],
    goals: [
      "为非整除输入写对 load 和 store 的掩码",
      "区分逻辑读写、实际 HBM 流量与编译时间",
    ],
    sections: [
      {
        depth: "L1",
        title: "中间张量只活了一行",
        paragraphs: [
          "对两个连续 FP32 向量计算 u=αx、v=u+y、z=ReLU(v)。假设 eager 路径用三个独立 kernel，u 写完马上被第二个读，v 写完马上被第三个读。每元素的逻辑读写量依次是 8、12、8 字节。融合后只读 x、y 并写 z，合计 12 字节。",
          "缓存可能承接一部分临时量，实际 HBM 计数需要分析器。若输入很短，kernel 启动本身也可能主导端到端时间。",
        ],
        formula: "独立 kernel 的逻辑流量 = 28N B       融合 = 12N B",
      },
      {
        depth: "L2",
        title: "取长度 257，逐个检查边界",
        paragraphs: [
          "Triton program 处理一块索引。BLOCK=256，program 0 对应 [0,255]；program 1 对应 [256,511]，只有偏移 256 有效。tl.arange 产生一个块的逻辑索引；真实线程、warp 与指令由编译器针对目标映射。",
          "valid 同时传给两次 tl.load 和一次 tl.store。无效 load 取 0，store 跳过。实验给输出尾部额外预留 16 个哨兵，既对照有效元素，也检测部分越界写。哨兵覆盖范围有限，内存检查工具仍有价值。",
        ],
        code: {
          language: "python",
          source:
            "indices = tl.program_id(0) * BLOCK + tl.arange(0, BLOCK)\nvalid = indices < n\na = tl.load(x + indices, mask=valid, other=0.0)\nb = tl.load(y + indices, mask=valid, other=0.0)\ntl.store(out + indices, tl.maximum(alpha * a + b, 0.0), mask=valid)",
        },
      },
      {
        depth: "L3",
        title: "验证快在哪里",
        paragraphs: [
          "先跑 N=1、255、256、257、1003，确认连续、有限值 FP32 输入的数值与边界。将 JIT 首次编译单独记录；稳态测量预热后用 CUDA Events 计时，固定 dtype、输入、设备与输出分配策略。若给 eager 计入输出分配，融合也采用同一口径。",
          "依次比较 eager 三算子、编译器自动融合、手写 Triton；检查 profiler 中启动次数、中间量、设备读写与端到端时间。进一步改变 BLOCK 与 num_warps 时，记录寄存器压力以及是否仍有足够并行的 program。给出的字节比 28/12 只描述模型中的流量。",
        ],
      },
    ],
    mentor:
      "先解释最后一个 program 中哪一个偏移合法。等尾部和张量布局都能验算，再讨论调优。",
    exercise: {
      question: "若 α=0.25、N=1024，按三 kernel 模型与融合模型各多少逻辑字节？",
      answer:
        "分别为 28,672 和 12,288 字节。若编译器已把 eager 表达式融合，须按实际 kernel 边界重新计数。",
    },
    references: [
      {
        title: "Triton 官方教程 · Vector Addition 与 mask",
        url: "https://triton-lang.org/main/getting-started/tutorials/01-vector-add.html",
      },
      {
        title: "Triton 官方教程 · Fused Softmax 与中间流量",
        url: "https://triton-lang.org/main/getting-started/tutorials/02-fused-softmax.html",
      },
    ],
    lab: {
      file: "fused-relu.py",
      environment: "配套的 PyTorch、Triton 与 CUDA GPU，输入为连续 FP32 向量",
      command: "python3 fused-relu.py",
      check:
        "逐项对照 PyTorch，检查五种长度及输出哨兵。脚本已通过 Python 语法检查，待 CUDA 设备编译和执行。",
      benchmark:
        "分开 JIT 首次开销和预热后的端到端耗时，用 profiler 验证实际 kernel 数。",
      status: "待 GPU 编译与运行",
    },
    quality: { ...checked, code: false },
  },
  {
    ...edition,
    id: "kv-cache",
    module: "12",
    title: "两个请求如何共用一池 KV 页",
    english: "KV Cache and Paged Allocation",
    summary:
      "从 GQA 的键值尺寸算出每个 token 的缓存成本，再用物理页表追踪请求结束、回收与新 token 写入。",
    level: "进阶",
    minutes: 45,
    prerequisites: ["tensors"],
    goals: [
      "从 KV 头数推导逐 token 的存储量",
      "说明分页减少了哪些浪费，哪些成本仍需测量",
    ],
    sections: [
      {
        depth: "L1",
        title: "生成第十个词时还需要前九个什么",
        paragraphs: [
          "自回归模型在 prefill 阶段计算提示词的表示并留下每层的 key 与 value。常规单步 decode 为当前输入 token 计算 Q、K、V；这一行 query 能访问缓存里的历史 KV 和本位置的 KV。把本位置的 KV 追加到缓存，后续生成就能复用它。请求长度与结束时间各不相同，给每个请求预留最大上下文会浪费槽位。",
          "假定 32 层，8 个 KV 头，每头宽 128，K 和 V 均为 BF16，不分片。一个 token 的 KV 占 2×32×8×128×2 = 131,072 B，即 128 KiB；4096 个 token 占 512 MiB。GQA 的多个 query 头共用 KV 头，计算缓存大小应代入 KV 头数。",
        ],
        formula: "缓存字节/token = 2 × 层数 × KV头数 × 头宽 × 每元素字节",
      },
      {
        depth: "L2",
        title: "地址分两次查",
        paragraphs: [
          "每页容纳 4 个 token，逻辑位置 i 查页表第 i//4 项，再读物理页内偏移 i%4。让 A、B 交错增长到长度 5，它们各占两页。B 离开后释放两页，C 立即租下一页。A 接着写到长度 9，第三个逻辑页可以落到 B 原有的页。",
          "脚本最终 A 的页表为 [0,2,1]，C 的页表为 [3]。物理上不连续，A 逐位置读回仍是 0 到 8。总计 10 个有效 token 占 16 个槽，尾页空了 6 格。这里每个槽代表一个 token 位置的全部 KV，程序用一个整数标记该位置来检验映射。",
        ],
        formula: "无页共享时使用槽数 = p Σᵣ ceil(长度ᵣ / p)",
      },
      {
        depth: "L3",
        title: "改变页大小时一起看容量和延迟",
        paragraphs: [
          "缩小每页 token 数可减少尾部内部碎片，同时增加页表项并改变内核的访存组织。真实实现还有内存对齐、页元数据、分配器池和每个张量并行 rank 对 KV 头的映射。若启用前缀共享，需要单独处理引用计数，修改共享尾页还涉及复制。",
          "重放固定到达时间、提示长度和生成长度的请求流。分别记录首 token 延迟、相邻生成 token 延迟、满足 SLO 的请求数、KV 活跃字节与池占用。按不同负载比较相同模型和解码配置；同一吞吐下，prefill 排队与 decode 停顿可以有不同来源。",
        ],
      },
    ],
    mentor:
      "分清一个请求的逻辑位置和全局池里的物理页号。请求释放以后，那一页还能代表原来的历史吗？",
    exercise: {
      question:
        "页大小为 16，两个不共享前缀的请求长度分别为 17 和 31，共占多少页？按上面的模型，尾页空位相当于多少缓存？",
      answer:
        "各用两页，共 64 个槽，实际 48 个 token，剩余 16 个槽相当于 16×128 KiB=2 MiB。",
    },
    references: [
      {
        title: "PagedAttention 原始论文 · §3–4",
        url: "https://arxiv.org/abs/2309.06180",
      },
      {
        title: "GQA 原始论文 · 多个 query 头共享 KV",
        url: "https://aclanthology.org/2023.emnlp-main.298/",
      },
    ],
    lab: {
      file: "kv-cache.py",
      environment: cpu,
      command: "python3 kv-cache.py",
      check:
        "断言 B 回收前的 KV，以及 A、C 跨页后的全部读取值。最终 live=10、slots=16。",
      benchmark: "修改页大小之前相应调整页池总容量；分别记有效 token 与物理页数量。",
      status: "CPU 页表模拟已运行",
    },
    quality: checked,
  },
  {
    ...edition,
    id: "checkpoints",
    module: "13",
    title: "第二个 rank 还没写完就中断，会从哪一步恢复？",
    english: "Checkpoint Publication and Recovery",
    summary:
      "在本机注入一次分片写入中断，围绕代次目录、清单与提交点建立可验收的恢复协议。",
    level: "进阶",
    minutes: 40,
    prerequisites: ["environment", "parallel-strategies"],
    goals: [
      "清点恢复同一步训练需要的状态",
      "用故障注入区分完成写入、发布可见和校验通过",
    ],
    sections: [
      {
        depth: "L1",
        title: "两个文件不一定属于同一步",
        paragraphs: [
          "step 9 完整保存后，rank 0 先写完 step 10，rank 1 随即退出。如果总是覆写 rank-0、rank-1 两个固定文件，读者可能拼出半个 step 9 加半个 step 10，甚至能成功反序列化。",
          "先定义恢复点。一份完整训练快照通常有模型分片、优化器及其步数、学习率调度、混合精度缩放状态（若启用）、各 rank RNG、数据采样位置和必要配置。在梯度累积窗口的边界保存可以避免重建半个窗口。",
        ],
      },
      {
        depth: "L2",
        title: "一个指针决定哪一代可见",
        paragraphs: [
          "教学协议只有一个协调者。每次尝试在同一文件系统新建唯一目录。先写所有分片，再写含 step 和哈希的 manifest。最后用 os.replace 一次替换 LATEST 指针。读者只读一次 LATEST，并在同一代内逐项检查，失败的尝试留下的目录不会被选中。",
          "脚本先保存 step 9；下一次写完第一个分片即抛出异常，恢复结果仍为 9。重试完成后读到 10。最后篡改 rank 1 的文件，恢复流程在校验阶段报错。可以把故障点移动到指针替换前后，对照哪一个动作改变了可见性。",
        ],
      },
      {
        depth: "L3",
        title: "换存储后重审发布语义",
        paragraphs: [
          "本机同文件系统上的原子替换解决并发读者观察混合代次的问题。这个实验只注入应用中断；后端断电持久性还需设计与验证文件和目录刷盘。多个并发协调者、对象存储的条件写、迟到的 rank、旧代垃圾回收，都需要各自的协调契约。",
          "PyTorch Distributed Checkpoint 可由各 rank 并行保存分片，并在支持的场景下按加载时张量布局重分片。移植到真实训练时，记录 flatten 与 key 的对应、模型与优化器 state_dict 版本、训练步号和可用的恢复拓扑。验收应比较恢复后第一个 batch、其 loss 和一次参数更新。",
        ],
      },
    ],
    mentor:
      "把“哪一代可以读”写成具体的状态转移。仅靠目录里最大的 step 编号会把什么算作完成？",
    exercise: {
      question: "两个 rank 的文件都存在，为何仍需验证同代清单和内容？",
      answer:
        "文件可以分别来自不同尝试，单个分片也可能截断或损坏。绑定代次、step、所有预期分片及摘要，才能检查这些具体问题；数值续训还取决于 RNG、采样位置等训练状态。",
    },
    references: [
      {
        title: "Python · os.replace 的文件系统语义",
        url: "https://docs.python.org/3/library/os.html#os.replace",
      },
      {
        title: "PyTorch 2.9 · Distributed Checkpoint",
        url: "https://docs.pytorch.org/docs/2.9/distributed.checkpoint.html",
      },
    ],
    lab: {
      file: "checkpoints.py",
      environment: cpu + "，本地临时目录",
      command: "python3 checkpoints.py",
      check:
        "中断后恢复 9，重试后恢复 10，篡改分片后触发 checksum mismatch。仅在脚本自己的临时目录写入。",
      benchmark:
        "分开记录前台训练暂停、全部后台 I/O 完成和故障后恢复到首个有效 step 的时间。",
      status: "CPU 中断、重试和校验已运行",
    },
    quality: checked,
  },
  {
    ...edition,
    id: "experiment-design",
    papers: ["ddp"],
    module: "14",
    title: "一次 2% 加速怎样经得起复核",
    english: "Paired Experiments and Falsifiable Claims",
    summary: "围绕两种训练调度，用配对作业、可推翻的预测和可重放的统计过程建立证据。",
    level: "科研",
    minutes: 45,
    prerequisites: ["roofline"],
    goals: [
      "选择能区分机制、实现与噪声的基线",
      "把重复的单位、统计量与原始数据对应起来",
    ],
    sections: [
      {
        depth: "L1",
        title: "把“可能更快”改成可否决的问题",
        paragraphs: [
          "设候选方案想通过改变梯度桶的发起时刻减少通信尾部。在看结果之前固定主要指标为每个固定训练窗口的 wall time，同一设备数、有效 token 数、数值容差与显存预算。预先写下有意义的加速门槛，例如 2%，以及什么结果会让你放弃这项机制解释。",
          "建立三种对照：调好桶大小的常规调度、固定错峰、完整候选。给各方案相同调优预算。若尾部减少但计算竞争增大，完整 step 可能变慢；这是有意义的反例。",
        ],
      },
      {
        depth: "L2",
        title: "把一次作业当作一次重复",
        paragraphs: [
          "在同一组已分配节点上运行一对 A、B，轮换或随机化顺序，保存顺序、拓扑、输入与配置。每个作业预热后先汇总稳态 step，再比较同一分配内的比值。相邻 step 共享频率、缓存、网络背景等条件，把几千个 step 直接当作几千个独立样本会夸大精度。",
          "实验文件给出 12 对明确标注为合成的示例毫秒数。对每对计算 log(tA/tB)，求均值后取指数，得到几何平均加速比。以整对作业为单位有放回抽样，得到说明分析方法的百分位区间。",
        ],
        formula: "s = exp[(1/n) Σᵢ log(tAᵢ/tBᵢ)]",
      },
      {
        depth: "L3",
        title: "区间和时间线分别约束哪一句结论",
        paragraphs: [
          "示例的数值为 1.0167 倍，配对重采样 95% 百分位区间约 [1.0083,1.0241]。等量工作下，吞吐的点估计提高约 1.67%，相应耗时约缩短 1.64%。预设加速比门槛 1.02 落在区间内部，这组演示数据不足以支持“稳定超过门槛”。这类区间依赖作业对有代表性且可独立重采样；样本很少或跨日系统性漂移时应增加独立重复并分层呈现。",
          "发布原始配对数据、随机种子、失败或 OOM 记录、调参预算与汇总代码。为机制附上固定输入的 GPU 时间线与完整 step 的对应关系。结论限定到实际测试的设备、负载和并行度，扩展到第二种互连要重新验证争用。",
        ],
      },
    ],
    mentor: "若你只保留最终均值，同行会失去哪一次重算或反驳的机会？",
    exercise: {
      question:
        "每个方案都跑了 2000 step，但只在一次分配上先跑 A 再跑 B。可以用 2000 对 step 估计跨分配不确定性吗？",
      answer:
        "跨分配变化没有被采样。应增加独立分配或作业轮次并平衡顺序，在每个作业内先汇总；已有 2000 step 只能刻画该次运行内部的波动。",
    },
    references: [
      {
        title: "Kalibera 与 Jones · Rigorous Benchmarking in Reasonable Time",
        url: "https://kar.kent.ac.uk/33611/45/p63-kaliber.pdf",
      },
      {
        title: "USENIX OSDI ’24 · Call for Artifacts",
        url: "https://www.usenix.org/conference/osdi24/call-for-artifacts",
      },
    ],
    lab: {
      file: "experiment-design.py",
      environment: cpu,
      command: "python3 experiment-design.py",
      check:
        "验证相同时间的加速比为 1，再用固定种子对 12 对合成输入做 10,000 次配对重采样。",
      benchmark:
        "输入仅用于演示统计过程。真实实验须替换为独立作业对，并保留采集脚本与失败样本。",
      status: "CPU 合成数据分析已运行",
    },
    quality: checked,
  },
  {
    ...edition,
    id: "sequence-context",
    papers: ["sequence-recomputation"],
    module: "08",
    title: "同样沿序列切，SP 与 CP 在哪一层通信？",
    english: "Sequence Parallelism and Context Parallelism",
    summary:
      "让两个 rank 各持有半条序列，沿 LayerNorm、行列并行线性层和因果注意力追踪张量及其梯度。",
    level: "进阶",
    minutes: 55,
    prerequisites: ["parallel-strategies", "tensors"],
    goals: [
      "辨认 Megatron 序列并行中切分、复制和部分和三种布局",
      "算出 CP 前向 K/V 流量并解释反向为何要汇总多个 query 的贡献",
    ],
    sections: [
      {
        depth: "L1",
        title: "逐 token 运算能直接接住半条序列",
        paragraphs: [
          "设 B=1、S=8、H=4，两个 rank 各有四个 token，每个 token 的四个特征均完整。LayerNorm 沿 H 归一化，因此两个 rank 各自计算即可。因果注意力不同，第 7 个 query 需要前面所有位置中允许访问的 key 和 value，仅访问本地块会改变模型输出。",
          "Megatron 的 SP 与 TP 配合，把部分原先在 TP 组复制的激活改为按序列切分。CP 则把同一条长序列沿 token 分配给一组 rank，并为注意力显式跨块交换信息。阅读其他论文时先检查其“sequence parallel”指哪种算法。",
        ],
      },
      {
        depth: "L2",
        title: "SP 在 TP 线性层边界改变布局",
        paragraphs: [
          "以无偏置 MLP、TP=2 为例。每卡对 [4,4] 局部 token 做 LayerNorm。进入列并行线性时沿序列 All-Gather 成 [8,4]；每卡乘自己的 W₁ 列片，得到 [8,F/2]。行并行 W₂ 的输入与这一切分对齐，各卡得到 [8,4] 的部分和，经 Reduce-Scatter 求和并留下 [4,4] 的 token 片段。",
          "反向沿边界使用伴随操作：前向 Reduce-Scatter 的上游梯度要 All-Gather，前向 All-Gather 对输入梯度要 Reduce-Scatter。线性层权重、权重梯度与优化器状态沿 TP 分片。LayerNorm 参数在 TP 组复制，按不同 token 得到的参数梯度要在组内求和。DP 组还要按全局目标同步各自的参数梯度。",
          "令完整 [S,B,H] 激活为 A 字节。理想均分单环 All-Gather 和 Reduce-Scatter 每卡各发 (t−1)A/t 字节，与同口径的一次 All-Reduce 合计相同。邻接子层的局部激活只需 A/t，聚合期间仍可出现完整临时量。",
        ],
      },
      {
        depth: "L2",
        title: "CP 在注意力内部交换 K/V",
        paragraphs: [
          "在 TP=1、CP=c 的例子中，投影权重在 CP 组复制。每卡保存本地 Q、K、V 及相应 token 输出。固定本地 Q，从其他块取得 K/V，以全序列位置施加因果 mask。若分块计算 softmax，需合并规范化分母及值的加权和，直接平均各块的局部 softmax 会给出错值。",
          "限定同长等分、非压缩 K/V、全部块在单向环转一遍、无因果剪枝。单次前向每卡按发送方向计 (c−1)/c 乘完整序列 KV 字节。单独取一个 GQA 配置：B=1、S=8、query 头数=4、KV 头数=2、头宽=4（H=16）、BF16、c=2，完整 K/V 为 256 B，每卡发 128 B。支持剪枝的内核、A2A 后端与 GQA 布局会改变实际流量。",
        ],
        formula: "Vsend = (c−1)/c × 2·B·S·hKV·dhead·b",
      },
      {
        depth: "L3",
        title: "把反向贡献交还给正确的 owner",
        paragraphs: [
          "dQ 属于本地 query。一个 key 会被多个块的 query 使用，来自各块的 dK 与 dV 必须按原位置求和，再回到持有者。只保留本地 KV 的方案还要在反向重新取得远端 KV。CP 组内复制的权重则需汇总不同 token 片段贡献的 dW；归约与 loss 的缩放共同决定全局梯度。普通复制优化器对这些参数各保留完整状态，若再启用分片需按相应组重算。",
          "在 TP×CP 的网格中，沿 CP 交换时固定 TP 坐标，沿 TP 聚合时固定 CP 坐标。计算显存时先区分随 S/c 缩短的局部激活、TP 特征分片、attention 工作区和跨块缓冲；避免把每一种张量都重复除以 TP 与 CP。CPU 实验按 query 所属 rank 列出对每个 K/V 位置的贡献，求和后逐元素与标量 head 的数值微分比较。真实跨 rank 通信和缓冲区寿命需要在对应运行时检查。",
        ],
      },
    ],
    mentor:
      "挑最后一个 query 和第一个 key。若你把所有远端梯度都丢掉，哪个 token 的 dK 会第一个揭示错误？",
    exercise: {
      question:
        "CP=4 的理想全环中，全序列 KV 共 96 MiB，每卡一轮完整前向交换发送多少？一层 LayerNorm 的四片 dγ 又如何得到完整 dγ？",
      answer:
        "每卡初始持有 24 MiB 的 KV，转三次共发 72 MiB。LayerNorm 的 γ 在该 CP 组复制，四片 token 贡献的 dγ 需按全局损失口径归约。",
    },
    references: [
      {
        title: "Megatron · Reducing Activation Recomputation 中的 SP",
        url: "https://arxiv.org/abs/2205.05198",
      },
      {
        title: "Megatron-Core · Context Parallel Overview",
        url: "https://docs.nvidia.com/megatron-core/developer-guide/latest/user-guide/features/context_parallel.html",
      },
    ],
    lab: {
      file: "sequence-context.py",
      environment: cpu,
      command: "python3 sequence-context.py",
      check:
        "CP=1、2、4 的前向与稠密因果参考一致，全部 dQ、dK、dV 与中心差分误差小于 1e−8。",
      benchmark:
        "CPU 模拟保存局部查询的完整分数以方便检查。没有运行 GPU 环通信或测量激活峰值。",
      status: "CPU 前向与梯度已验算",
    },
    quality: checked,
  },
  {
    ...edition,
    id: "zero-fsdp",
    papers: ["zero", "ddp"],
    module: "08",
    title: "一张卡上的 16 字节参数状态去了哪里",
    english: "ZeRO Stages and FSDP2 Lifetimes",
    summary:
      "把 ZeRO 三个阶段写成逐项字节账，再沿 FSDP2 的 forward、backward、optimizer.step 检查临时峰值。",
    level: "进阶",
    minutes: 50,
    prerequisites: ["parallel-strategies", "pytorch-ddp"],
    goals: [
      "明确参数、梯度、主权重与 Adam 矩的状态假设",
      "解释 FSDP2 重分片如何交换显存与集合通信",
    ],
    sections: [
      {
        depth: "L1",
        title: "为什么八个副本可以更新八份不同的坐标",
        paragraphs: [
          "普通数据并行在不同样本上求梯度，归约后各卡拿到相同的全局梯度。Adam 对每个参数坐标维护一阶、二阶矩。如果 rank 0 只负责更新前八分之一坐标，它只需为这些坐标保留完整优化器状态；其余 rank 类推。计算下一次矩阵乘前，只要让所需权重重新可见即可。",
          "固定一份教学账本：每个参数的 BF16 工作权重 2 B、梯度 2 B、FP32 主权重 4 B、两个 FP32 Adam 矩 8 B。优化器一栏合计 12 B。实际框架可能使用 FP32 梯度、不同主权重策略或其他优化器，请替换字节后再推导。",
        ],
      },
      {
        depth: "L2",
        title: "分开列出常驻状态",
        paragraphs: [
          "模型有 P 个参数，数据并行度 d=8，均匀无 padding。表中每项单位是 B/参数/卡，乘 P 得到每卡状态总量。梯度按其存活时的逻辑存储计量。ZeRO-1 的优化器状态先分，ZeRO-2 进一步拆梯度，ZeRO-3 进一步拆工作权重。",
        ],
        table: {
          headings: ["策略", "权重", "梯度", "优化器", "每卡合计"],
          rows: [
            ["DP", "2", "2", "12", "16"],
            ["ZeRO-1", "2", "2", "12/8", "5.5"],
            ["ZeRO-2", "2", "2/8", "12/8", "3.75"],
            ["ZeRO-3", "2/8", "2/8", "12/8", "2"],
          ],
        },
      },
      {
        depth: "L2",
        title: "FSDP2 在何时临时重建参数",
        paragraphs: [
          "PyTorch 2.9 的 fully_shard 以组为单位聚合参数。前向前 All-Gather，该数据并行 rank 用完整参数处理自己的输入并保存本地激活。显式设 reshard_after_forward=True 时，前向后释放完整参数，反向前再次 All-Gather；反向求出本地 dW，再 Reduce-Scatter 为全局梯度分片。优化器在本地分片上更新。",
          "若该组完整权重为 W 字节，完整梯度为 G 字节，等分单环、同一通信 dtype 口径、忽略 padding 与元数据，每卡两次权重聚合和一次梯度分散的发送量为 (d−1)(2W+G)/d。保留前向完整参数可省去一次权重聚合，代价是延长完整权重的寿命。",
        ],
        formula: "Vsend(True) = (d−1)(2W+G)/d     Vsend(False) = (d−1)(W+G)/d",
      },
      {
        depth: "L3",
        title: "显存上限由同时活着的东西决定",
        paragraphs: [
          "将一个模块按执行顺序分成四组，并画一条前后向时间轴。在每一点累加分片常驻状态、已聚合组、预取组、未释放激活、梯度和工作区。最大的总和给出模型口径的峰值。若一个组只打包一个小线性层，collective 启动可能更频繁；若把整个模型包成一组，峰值可能抵消分片收益。",
          "组合 TP 时，FSDP 组内聚合的是相同 TP 坐标上的参数分片；PP 只在本 stage 内参与。以 FSDP2 为例，可先对子模块自底向上调用 fully_shard，再处理根模块，其分组会影响聚合边界。实机需同时记录 allocator 的峰值分配与峰值保留、设备显存、组大小和实际通信 dtype。",
        ],
      },
    ],
    mentor:
      "显存表只给出状态项。把下一组权重预取和上一组释放画在同一条时间线上，会看到哪两个峰重叠？",
    exercise: {
      question:
        "d=4，权重 64 MiB、梯度 128 MiB，按本章单环口径，前向后重分片时每卡发多少？",
      answer:
        "(4−1)/4×(2×64+128)=192 MiB。若前向后保留完整组权重，省一次 48 MiB 的发送量，合计 144 MiB。",
    },
    references: [
      {
        title: "ZeRO 原始论文 · Model State Memory",
        url: "https://arxiv.org/abs/1910.02054",
      },
      refs.fsdp,
    ],
    lab: {
      file: "zero-fsdp.py",
      environment: cpu,
      command: "python3 zero-fsdp.py",
      check:
        "从每 rank 一例计算局部梯度，分片平均并更新 SGD，断言最终参数 [1,1.7,−1.15,0.15]。",
      benchmark:
        "Python 列表模拟逻辑所有权。FSDP2 的运行时峰值、预取与链路流量须在目标设备采集。",
      status: "CPU 分片更新已验算",
    },
    quality: checked,
  },
  {
    ...edition,
    id: "parallel-folding",
    papers: ["moe-folding", "tutel"],
    module: "09",
    title: "八个 rank 上的两张并行组地图",
    english: "MoE Parallel Folding",
    summary:
      "让注意力按 CP 划分序列、MoE 按 EP 划分专家，沿一个 token 去程和回程检查所有权。",
    level: "科研",
    minutes: 55,
    prerequisites: ["moe-routing", "sequence-context"],
    goals: [
      "给 dense 与 expert 张量分别标出参数复制组",
      "由实际 token 去向计算激活传输，并与梯度同步区分",
    ],
    sections: [
      {
        depth: "L1",
        title: "先画物理卡，再画每种层的角色",
        paragraphs: [
          "固定 8 个 rank、PP=1。注意力采用 TP=1、CP=2、DP=4，令 r=2d+c。每个 DP 样本的四个 token 在 c=0、1 各放两个。同样的物理 rank 在 MoE 层按 ETP=1、EP=4、专家数据并行 EDP=2 分组，令 r=4a+e。共有四个专家，专家 e 分别放在 e 和 4+e 两张卡上。",
          "两个乘积都等于 8。CPU 实验使用手工指定的 rank 顺序。实际系统的 rank order、PP stage 和节点拓扑决定真实组成员，需要打印所在环境的映射。",
        ],
        table: {
          headings: ["逻辑组", "示例 rank", "共同处理的东西"],
          rows: [
            ["CP（d=1）", "2、3", "同一样本的四个 token"],
            ["EP（a=0）", "0、1、2、3", "两条样本的 token，四种不同专家"],
            ["EDP（e=2）", "2、6", "专家 2 的两个参数副本"],
          ],
        },
      },
      {
        depth: "L2",
        title: "跟随输入行去专家再回来",
        paragraphs: [
          "例中样本 d 的 token t 使用专家 (t+2d) mod 4。取 d=1、t=2，输入在 r=3，目标专家为 0，a=0 的专家 0 在 r=0。输入从 3 发给 0，专家输出返回 3，回到本样本 t=2 的残差位置。因为 TP=1，进入 dispatch 前每个输入行只有一个 owner，可逐行枚举。",
          "十六个输入、Top-1、无丢弃、无 padding，本例 12 次远端 dispatch，4 次本地处理。若每行是 H 个元素、每元素 b 字节，按全组发送口径前向有效激活传输为 24Hb，包括去程和回程。反向的上游梯度也要到对应专家，求出的输入梯度回到源 token。更高 Top-k 还需要门控权重、分叉累加以及相应的 router 梯度。",
        ],
      },
      {
        depth: "L2",
        title: "权重跟着专家走，梯度跟着参数所有权走",
        paragraphs: [
          "EP 组中四个 rank 的专家权重互异，各自保管该专家的权重、梯度、优化器状态。相同专家在两组 EDP 各有副本，因此同一参数的 dW 在 e 与 4+e 之间同步。把不同专家同一局部下标的梯度相加会混淆参数。可将多个专家的梯度拼成 bucket 一起通信，前提是参与者对 bucket 中每个位置的参数身份与归约组达成相同约定。注意力权重则仍按 dense 组处理四条样本与其 CP 分片的贡献。",
          "令全部专家参数总量为 Pₑ，专家等大且均匀放置，当前 ETP=1，每 rank 的专家训练状态是 Pₑ(w+g+o)/4。MoE 中间激活另由该 rank 接到的 token 数与 expert FFN 宽度决定。若 ETP>1，专家内的矩阵再分片；dense TP 输入副本的处理也必须与 dispatcher 的 gather、去重和逆变换一致。",
        ],
      },
      {
        depth: "L3",
        title: "折叠有了自由度，也多了一项实验变量",
        paragraphs: [
          "比较两个方案时保持总卡数、模型、gate 结果、全局有效 token、精度与显存上限一致。分别打印 dense 与 expert 的进程组，记录每卡专家 token 数、路由矩阵、跨节点字节与分组 GEMM 时间。就算两版 EP 度数相同，EP 组是否跨节点也能改变每步时间。",
          "Megatron-Core 0.15 的说明把 attention 与 MoE 的并行组分别生成，expert-tensor-parallel-size 可为专家层单设 TP。CPU 例子只实现所有权映射。要判断 folding 是否有效，需要和同预算下调优过的统一映射比较，检查布局转换与负载最重 rank 的尾部。",
        ],
      },
    ],
    mentor:
      "先写出参数的完整名字，如 expert.2.W。哪些 rank 真正持有这个张量的同一片？这些 rank 才有理由同步它的梯度。",
    exercise: {
      question:
        "本例中 rank 5 和谁做同样本的 CP？谁与它共享专家参数？它 dispatch 的 EP 组有哪些 rank？",
      answer:
        "5=2×2+1，同样本的另一个 CP rank 是 4。5=4×1+1，另一个专家 1 副本在 rank 1。EP 组为 [4,5,6,7]。",
    },
    references: [
      refs.folding,
      {
        title: "Megatron-Core · MoE Parallel Folding 分组示例",
        url: "https://docs.nvidia.com/megatron-core/developer-guide/0.16.0/user-guide/features/moe.html",
      },
    ],
    lab: {
      file: "parallel-folding.py",
      environment: cpu,
      command: "python3 parallel-folding.py",
      check:
        "十六个 token 每个只出现一次。断言输出与按样本直接计算的参考一致，并打印 12 次远端去程。",
      benchmark:
        "计数是逻辑有效载荷。单机列表不会给出 All-to-All 的启动开销、节点争用或重叠收益。",
      status: "CPU 所有权与输出已验算",
    },
    quality: checked,
  },
];
