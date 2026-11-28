import type { Book } from "./types.ts";

const vector = {
  title: "Triton · Vector Addition 教程",
  url: "https://triton-lang.org/main/getting-started/tutorials/01-vector-add.html",
};
const reduction = {
  title: "Triton · Fused Softmax 的读取、归约与验证",
  url: "https://triton-lang.org/main/getting-started/tutorials/02-fused-softmax.html",
};
const matmul = {
  title: "Triton · Matrix Multiplication 的分块与配置",
  url: "https://triton-lang.org/main/getting-started/tutorials/03-matrix-multiplication.html",
};
const runTriton = {
  title: "下载地址模型与 Triton 实现",
  url: "/infra-textbook/triton-blocks.py",
};
const mlir = {
  title: "MLIR 语言规范 · Operation、Value 与 Block",
  url: "https://mlir.llvm.org/docs/LangRef/",
};
const alpa = {
  title: "Alpa 原论文 · 层内与层间策略",
  url: "https://www.usenix.org/conference/osdi22/presentation/zheng-lianmin",
};
const runCompiler = {
  title: "下载可执行 IR 与策略搜索器",
  url: "/infra-textbook/compiler-lab.py",
};

export const tritonBook: Book = {
  id: "triton",
  title: "Triton 与现代 GPU 算子开发",
  domain: "算子语言与编译",
  project: "operators",
  intro:
    "沿 CUDA 中熟悉的地址和输出所有权，改用一段向量表达一个程序实例的工作。用一个能查出尾部破坏的实验起步，逐步加入行归约、矩阵分块和配置选择。",
  outcome:
    "能给定算子契约写出 program id、地址与掩码，解释分块怎样影响精度和资源，并把一个可疑的提速变成可比较的实验。",
  parts: [
    {
      title: "从标量索引进入块程序",
      chapters: [
        {
          id: "programs",
          title: "一个程序实例负责哪一段输出",
          lead: "用 CUDA 写向量加时，常从单个线程负责一个元素开始。现在想保留一块连续地址这个结构，让编译器安排它在硬件上的执行。先为九个数写一个完全可手算的所有权表。",
          concepts: ["程序实例", "tl.program_id", "tl.arange", "mask", "输出单位"],
          prerequisites: ["systems/layout", "cuda/first-launch"],
          lessons: ["triton", "grid-stride-add", "cuda-model"],
          links: [runTriton],
          sources: [vector],
          sections: [
            {
              title: "从输出域反推发射的实例数",
              paragraphs: [
                "令 y[i]=max(0,x[i]+b[i])，x 与 b 为等长连续 FP32 向量，输出空间有 N 个有效元素。选择教学块宽 B=4，一个程序生成四个候选下标。pid 从零开始，起点为 pid×4，需要 ceil(N/4) 个实例。这里的四个位置是语言表达的向量坐标，底层使用多少线程和寄存器由编译配置及目标硬件决定。",
                "N=9 时最后一个程序生成 [8,9,10,11]。若只在写入时屏蔽，输入读取仍可能越界。tl.load 的掩码控制有效读取，other 给无效位置一个值；tl.store 的掩码保护输出。实验额外分配一个值为 7654 的尾哨兵，逐项对照参考，检查哨兵是否改变。",
              ],
              table: {
                headings: ["pid", "候选下标", "应写回的位置"],
                rows: [
                  ["0", "0,1,2,3", "0,1,2,3"],
                  ["1", "4,5,6,7", "4,5,6,7"],
                  ["2", "8,9,10,11", "8"],
                ],
              },
            },
            {
              title: "把地址表翻译成 kernel 里的四行",
              paragraphs: [
                "指针加偏移按元素寻址。tl.program_id(0) 读取发射网格第零维坐标，tl.arange(0,BLOCK) 给出一段编译时长度。两个载入访问对应元素，再逐位置取最大值。两块写入互不重叠，因此结果不依赖实例先后顺序。",
                "下载脚本运行 python3 triton-blocks.py，从终端核对最后一段的每个有效位。在兼容的 CUDA、PyTorch 与 Triton 环境增加 --device，脚本会运行向量加、行 softmax、矩阵乘三只 JIT kernel。在支持的 Linux 环境，如果装有 CPU PyTorch、NumPy 和 Triton，可运行 python3 triton-blocks.py --interpreter，让 Triton 在 CPU 逐程序执行同一份 kernel。默认标准库模式只验证算法与地址。本站以 Python 3.9、Triton 3.1.0、PyTorch 2.5.1+cpu 实际解释运行了这三只 kernel，并用 --compile-sm80 离线生成三个 sm_80 cubin。设备实跑与速度比较需要另在兼容 GPU 上执行。",
              ],
              code: {
                language: "python",
                source:
                  "i = tl.program_id(0) * BLOCK + tl.arange(0, BLOCK)\nvalid = i < N\nx = tl.load(X + i, mask=valid, other=0.)\ny = tl.load(Y + i, mask=valid, other=0.)\ntl.store(OUT + i, tl.maximum(0., x + y), mask=valid)",
              },
            },
          ],
          summary:
            "program id 决定归属，向量坐标表示该实例覆盖的位置，读写分别保护尾部。下一章把一个程序内的各位置用归约连接起来。",
          exercise: {
            question:
              "N=129、B=128，第二个实例内有几个有效载入位置？两个输入分别读取多少个有效元素？",
            answer:
              "第二个实例只保留下标 128，一个有效位置。该实例从两个输入各读一个有效元素，总共两次有效标量读取。",
          },
          task: "分别运行 N=0、1、128、129。将 CPU 模型的掩码故意改成 i<=n，确认额外访问被输入边界或尾哨兵发现，然后修复。",
        },
        {
          id: "row-reduction",
          title: "从逐元素算子到一整行的稳定 softmax",
          lead: "向量加时单个元素只依赖同下标输入。softmax 的每个输出还需要行最大值与一整行的指数和。现在先决定谁拥有完整归约域，再考虑怎样把读写留在同一个程序中。",
          concepts: ["行归约", "中性元", "稳定 softmax", "布局契约"],
          lessons: [
            "online-softmax",
            "row-softmax",
            "normalization",
            "fusion-legality",
          ],
          sources: [
            reduction,
            {
              title: "Triton 官方 · CPU 解释器的执行方式与边界",
              url: "https://triton-lang.org/main/programming-guide/chapter-3/debugging.html",
            },
          ],
          links: [
            runTriton,
            { title: "动手核对在线归一化", url: "/infra/labs/online-attention/" },
          ],
          sections: [
            {
              title: "无效输入应该用什么填",
              paragraphs: [
                "让一个程序负责一行。对 [1000,999,998] 直接求指数容易溢出，减去行最大值后指数变成 [1,e⁻¹,e⁻²]，和约 1.5032，概率约 [0.6652,0.2447,0.0900]。用宽为 4 的块读三列，取最大值前把第 4 个位置填成负无穷，指数阶段该位置自然给和贡献 0。",
                "若把尾部填 0，遇到全负输入，最大值就可能来自无效列；若这一列还参与和，会得到错误的分母。即使有效列概率偶然近似正确，也不能替代针对全负输入的测例。若整行都被 mask，−∞−(−∞) 没有定义，需要先给空行规定输出与处理分支。",
              ],
              formula: "m=maxⱼ xⱼ ，s=Σⱼ exp(xⱼ−m)，pⱼ=exp(xⱼ−m)/s",
              code: {
                language: "python",
                source:
                  "row = tl.program_id(0)\ncol = tl.arange(0, BLOCK)\nv = tl.load(X + row * ROW_IN + col, mask=col < N, other=-float('inf'))\nnum = tl.exp(v - tl.max(v, axis=0))\ntl.store(OUT + row * ROW_OUT + col, num / tl.sum(num, axis=0), mask=col < N)",
              },
            },
            {
              title: "融合减少哪些中间张量",
              paragraphs: [
                "分开的 eager 操作可能写出减最大后的矩阵与 exp 矩阵。一个融合程序可在片上完成归约和除法，再写最终概率。减少显式中间量通常减少全局存储需求，但块宽过大时寄存器压力、溢出和可驻留程序数会改变。",
                "先对每一行检验非负、和近似 1，再对照高精度参考逐项比较。只有行和正确还可能把列顺序打乱。写出所支持的 stride 与输入 dtype，分别决定装载地址与累加精度，再用 profiler 观察实际内核。",
              ],
            },
          ],
          summary:
            "归约域、无效位置的中性元和输出归属一起决定是否可以融合。若一行放不下一个程序，需要用可合并状态或多阶段算法。",
          exercise: {
            question: "两块的 (m,s) 是 (2,1) 与 (1,2)。合并后的 s 是多少？",
            answer:
              "用共同最大值 2，得到 1×exp(0)+2×exp(−1)，约 1.7358。直接相加 3 使用了不同的指数基准。",
          },
          task: "下载 triton-blocks.py。运行 python3 triton-blocks.py 手算三行；在支持的环境再加 --interpreter 或 --device。row_softmax 对 1、3、17、33 列各验证相同值、全负值和很大正值。每行末尾保留哨兵，逐项对照双精度参考。",
        },
      ],
    },
    {
      title: "让分块承担实际代价",
      chapters: [
        {
          id: "tiles-and-tuning",
          title: "矩阵块的地址、累加与调参实验",
          lead: "行 softmax 沿一维归约，矩阵乘沿 K 维归约，并同时为多行、多列输出累加。矩阵布局和输出所有权可以沿用，新增的是跨 K 块的循环与二维装载。",
          concepts: ["tl.dot", "块矩阵乘", "autotune", "形状键", "寄存器压力"],
          lessons: ["gemm-hierarchy", "gemm-pipeline", "backend-dispatch", "ptx-sass"],
          sources: [
            matmul,
            {
              title: "Triton · autotune 配置与 key",
              url: "https://triton-lang.org/main/python-api/generated/triton.autotune.html",
            },
          ],
          links: [
            runTriton,
            { title: "追踪 CUTLASS 主循环", url: "/infra/source/#cutlass-mainloop" },
          ],
          sections: [
            {
              title: "从 3×5 乘 5×2 写出三次累加",
              paragraphs: [
                "设每个输出块 BM=2、BN=2，K 步长 BK=2。M 方向需要两个程序，N 方向一个。对输出 (0,0)，令 A 的首行 [1,2,3,4,5]，B 的首列都是 1。K 的三个片段先给出 1+2=3，再加 3+4=7，最后加 5+0=5，总计 15。末段缺少的 K 位置填 0，因为乘积和的中性贡献是零。",
                "A 的元素地址为 baseA+i×strideAM+k×strideAK，B 为 baseB+k×strideBK+j×strideBN。此处 strideBK 是 B 沿 K 变化时的物理步长，和教学块宽 BK 是两个量。第二个 M 程序只写第 2 行；末块屏蔽写入即使归约已经完成也必不可少。这些极小尺寸用于纸笔推导，真实 tl.dot 的块形状须满足目标后端限制。",
                "下载脚本中 BM 取 16 或 32，BN 与 BK 都为 16。对 M=19、N=21、K=23，BM=16 产生四个程序，右下角程序只拥有 3 行 5 列有效输出。第二个 K 阶段有 7 个有效归约位置，还需补 9 个零。一个错误的物理步长会让原本正确的掩码读到别处，因此测试把 B 建成转置视图。",
              ],
              code: {
                language: "python",
                source:
                  "q = tile * BK + tl.arange(0, BK)\na = tl.load(A + rows[:,None]*SA_M + q[None,:]*SA_K,\n            mask=(rows[:,None]<M) & (q[None,:]<K), other=0.)\nb = tl.load(B + q[:,None]*SB_K + cols[None,:]*SB_N,\n            mask=(q[:,None]<K) & (cols[None,:]<N), other=0.)\nacc += tl.dot(a, b)",
              },
            },
            {
              title: "把参数搜索限制在可证伪的范围内",
              paragraphs: [
                "增大 BM 或 BN 后，同一 K 段可被更多输出共享，但每个程序维护更多累加器。增加流水级数可能拉远装载与消费，也会增加在途缓冲。固定 M、N、K、布局、dtype 与精度模式，先对每个候选检查数值与守卫值，再比较同一设备的稳态中位数。",
                "若选择结果按一个尺寸缓存，之后到来的非对齐形状可能属于另一资源区间。选择调参键要权衡键过多的首次测试成本和键过少的误选。下载脚本的 --compile-sm80 路径使用 Triton 3.1.0 的编译 API。它分别输出 add_relu、row_softmax 和 matmul 三个内核的 cubin 字节数，并在矩阵乘的 PTX 中查验 mma.sync。这个实验回答编译器是否生成了矩阵指令，实际吞吐还要结合硬件计时。把首次编译与调参时间单列；公开最优配置时同时给出落败配置、时钟范围和设备信息，才能解释收益。",
              ],
            },
          ],
          summary:
            "一个配置只在确定的硬件、形状与精度约定下有意义。读工业主循环时，按装载、缓冲、累加、尾处理四个动作对应回程序。",
          exercise: {
            question:
              "如果某个配置把 TF32 与严格 FP32 的结果放在一起计时，怎样判断速度差来自分块？",
            answer:
              "现有对照无法区分。应固定输入、累加与乘法精度设置，逐项检查误差后再改变分块，并单独报告精度模式的对照。",
          },
          task: "运行 python3 triton-blocks.py，核对首输出各阶段为 3、10、15；接着加 --interpreter 或 --device 检验两种 BM。脚本把 B 转置并传入真实 stride，用精确可表示的小分数检查 FP16 输入、FP32 累加，给输出加一整行与一整列哨兵。把 K 从 16 改成 23，指出最后一次迭代哪些输入要补零。",
        },
      ],
    },
  ],
};

