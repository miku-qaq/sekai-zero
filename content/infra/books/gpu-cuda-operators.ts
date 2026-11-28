import type { Chapter } from "./types.ts";
import {
  section as s,
  gpuGuide,
  best,
  source,
  simulation,
  file,
  cutlass,
  cute,
  ptx,
  researchData,
} from "./gpu-shared.ts";
const observations = file("observations.json");
const cublas = source(
  "NVIDIA · cuBLAS GEMM 接口及其矩阵布局",
  "https://docs.nvidia.com/cuda/cublas/index.html",
);
const upstream = source(
  "CUTLASS v3.5.1 · threadblock 主循环",
  "https://github.com/NVIDIA/cutlass/blob/f7b19de32c5d1f3cedfc735c2849f12b537522ee/include/cutlass/gemm/threadblock/mma_pipelined.h",
);

export const cudaOperators: Chapter[] = [
  {
    id: "gemm-reference",
    title: "一项点积怎样变成 GEMM",
    lead: "规约把多行局部值合并成一个值。矩阵乘法在每个输出坐标做一次这样的规约，同时许多输出反复使用相同输入。我们从这里建立一条能逐版验算的优化链。",
    concepts: [
      "GEMV 与 GEMM",
      "M、N、K",
      "CPU reference",
      "Naive CUDA GEMM",
      "行主序与列主序",
    ],
    sections: [
      s(
        "先写下完整数学合同",
        [
          "A 有 M 行、K 列，B 有 K 行、N 列。C 的 (r,c) 取 A 第 r 行与 B 第 c 列的对应乘积之和。M 和 N 决定输出所有权，K 决定每个输出的归约长度。N=1 便得到矩阵向量乘 GEMV；此时每一行会复用向量元素，矩阵权重之间可利用的重复程度与大批 GEMM 不同。",
          "取 A=[[1,2,3],[4,5,6]]、B=[[1,0],[0,1],[2,3]]。C[0,1] 顺次累加 0、2、9，结果 11。其余三个点积给出 7、16、23。若 K=0，长度为零的和取 0；若 M 或 N 为 0，则没有需要写回的元素。",
        ],
        { formula: "C[r,c] = Σ(q=0…K−1) A[r,q] × B[q,c]。本工程先固定 α=1、β=0。" },
      ),
      s("让一个线程拥有一个输出", [
        "reference.hpp 的主机实现使用 double 乘法和累加，再转换成 FP32 结果。gpu 版 dot 中的一个线程取一个 (r,c)，在自己的寄存器中累加，最后只写一次 c[r*n+c]。各输出互不重叠，内层无需跨线程同步。默认教学规模索引可用 int，实际大型内核必须重新检查乘积溢出。",
        "在 CUDA 版本 0 中 x 轴沿行，连续 lane 写出的 c 下标相隔 N；在版本 1 中 x 轴沿列，连续 lane 写相邻 c。这两版的算术公式、数据类型和全局输出都一样。对于 16×16 的 block，一个 warp 横跨两行，分析时必须考虑这两组 16 个请求。",
      ]),
      s(
        "对照原理独立的参考与工业基线",
        [
          "先测 19×21 输出、K=23 的矩形边，再测整齐尺寸。check.cu 用可精确表示的二进制分数与小整数生成输入，初始化输出为 NaN 位形，使未写尾项容易被发现。程序检查每个值的有限性及误差。一般浮点数据应使用有意义的绝对、相对容差，尤其要注意误差尺度接近零时的行为。",
          "cuBLAS 的经典接口采用列主序。行主序的 C 内存可看作列主序 Cᵀ，于是计算 BᵀAᵀ：先传 B 指针和 leading dimension N，再传 A 指针和 leading dimension K，输出 leading dimension N。直接按 A、B 顺序传参可能在方阵或特殊输入上貌似正确，矩形测试能分辨。",
        ],
        {
          table: {
            headings: [
              "矩阵的行主序外形",
              "同段内存的列主序外形",
              "物理 leading dimension",
            ],
            rows: [
              ["A: M×K", "Aᵀ: K×M", "K"],
              ["B: K×N", "Bᵀ: N×K", "N"],
              ["C: M×N", "Cᵀ: N×M", "N"],
            ],
          },
        },
      ),
    ],
    summary:
      "先定义合法输入和输出，再做 CPU、朴素设备实现与成熟库的等价对照。改变线程坐标已可改变相同算术的代价。",
    exercise: {
      question: "A 为 3×5、B 为 5×7，经典列主序 SGEMM 的 m,n,k 与输入顺序是什么？",
      answer:
        "求 Cᵀ 时列主序 m=7、n=3、k=5。第一个指针指向 B，第二个指向 A，分别按 leading dimension 7、5 解读。",
    },
    task: "先运行 reference_test.cpp，再运行 ./check gemm。交换 cuBLAS 的 leading dimensions 之前先预测哪些矩形输入会报错或数值失配，然后恢复正确版本。",
    lessons: ["gemm", "gemm-hierarchy", "tensors", "memory-access"],
    sources: [cublas, gpuGuide],
    links: [
      file("reference.hpp"),
      file("gemm.cuh"),
      simulation("gemm", "查看分块中的点积"),
    ],
  },
  {
    id: "gemm-reuse",
    title: "让一个输入元素服务多个输出",
    lead: "朴素内核已经能算对每一项，但两个计算不同列的线程还会反复请求同一份 A。下一个问题是如何保留一份数据，并正确交给它的所有消费者。",
    concepts: [
      "Shared Memory Tiling",
      "寄存器微块",
      "数据复用",
      "算术强度",
      "边缘谓词",
    ],
    sections: [
      s("手推一个 4×4 的乘法切成两个 K 阶段", [
        "用 2×2 输出 tile，取左上角四个输出。第一轮每块读取 A[0:2,0:2] 与 B[0:2,0:2]，累加四个长度为 2 的局部点积；第二轮读取 A[0:2,2:4] 与 B[2:4,0:2]。两个阶段覆盖了完整 K 轴。若 A 的两行是 [1,2,3,4] 和 [5,6,7,8]，B 的前两列均为 [1,1,1,1]，第一轮得到 [[3,3],[11,11]]，第二轮再加 [[7,7],[15,15]]，最终为 [[10,10],[26,26]]。",
        "每个阶段只读入两块输入，共 8 个标量，服务 8 次乘加。每个 A 元素被两列结果使用，每个 B 元素被两行结果使用。真实项目 tile=16，在一个完整 K 阶段块内处理 16³ 次 FMA，载入两个 16² 的 FP32 方块共 2,048 B。忽略输出与缓存时，这层全局输入的理想算术强度为 8,192/2,048=4 FLOP/B。",
      ]),
      s("在时间线上安放两道屏障", [
        "tiled 的每个线程先为 left 和 right 各写一个元素。屏障 A 让消费者等到写入可见，随后每个线程对 16 个 q 做乘加。屏障 B 让下一阶段的写入等到所有旧读者用完缓冲。只删掉第二道屏障的错误可能随 warp 调度而出现，不一定每次暴露。",
        "M、N 或 K 有余数时，超出矩阵的载入以零填充，所有线程仍参加块内会合。只有最终写输出时排除越界位置。如果把边缘线程在 kernel 开头提前退出，该线程本来负责搬的整块输入可能也同时缺失。",
      ]),
      s("再让一个线程拥有 2×2 结果", [
        "把 256 个单输出线程改成 64 个线程，每个线程持有四个累加寄存器。对一个 q，取两个 A 值、两个 B 值即可作外积，更新四个输出。块仍负责 16×16 区域。增加每线程复用会改变寄存器使用量、地址计算、每块 warp 数和共享内存访问模式。",
        "这组实现的寄存器版同时改变了线程布局和搬运职责，因此对照的因果范围是整版实现。本次 256³ 实测中，shared 的中位耗时为 0.03495 ms，2×2 register 为 0.03898 ms。要归因到单个因素，应保持搬运映射不变另做消融，并检查 ptxas 报告和实际计数。",
      ]),
    ],
    summary:
      "block 级 tiling 减少反复载入，线程级微块增加寄存器内复用。资源和并行工作划分会共同变化。",
    exercise: {
      question:
        "完整 8×8 输出 tile、K 阶段也为 8，FP32 两个输入块共多少字节？仅计这些载入，算术强度多少？",
      answer:
        "2×8×8×4=512 B；计算 2×8³=1,024 FLOP，所以 2 FLOP/B。输出写回和末块利用率会降低从应用视角算出的强度。",
    },
    task: "在 gemm.cuh 标记 left/right 首次可读和允许覆盖的位置。用矩形 M=19、N=21、K=23 画出右下 tile，核对哪些线程做零填充与写回。",
    lessons: [
      "gemm-hierarchy",
      "gemm",
      "block-barriers",
      "occupancy-limits",
      "roofline",
    ],
    sources: [best, cutlass],
    links: [file("gemm.cuh"), observations, simulation("gemm", "尝试改变 tile 大小")],
  },
  {
    id: "gemm-pipeline",
    title: "从四元素加载到双缓冲和矩阵硬件",
    lead: "现在每位线程能够同时保留多个输出。下一步从内存指令数量、加载与计算依赖、执行单元类型三个不同方向改进，逐步走到 CUTLASS 的主循环。",
    concepts: [
      "Vectorized load",
      "Double buffering",
      "Software pipeline",
      "WMMA/MMA",
      "CuTe layout",
      "CUTLASS epilogue",
    ],
    sections: [
      s("宽加载有两个合法性前提", [
        "四个相邻 FP32 共 16 字节，float4 允许表达一次较宽的数据传送。想重解释地址为 float4*，必须满足地址对齐且四个元素都在有效行内。即使 cudaMalloc 的基址对齐，奇数 leading dimension 也可能让下一行起点不对齐。只检查总数组尾部会把下一行的值错误带进当前 tile。",
        "load_four 先检验 row、col 是否越过矩阵，再检验剩余列数和 16 B 对齐。合法时用向量读，其他位置逐标量读且越界补 0。版本 4 保留版本 3 相同的输出微块。源码使用向量类型是合法性与代码生成机会，可用 cuobjdump --dump-sass ./check | c++filt 查看机器码。在实验归档的 sm_61 构建中，寄存器版没有 LDG.E.128，向量版出现两处；128 位正好对应 4 个 FP32。静态指令数不等同于某次输入上实际执行的次数。",
      ]),
      s(
        "今天算第 t 块，准备第 t+1 块",
        [
          "单缓冲先载入 shared、等待、计算、再覆盖。双缓冲有两个 shared 槽，序言先填 0 号槽。主循环在计算当前槽之前发出下一块的全局读，先将返回值暂存在寄存器，消费当前槽后写入另一槽，在块内屏障后交换两个槽号。最后一轮没有下一块，因此不会多读 K 轴之外的整块数据。",
          "这里的实现是普通 global load 和 shared store，能否隐藏延迟由编译调度、独立指令与硬件决定。Ampere 部分路径还支持 global→shared 的异步复制（例如 cp.async），需要正确的提交、等待和可见性约定。双缓冲会增加共享内存或寄存器预算；把阶段数从 2 改成 3 也可能降低驻留。",
        ],
        {
          table: {
            headings: ["阶段", "可读槽", "下一块在哪里"],
            rows: [
              ["序言", "0 号槽已填好", "尚未请求"],
              ["t=0", "从 0 读", "预取到寄存器，然后写 1"],
              ["t=1", "从 1 读", "预取到寄存器，然后写 0"],
              ["尾部", "只消费最后一槽", "没有下一块"],
            ],
          },
        },
      ),
      s("改变执行单元必须重新核对数值合同", [
        "wmma.cu 将相互对齐的两个 16×16 FP16 矩阵作为一次 warp 的协同工作，累加器和输出为 FP32。32 个 lane 都遵循一样的调用与形状；不能只让包含有效边缘元素的几个 lane 调用。扩展到尾块可先在对齐的暂存面板中补零，完整计算后约束写回。",
        "FP32 输入转换为 FP16 会先损失精度。项目用二进制可精确表示的较小数，好让初次误差只反映数据流。实际训练应额外构造大幅值、小差值与抵消样本。工程 A 这条 WMMA 路径已编译，运行与基准需要支持该指令的 GPU。",
      ]),
      s(
        "把手写循环对照工业主循环",
        [
          "在 CUTLASS 的固定版本阅读器中找 mainloop 的生产者、消费者和 epilogue。CTA tile、warp tile、指令 tile 是不同层级的计算所有权。CuTe 使用 shape 与 stride 将逻辑坐标映射到一个布局，把线程、寄存器片段和矩阵坐标之间的映射显式化。比如 shape=(2,3)、stride=(3,1) 将 (1,2) 映射到 5；对同一存储换视图可让别的迭代顺序使用该值。",
          "主循环的累加完成后，epilogue 可能需要重排数据使全局写回连续，再应用 α、β、偏置或激活。我们的 16×16 标量 tile 只实现了最简单的写回。要解释与 cuBLAS 的差距，可以先比较调度的 tile 数、数据类型、边界占比与生成指令，不能仅凭耗时断言工业库使用了某种流水深度。",
          "用 v3.5.1 的两个示例练习从库接口走到线程所有权。00_basic_gemm 接受 M、N、K、α、β 并将结果与独立实现比较；选择 256、256、256、1、0 先复现本工程的数学问题。再打开 examples/cute/tutorial/sgemm_1.cu，顺序找到 local_tile、local_partition、copy 与 gemm。第一个决定一个 CTA 负责哪些矩阵坐标，第二个按线程进一步划分。装载 A 的 32×8 线程布局与持有输出的 16×16 布局都有 256 个位置，一个线程在两张布局图中可以承担不同的坐标。",
          "以下从空目录获取固定标签。示例选择支持 sm_80 的 NVIDIA 设备和与该版本匹配的 CUDA Toolkit，构建先限定到两个目标。运行 CuTe 教学示例时选整齐的矩阵，避免把它默认的 tile 整除约定带到生产输入。该复现实验与上面的 TITAN Xp 实测采用不同的设备条件。",
        ],
        {
          code: {
            language: "bash",
            source:
              "git clone --depth 1 --branch v3.5.1 https://github.com/NVIDIA/cutlass.git\ncd cutlass\ncmake -S . -B build -DCUTLASS_NVCC_ARCHS=80\ncmake --build build --target 00_basic_gemm sgemm_1 -j2\nfind build -type f \\( -name 00_basic_gemm -o -name sgemm_1 \\)\n# 在上一步列出的两个可执行文件后分别传入以下参数\n# 00_basic_gemm 256 256 256 1 0\n# sgemm_1 256 256 256",
          },
        },
      ),
    ],
    summary:
      "向量加载、流水化和矩阵硬件改变不同的成本。每推进一层都要重新查合法布局、数据类型和实测边界。",
    exercise: {
      question:
        "行主序 FP32，基址按 16 B 对齐、物理行距 19 个元素。第二行从列 0 开始能用 float4 直接读吗？",
      answer:
        "行起点偏移 19×4=76 B，模 16 余 12。当前指针不满足 16 B 对齐，需标量回退或重新排布并保证整段有效。",
    },
    task: "在固定提交源码阅读器中找到第一次等待主循环数据可读的语句，用前文两槽的状态解释它在保护谁；再对照原始样本比较 shared、vector、pipeline 和 cuBLAS。",
    lessons: [
      "gemm-pipeline",
      "mma-precision",
      "ptx-sass",
      "gemm-hierarchy",
      "backend-dispatch",
    ],
    sources: [
      cutlass,
      cute,
      upstream,
      ptx,
      source(
        "CUTLASS v3.5.1 · 基础 GEMM 与独立结果验证",
        "https://github.com/NVIDIA/cutlass/blob/f7b19de32c5d1f3cedfc735c2849f12b537522ee/examples/00_basic_gemm/basic_gemm.cu",
      ),
      source(
        "CuTe v3.5.1 · SGEMM 的 CTA 与线程分块",
        "https://github.com/NVIDIA/cutlass/blob/f7b19de32c5d1f3cedfc735c2849f12b537522ee/examples/cute/tutorial/sgemm_1.cu",
      ),
    ],
    links: [
      source("CUTLASS 主循环逐行注释", "/infra/source/#cutlass-mainloop"),
      file("wmma.cu"),
      observations,
      simulation("tensor-core-tiles", "检查 Tensor Core 的尾块"),
    ],
  },
  {
    id: "stable-rows",
    title: "从行规约到归一化与精确注意力",
    lead: "GEMM 将一条 K 轴变成点积。训练中还有一类行算子，需要先知道整行统计量才能输出任意一个元素。它们能否分块，取决于中间状态是否可合并。",
    concepts: [
      "Softmax",
      "LayerNorm",
      "RMSNorm",
      "在线归一化",
      "因果注意力",
      "Kernel Fusion",
    ],
    sections: [
      s("softmax 先解决溢出，再考虑并行", [
        "将分数 [1000,1000] 加指数直接相加会在常见浮点格式上溢出。先减去共同最大值 m 获得 [0,0]，指数和为 2，输出各 1/2。这个平移同时在分子、分母引入相同因子。GPU 的稳定行 softmax 通常需要求最大值、求指数和、归一化三个逻辑阶段。",
        "LayerNorm 的统计量为均值和中心化方差，RMSNorm 使用平方均值。对 [1,3]，均值 2，方差 1，忽略 ε 与仿射时 LayerNorm 得 [−1,1]，RMSNorm 得 [1/√5,3/√5]。即使两者都含一条行规约，数值和训练语义也不相同。ops.cuh 采用无仿射参数的教学定义，方差除以整行长度，分母内部加 ε。",
      ]),
      s(
        "不用保存所有分数也能合并局部概率质量",
        [
          "对两个分数块保存最大值 m、质量 l=Σ exp(s−m) 和未归一化输出 u=Σ exp(s−m)v。当第二块带来更大最大值时，旧块的 l 和 u 必须乘 exp(m旧−m新)。统一尺度后两块的质量与分子分别相加，最后 y=u/l。空初态 m=−∞、l=u=0，第一条合法分数建立新尺度。",
          "取 s=[0,ln2]、v=[3,9]。第一块状态为 (0,1,3)。第二块使 m=ln2，旧块质量变成 1/2，分子变成 1.5；加入新块后 l=1.5、u=10.5，输出 7，和稠密权重 [1/3,2/3] 的结果一致。因果掩码要求查询行 i 只接收 j≤i 的键，我们没有处理整行全部被屏蔽的情形。",
        ],
        { formula: "m′=max(m,s)， l′=exp(m−m′)l+exp(s−m′)， u′=exp(m−m′)u+exp(s−m′)v" },
      ),
      s("以相同输出比较不同中间结果", [
        "工程 A 的 attention 每个线程拥有一个 (query,输出特征)，重复形成 q·k，再用在线状态累计该坐标，不保存 S×S 分数矩阵。它用于逐坐标验证公式。工业算法在块内共享 K/V、用矩阵硬件摊薄同一分数的重算，并对不同维度选择工作分配。",
        "上一版实机实验保存了真实反例：TITAN Xp、S=1024 的教学融合实现删除了稠密基线显式分配的 16 MiB 分数缓冲，记录的两种中位耗时却是 1.024 ms 和 0.367 ms。源码让我们能核对显式缓冲的有无；实际 DRAM 通信量、峰值 allocator 使用量和哪条流水受限需要分开测量。",
      ]),
    ],
    summary:
      "数学上可合并的统计量允许分块精确求解。少存一张矩阵能改变内存占用，实际耗时还要检验并行与计算代价。",
    exercise: {
      question:
        "对分数块 [ln2] 和 [0]，如果合并时忘记给第二块质量乘 1/2，概率会怎样偏移？",
      answer:
        "小分数块被错误地计作与大分数块同样重，归一化成各 1/2；正确权重依次为 2/3 和 1/3。",
    },
    task: "先运行 ./check rows 的独立 FP64 参考对照，再将 seq=7 的最后一个 V 改变。验证因果约束下前六行输出不受影响。",
    lessons: [
      "row-softmax",
      "normalization",
      "online-softmax",
      "attention-io-tiling",
      "attention-warp-partition",
      "fusion-legality",
    ],
    sources: [
      source(
        "FlashAttention 原论文 · 精确注意力的 IO 分析",
        "https://arxiv.org/abs/2205.14135",
      ),
      source("Layer Normalization 原论文", "https://arxiv.org/abs/1607.06450"),
      source("RMSNorm 原论文", "https://arxiv.org/abs/1910.07467"),
    ],
    links: [
      file("ops.cuh"),
      simulation("online-attention", "在线合并分数块"),
      researchData,
    ],
  },
  {
    id: "ragged-and-extension",
    title: "把变长专家算子接入框架",
    lead: "前一章用相同规则处理整齐的行。当每个专家得到的 token 数不同，矩阵乘法的 K、N 可以一样，而 M 随专家变化。最后把算子合同扩展到分组、框架与研究。",
    concepts: [
      "Grouped GEMM",
      "Block-sparse GEMM",
      "Persistent kernel",
      "PyTorch Extension",
      "Stream semantics",
      "Open research question",
    ],
    sections: [
      s("先把专家的所有权编码成偏移", [
        "设三个专家依次收到 [3,0,1] 行，每行宽 K=7。紧密打包的 A 形状为 [4,7]，偏移表为 [0,3,3,4]，三个参数各是 [7,9]。专家 0 负责 A[0:3]，专家 1 的范围是空区间 [3:3]，专家 2 只读 A[3:4]。输出沿用相同行顺序，随后还需按路由的逆置换交还给 token。",
        "ops.cuh 的 grouped 用一个 CTA 对应一个专家，在自己的行区间里逐点积。这个选择省去多次 kernel launch，负载却服从最大组。若把专家行数扩大到 [512,1,1]，专家 0 的单块会拉长尾。更细粒度的 tile 描述符可让多个 block 分享大专家，但需要为每个 tile 定位专家、起始行与边缘。",
      ]),
      s("从真实 token 行走到 tile 与块稀疏", [
        "设 tile 高为 16，负载 [16,16,0,0] 和 [31,1,0,0] 都有 32 个真实 token，却分别需要 2 和 3 个 tile。如果边缘计算以完整 tile 计费，后者引入更多无效行。Grouped GEMM 保存每组形状；另一种做法将专家运算表示成块稀疏矩阵，只计算存在的块，代价转到索引、块填充和稀疏布局转换。",
        "持久化 kernel 可以让有限数量的 block 多次从任务列表领 tile，减轻块间不均衡和启动开销。若领任务本身造成原子争用、同一时刻可选 tile 太少、或挤占通信需要的 SM，最终延迟仍可能增加。通信生产的 token 何时可消费，须有清晰的生产完成与队列可见性协议。",
      ]),
      s("让框架理解设备、布局和时序", [
        "Python 调用传入的 Tensor 不只是 data_ptr。还携带 dtype、shape、stride、设备编号、生命周期和 autograd 语义。extension.cu 的 lab_mm 先检查 FP32、兼容二维形状、同一 CUDA 设备、连续行主序以及受支持的索引范围。CUDAGuard 切换到输入设备；新张量从 a.options() 创建；然后将当前 CUDA stream 传给 multiply。",
        "返回时无需强制整卡同步，后续同流操作依赖原本的流顺序。若错误地偷偷换回默认流，调用者在另一条流上生产的 A 尚未完成，可能读到旧数据。这个示例仅接受无梯度输入；要用于训练，需注册或定义反向 dA=G Bᵀ、dB=AᵀG，并测试数值梯度、非连续输入策略和分布式调用。",
      ]),
      s("把一个开放问题改成可以推翻的预测", [
        "假设相同真实 token 行数下，尾块浪费可以解释整层时间差。保持 dtype、K、N、GPU 与路由接收矩阵一致，对照偏斜与均衡的组行数，同时记录有效 tile、运行时间及 dispatch/combine。若 tile 加多后 GEMM 耗时没有上升，或者整步差距全落在 All-to-All 尾部，这个解释就不够。",
        "可以先在模拟器控制 expert 行数找相反预测，再让 Project C 的路由记录驱动相同形状的算子实验。若想从算子侧归因，比较时应固定真正到达的 token 顺序、冷/热缓存和库版本；若要解释训练收益，则须将框架与通信重新纳入测量窗口。",
      ]),
    ],
    summary:
      "算子合同除了数学结果还包括分组、布局、设备和 stream。使用独立参考、固定输入以及可推翻的性能假设将工程结果连接到训练研究。",
    exercise: {
      question:
        "tile 高 8、专家真实负载 [9,7,0,0]，最少需要多少个 tile？若物理上把所有 tile 算满，行利用率为多少？",
      answer:
        "ceil(9/8)+ceil(7/8)=2+1=3 个 tile，16 个有效行占 24 个行槽，为 2/3。空专家不占 tile。",
    },
    task: "运行 ./check grouped 并核对 [3,0,1]。在有兼容 CUDA PyTorch 的环境执行 extension_test.py；试着传入非连续转置张量，核对本例的合同错误信息。",
    lessons: [
      "grouped-gemm",
      "dropless-tiles",
      "fusion-legality",
      "megatron-dispatch",
      "backend-dispatch",
    ],
    sources: [
      source(
        "PyTorch · C++/CUDA 自定义算子",
        "https://docs.pytorch.org/tutorials/advanced/cpp_custom_ops.html",
      ),
      source("MegaBlocks 原论文", "https://arxiv.org/abs/2211.15841"),
      cutlass,
    ],
    links: [
      file("extension.cu"),
      file("extension_test.py"),
      simulation("sparse-blocks", "比较专家块的行利用率"),
      source("Megatron 中的 token 分派", "/infra/source/#megatron-dispatch"),
    ],
  },
];