export const compilerBook: Book = {
  id: "compiler",
  title: "AI 编译器与自动并行",
  domain: "算子语言与编译",
  project: "training",
  intro:
    "同一段训练程序既能逐操作执行，也能转成可优化的中间表示。先把小程序画成值之间的依赖，再分别判断融合是否合法、并行布局需要怎样的通信、搜索器如何在给定模型中选出计划。",
  outcome:
    "能在可执行的微型 IR 上实现并验证一项图改写，用带重布局代价和内存约束的模型比较策略，并设计检查预测失效的实验。",
  parts: [
    {
      title: "从值到可验证的变换",
      chapters: [
        {
          id: "values",
          title: "把一段前向计算写成值的依赖图",
          lead: "假设训练步返回 relu(2x)。原实现先把倍增后的值交给下一个算子。为了判断这个中间结果能否省掉，编译器必须先知道谁产生它、谁还会读它，以及调用者最终观察哪些值。",
          concepts: ["IR", "SSA", "用户集合", "可观察输出", "别名"],
          lessons: ["fusion-legality", "reverse-autograd"],
          sources: [mlir],
          links: [runCompiler],
          sections: [
            {
              title: "一条边如何表达尚未执行的计算",
              paragraphs: [
                "用三个名字 input、t、y 表示值。记录 t=twice(input)，y=relu(t)。对输入 [−2,0,3]，解释器第一步保存 [−4,0,6]，第二步保存 [0,0,6]。记录里先出现的值才可被后续算子读取。这里每个名字只定义一次，读者可从名字追溯出唯一生产者。",
                "节点的输入输出不同于运行时分配。图中有两个值，可能物化为不同缓冲，也可能在融合内核的寄存器中短暂存在。MLIR 还包含类型、属性、操作、区域和控制流；这个小解释器只实现了单输入的纯操作。遇到写同一存储、随机数或通信顺序，必须扩充语义才能安全变换。",
              ],
              code: {
                language: "python",
                source: 'nodes=[("t","twice","input"),("y","relu","t")]\noutputs=["y"]',
              },
            },
            {
              title: "什么时候可以省掉 t",
              paragraphs: [
                "只输出 y 时，t 只有一个用户。把两步改写成一个 fused(input) 后仍可逐元素验证 y。若调用者也要求返回 t，删除 t 会破坏接口，即使 y 的数值相同。下载脚本把返回值也计为一次使用，只有单个消费者时才执行这项删除中间值的改写。",
                "有多个用户并不禁止所有融合：另一种实现可融合一个消费者并保留或重算生产者。此时需要为额外存储或计算计价。把合法性判定与代价判断分开，才能解释为什么一个正确的变换可能没有被采用。",
              ],
            },
          ],
          summary:
            "图改写以所有可观察输出和副作用为约束。下一章把设备布局也当作值的属性，检查两步边界是否匹配。",
          exercise: {
            question:
              "把 outputs 改成 [t,y]，对于输入 [−1]，仅返回 fused 的 [0] 会漏掉哪个结果？",
            answer: "遗漏 t=[−2]。只测最终 y 无法发现接口被破坏。",
          },
          task: "运行 python3 compiler-lab.py，核对两种 outputs 对应的操作列表。给解释器新增平方操作，先加负数与空输入测试，再增加一个只对单用户生效的改写。",
        },
      ],
    },
    {
      title: "从算子代价到整图计划",
      chapters: [
        {
          id: "layouts",
          title: "值的布局决定边上的重分片",
          lead: "上一章只需保证两个操作在数值上能相连。分布式程序还要求第二个操作拿到正确位置的张量。最便宜的两个局部实现拼在一起，边上的搬运可能使总成本上升。",
          concepts: ["复制布局", "分片布局", "重分片", "代价图", "内存预算"],
          lessons: ["auto-parallel", "tensor-parallel-linear", "parallel-strategies"],
          sources: [alpa],
          links: [
            runCompiler,
            { title: "观察设备网格", url: "/infra/labs/device-mesh/" },
          ],
          sections: [
            {
              title: "先写出可行方案，再找最小值",
              paragraphs: [
                "设串行的两层各能选择复制 R 或分片 S。第一层计算时间分别为 4、2 ms，第二层为 2、3 ms。相邻布局不同时，重分片另需 4 ms。单看层内，第一层选 S、第二层选 R，共需 2+4+2=8 ms；两层都选 S 反而只需 5 ms。这些数是教学模型的输入。",
                "设两层的 R/S 活跃缓冲分别为 (6,4)、(5,3) MiB。计算这一模型的峰值时假设第一层工作区已释放、重分片没有额外常驻缓冲。预算为 4 时只有 SS 可行；预算 3 时第一层任一布局都放不下。真实系统常在边上同时保留旧与新布局，这时需要用时间线计算活跃分配之和。",
              ],
              table: {
                headings: ["布局", "计算+重分片（ms）", "峰值（MiB）"],
                rows: [
                  ["RR", "4+0+2=6", "6"],
                  ["RS", "4+4+3=11", "6"],
                  ["SR", "2+4+2=8", "5"],
                  ["SS", "2+0+3=5", "4"],
                ],
              },
            },
            {
              title: "从穷举走向动态规划",
              paragraphs: [
                "对链式程序，可令 D[i,s] 表示前 i 层完成、当前输出为 s 的最低可行成本。尝试上一个布局 t，加边成本和本层成本后取最小。这样可以复用先前的最优前缀。若两条路径的当前布局相同但未释放的激活不同，就不能把它们不加区分地合并。",
                "在一层内选择切分轴与进程组，在层间决定流水边界，两级搜索面对的约束不同。Alpa 给出结合层内与层间并行化的实际系统，用它的论文核对搜索空间、通信代价与分层求解的条件。",
              ],
            },
          ],
          summary:
            "变量、约束与目标共同定义了搜索器声称的最优性。只有当状态保留了影响后续成本的信息，复用子问题才成立。",
          exercise: {
            question: "重分片成本降到 0.5 ms，内存预算为 6 MiB，原最优解还成立吗？",
            answer: "SR 的成本变为 2+0.5+2=4.5 ms，低于 SS 的 5 ms。预算足以执行 SR。",
          },
          task: "先手算四个成本，运行 python3 compiler-lab.py --transition-ms 0.5。比较 4 MiB 与 6 MiB 的赢家，并说明若重分片需要另一个 3 MiB 缓冲，哪一步必须重新核验。",
        },
        {
          id: "validate-plan",
          title: "把搜索输出变成可反驳的训练预测",
          lead: "求解完成只告诉我们选了哪个计划。要让它在训练中成立，计划中的 rank、张量及更新语义必须与实际执行一致。最后用一个小型对照把求解误差、模型误差和运行时差异拆开。",
          concepts: ["策略导出", "持出配置", "关键路径", "数值等价"],
          lessons: [
            "scaling-experiment",
            "backend-check",
            "cluster-triage",
            "communication-tail",
            "auto-parallel",
          ],
          sources: [
            alpa,
            {
              title: "UniAP · 层内与层间联合优化原论文",
              url: "https://openaccess.thecvf.com/content/CVPR2025/papers/Lin_UniAP_Unifying_Inter-_and_Intra-Layer_Automatic_Parallelism_by_Mixed_Integer_CVPR_2025_paper.pdf",
            },
          ],
          sections: [
            {
              title: "组成员比一个乘积更具体",
              paragraphs: [
                "对四个 rank，若 TP 组是 {0,1} 和 {2,3}，对应权重分片的数据副本可能是 {0,2} 和 {1,3}。两维都写成 2，并不能说明哪个 rank 持有相同参数坐标。测试先导出组成员、形状和每组操作，再从同一初始参数与有效 token 看一次更新。",
                "若 loss 一致但参数更新不同，可能是分母、梯度缩放或复制组归约错误。若更新一致而时间与预测不符，再分解图边、算子、调度与空闲区间。避免用另一套并行布局的测量直接评价当前求解器。",
              ],
            },
            {
              title: "留下能失败的对照",
              paragraphs: [
                "从测得的几种消息大小拟合 α+βn，留出另一个大小和一种拓扑；在持出项上分别记录绝对误差与方案排序。预测 A 比 B 快但实测顺序相反，比训练集上误差小更直接地揭示决策问题。",
                "将求解耗时与每步节省的时间放在同一账本。若搜索额外花 60 秒，稳态每步真能省 20 毫秒，需要 3000 步才刚好抵消搜索开销。发生重启或形状变化后，先检查原计划是否还能复用。",
              ],
            },
          ],
          summary:
            "把候选计划的数学约束、导出的配置与真实运行分开保存，才能追溯一次错误决策。",
          exercise: {
            question:
              "同一套剖析数据既拟合通信模型又选计划，如何检验它是否能处理另一批消息？",
            answer:
              "事先留出消息区间或拓扑，在独立作业上测关键路径与方案排序；把训练集拟合误差和持出预测误差分别报告。",
          },
          task: "在 Project B 输出一次更新中的并行组与张量大小。给一个组成员顺序施加可控扰动，在小规模数值对照中定位先出错的坐标。",
        },
      ],
    },
  ],
};
