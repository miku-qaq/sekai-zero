import type { Book, Chapter } from "./types.ts";
import {
  blocksPaper,
  core,
  coreReader,
  dispatcher,
  moeDemo,
  router,
  source,
  tutelPaper,
  util,
} from "./moe-refs.ts";
import { megatronBook } from "./moe-megatron.ts";

const routing: Chapter = {
  id: "routing",
  title: "从一层稠密网络到一份路由表",
  lead: "先看普通前馈层。一个 token 可以表示成 H 个浮点数，一层网络把这行数据乘一个矩阵、经过非线性函数，再乘第二个矩阵。现在有四套独立的参数，希望不同 token 能学到不同变换，又不想每个 token 都跑四套矩阵。我们要解决的第一个问题，是怎样选、怎样合并，以及这样的选择究竟能从损失中学到什么。",
  concepts: [
    "token 表示",
    "Expert FFN",
    "router logits",
    "Top-k",
    "门控梯度",
    "辅助损失",
  ],
  prerequisites: ["systems/layout"],
  sections: [
    {
      title: "增加参数与增加单个 token 的运算是两件事",
      paragraphs: [
        "设每个输入有 H=4 个数，隐层有 I=6 个数。每位专家持有 W₁[4,6]、W₂[6,4]，合计 48 个参数，忽略偏置。一个 token 经过专家 e 得到长度仍为 4 的行。SiLU(u)=u·sigmoid(u) 对每个元素进行处理，它让两个线性变换之间能表达非线性关系。四个专家共有 192 个参数。",
        "若每个 token 只访问其中两位专家，专家矩阵乘仍只执行两份。额外的路由器 R[4,4] 产生四个候选得分。算术节约的代价是每次输入都会改变哪些行由哪位专家处理；后面几章处理的通信与排布困难都来自这项选择。",
      ],
      formula: "zₑ(x) = SiLU(xW₁,ₑ)W₂,ₑ；a = xR；y = Σⱼ gⱼ zₑⱼ(x)",
    },
    {
      title: "真的算一次选人与归一化",
      paragraphs: [
        "第一行 x=[1,0,0,0]。在项目里，xR 恰好读出 R 的第一行 [3,1,0,2]。取两个最高分得到 E0、E3，再在已选得分 3 和 2 上做 softmax，权重为 0.7311 和 0.2689。这样两个分支的和仍为 1。先算全专家概率再只保留二者，若不重新归一化，得到的幅值会不同。",
        "把这一步重复八次，但保留原始 token 编号。相同编号所属的两行即使中途分开去不同进程，最后也要回到同一位置。项目的输入类型决定候选顺序，乘以正的缩放因子会改变权重大小、保留此例的选人顺序。",
      ],
      table: {
        headings: ["token 编号", "非零输入维度", "选中的专家（按得分降序）"],
        rows: [
          ["0、7", "0", "E0 → E3"],
          ["1、2", "1", "E1 → E0"],
          ["3", "3", "E3 → E2"],
          ["4、5、6", "2", "E2 → E1"],
        ],
      },
    },
    {
      title: "用损失训练门控与专家",
      paragraphs: [
        "若上游给输出向量的梯度 v，第 j 分支输出的梯度为 gⱼv。对该分支的已选 logit 求导得到 gⱼ·vᵀ(zⱼ−y)。例如标量专家给出 1 与 3，权重为 3/4 和 1/4，y=1.5、v=0.5，于是两项 logit 梯度为 −0.1875 和 +0.1875。两个分量抵消，符合同时平移得分不改变 softmax 的性质。",
        "top-k 的离散编号在局部保持固定；处于排序并列边界时，微小扰动可能改变选人的离散结果。因此数值差分应先检查正负扰动前后的编号。本项目还计算全专家 softmax 的平均概率 P，与每位专家占全部选择的比例 f 构成 EΣfₑPₑ。f 是离散计数，P 可微。工程中把这个辅助目标乘 0.01 后加到均方主目标上。其作用是给路由器附加训练信号，不能从一个辅助值直接读出链路耗时。",
      ],
      code: {
        language: "python",
        source:
          "ids, gates, prob = route(x, router)\nfreq = torch.bincount(ids.flatten(), minlength=4) / ids.numel()\ny, aux = reference(x, router, w1, w2)\n(y.square().mean() + 0.01 * aux).backward()",
      },
    },
  ],
  summary:
    "先确定可微的目标和 token 身份，再引入多个设备。工程参考实现逐行执行专家，不依赖重新排序、通信与分桶，因此可以独立发现这些步骤中的错误。",
  exercise: {
    question:
      "若 k=1 且仅在已选的一个 logit 上做 softmax，主目标能否通过这个归一化权重给 router 提供梯度？",
    answer:
      "单元素 softmax 恒为 1，沿该权重的主损失梯度为零，离散选人也不给通常的反向传播贡献导数。使用全专家 softmax 的选中概率、辅助损失或另一种估计方式时，要重新写出梯度路径。",
  },
  task: "运行 Project C 的 layers.py，比较普通与偏斜两组输入的专家计数；手工把第一组每个编号在表中出现的次数与输出 [4,5,4,3] 对齐。",
  lessons: ["moe-routing", "moe-aux-loss", "decoder-block"],
  sources: [
    core(router, 394, 460, "TopKRouter 从 logits 生成概率与 routing map"),
    core(util, 33, 95, "固定版本负载均衡损失的归一化约定"),
  ],
  links: [moeDemo],
};

const dispatch: Chapter = {
  id: "dispatch",
  title: "把路由表变成双向通信",
  lead: "上一章的一行输入可以直接索引四套权重。假设 rank 0 只存 E0、E1，rank 1 只存 E2、E3。rank 是同一通信组中进程的编号。现在某些 token 在自己的进程里根本找不到权重。要把数据送去计算，还得保证回来时能认出它是谁。",
  concepts: [
    "EP",
    "排列与逆排列",
    "变长 all-to-all",
    "send splits",
    "接收分片",
    "伴随交换",
  ],
  sections: [
    {
      title: "分配行是交换的最小单位",
      paragraphs: [
        "rank 0 持有 token 0–3，产生八行分配，其中五行去 rank 0，三行去 rank 1。rank 1 的八行各有四行去两个目的地。把目的地编号稳定排序后，同一目的地的行成为连续区间。每个进程发送的区间数等于组大小，发送的总行数等于本地 token 数乘 k。",
        "接收方不能照抄自己的发送行数分配缓冲区。rank 0 读取下表的第一列，先接收来自 rank 0 的五行，再接收来自 rank 1 的四行。它收到九行，rank 1 收到七行。先交换计数，再按列和分配输出，才容得下非均匀负载。",
      ],
      table: {
        headings: ["来源", "去 rank 0", "去 rank 1", "合计"],
        rows: [
          ["rank 0", "5", "3", "8"],
          ["rank 1", "4", "4", "8"],
          ["接收合计", "9", "7", "16"],
        ],
      },
    },
    {
      title: "从一个 token 追到它的两个返回地址",
      paragraphs: [
        "token 0 发给 E0 的行停留在本进程，发给 E3 的行排进送往 rank 1 的小段。payload 载有激活的一行，还要给对端足够的信息选择本地专家。项目分开发送局部专家号，不把全局 token 序号当作远端权重下标。到了目的地先按局部专家号组织计算，将结果恢复为接收时的行顺序，才能按源进程还回去。",
        "在发起端把返回分片拼回打包时的顺序，再应用 order.argsort() 回到 [token,k,H]。这时才沿 k 维做带权和。不能交换这两个逆序步骤：前者恢复收件箱顺序，后者恢复原始分配顺序。若只验证 shape，即使 token 0 和 token 7 的数据被互换也不会报错。",
      ],
      code: {
        language: "python",
        source:
          "owners = ids.flatten() // 2\norder = owners.argsort(stable=True)\npacked = x.repeat_interleave(2, dim=0)[order]\n# 去程 send/recv；回程交换 recv/send\nbranches = returned[order.argsort()].reshape(len(x), 2, 4)",
      },
    },
    {
      title: "反向时哪条路需要归约",
      paragraphs: [
        "单次 all-to-all 只是重新放置行。它的雅可比是置换，反向把输入和输出分片列表互换即可。一个 token 被复制两次的步骤却是另一种映射：来自两位专家的输入梯度需要在该 token 汇合。框架可以对 repeat_interleave 的反向完成这个相加。router(x) 的导数还另外回到 x；只对专家路径求和会少一项。",
        "把所有 token 改送 E0、E1 时，rank 1 收到的专家行数会变成零。这个进程仍然发出了数据，后续还要收回结果。不能因为“我没有本地专家工作”就提前退出集合操作。空张量和零长度分片仍须留在相同的调用顺序里，空专家权重的梯度应为零。",
      ],
    },
  ],
  summary:
    "矩阵的行决定发送，列决定接收，非对角项决定远端载荷。前向置换、复制和门控是三种不同的映射，反向分别需要逆置换、求和与乘权。",
  exercise: {
    question:
      "在普通矩阵中，每行有 4 个 FP64，单向跨进程激活是多少字节？若只换成 BF16，其余形状不变呢？",
    answer:
      "非对角行数 3+4=7。FP64 为 7×4×8=224 B，BF16 为 56 B。专家编号、去程概率、回程、反向、协议开销以及本地拷贝都须另列。",
  },
  task: "运行 train.py --schedule serial。先写下偏斜路由时两个 rank 的 recv，再核对 send=[[8,0],[8,0]] 和 rank 1 的零行计算仍然通过反向对照。",
  lessons: ["collectives", "moe-routing", "expert-placement", "megatron-dispatch"],
  sources: [
    core(dispatcher, 424, 545, "Megatron 计算各组输入输出 splits"),
    core("tensor_parallel/mappings.py", 420, 461, "变长 all-to-all 的前向和反向"),
  ],
  links: [coreReader],
};

const grouped: Chapter = {
  id: "experts",
  title: "让不等长的专家输入变成矩阵乘",
  lead: "通信交付的是一串接收行，而 GEMM 需要有规律的矩阵。上一章的九行分属两位专家，不能全部乘同一个 W。先为四行和五行各调一次矩阵乘，然后研究能否合并调度，才能说清 grouped GEMM 解决的是什么。",
  concepts: [
    "专家 FFN",
    "分组 GEMM",
    "padded bmm",
    "tile 尾块",
    "dropless",
    "有效 FLOP",
  ],
  sections: [
    {
      title: "从单条分支到两次批矩阵乘",
      paragraphs: [
        "把同一专家 e 的 Rₑ 行排成 Xₑ[Rₑ,H]。第一次矩阵乘生成 Uₑ[Rₑ,I]，逐元素应用 SiLU，再乘 W₂,ₑ[I,H]。合起来是 Yₑ[Rₑ,H]；重新排列行不改变每行的映射，前提是两次矩阵乘之间仍配对同一专家的权重。",
        "项目先求每位专家的计数和前缀起点。若局部专家号是 [1,0,1]，稳定排序结果 [1,0,2]；两组占用 [1,2]，组内下标依次为 [0,0,1]。令容量 C=2，写进扁平槽 0、2、3，把这些位置视为 [2,2,H]。两次 torch.bmm 后按同样槽位读出真实行，再执行排序的逆映射。槽 1 是填充，不参与目标函数。",
      ],
      table: {
        headings: ["原接收行", "局部专家", "槽号", "恢复位置"],
        rows: [
          ["0", "1", "2", "0"],
          ["1", "0", "0", "1"],
          ["2", "1", "3", "2"],
        ],
      },
    },
    {
      title: "相同的数学工作量并不保证相同的内核代价",
      paragraphs: [
        "普通样本的 rank 0 计算 E0=4 行、E1=5 行。每个专家都补到 5 行，就执行了 10 行空间的乘法；rank 1 的 [4,3] 补到 4，占 8 行。整个 EP 组 18 个槽中有 16 行有用。若 E0=8、E1=8 而其余全空，rank 0 的有效占比达到 100%，rank 1 却完全等候。单一“填充利用率”解释不了组内最慢进程。",
        "计一次乘加为 2 FLOP，两次线性层每条有效分配行约 4HI FLOP。这里只算前向矩阵乘，未含 SiLU、归约、router 或反向。工业 grouped GEMM 通常把每位专家的行数交给一个调度器；小专家的尾 tile、权重读取与不均匀驻留仍在。教学 bmm 会真的执行填充槽，两种实现的内核数和硬件吞吐要分别测量。",
      ],
      formula: "有效矩阵 FLOP ≈ 4HI ΣRₑ；教学填充行数 = Σᵣ E_local maxₑ∈ᵣ Rₑ",
    },
    {
      title: "从样本负载决定是否值得换实现",
      paragraphs: [
        "若每个专家仅有 1–2 行，逐专家启动两次 GEMM 的固定开销可能占主导；若一个专家有大量行，在所有专家间统一容量则可能浪费绝大部分乘法。面对实际 trace，先保留每个专家的完整行数分布，再喂给逐专家循环、教学 padded bmm 和工业 grouped 实现。保持 dtype、激活函数、参数与输出布局一致。",
        "将扁平输出与逐 token 参考比较，再分别对 x、router、W₁、W₂ 求导。单靠总 loss 相近会遮住行交换或梯度缩放。真正愿意部署 grouped 内核前，还要比较初始热身、不同并发流及整层的 dispatch、combine 是否成为新瓶颈。",
      ],
    },
  ],
  summary:
    "同一专家内部可把独立行合并成 GEMM；专家之间可以共享调度，但参数和有效边界仍彼此独立。吞吐分析应同时保留真实行数、填充行数和各 rank 完成时刻。",
  exercise: {
    question:
      "两个局部专家分别有 1 和 9 行，用 padded bmm 共执行多少行槽？改用行 tile=4 的分组内核，有多少个行 tile？",
    answer:
      "同容量需要 2×9=18 个槽，有效 10 行。按每位专家向上取整则为 ceil(1/4)+ceil(9/4)=4 个行 tile，覆盖 16 行位置；边界谓词可屏蔽无效行。实际指令与时间依内核而异。",
  },
  task: "运行 grouped.py，比对 15 组输入与三类梯度。在 layers.py 中打印 slot、order 和 capacity，用 [1,0,1] 核对表格。然后在普通、空专家两种输入上运行原有的梯度断言。",
  lessons: ["grouped-gemm", "dropless-tiles", "gemm", "expert-placement"],
  sources: [
    source(
      "blocks",
      "megablocks/layers/dmoe.py",
      239,
      288,
      "按专家行数组织的 grouped 路径",
    ),
    source("blocks", "megablocks/layers/mlp.py", 397, 490, "两次 grouped GEMM 及反向"),
  ],
  links: [
    { title: "论文索引中的 MegaBlocks", url: "/infra/research/#paper-megablocks" },
  ],
};

const overlap: Chapter = {
  id: "overlap",
  title: "给通信和计算安排先后，再判断能否重叠",
  lead: "若等所有 token 抵达才开始全部专家计算，链路和算力会轮流空闲。把本地四个 token 分成前后两块，前块计算时后块的数据已经可以发送。这个直觉只有在依赖、缓冲寿命和各进程调用顺序均满足时，才是一段可靠的并行程序。",
  concepts: [
    "工作句柄",
    "流水分块",
    "异步 collective",
    "关键路径",
    "缓冲区寿命",
    "进程同步",
  ],
  sections: [
    {
      title: "画出一个可以执行的时序表",
      paragraphs: [
        "记 D 为分发，E 为专家计算，C 为归还。对同一块有 Dᵢ→Eᵢ→Cᵢ。不同块共享只读专家权重，E₀ 不依赖 D₁ 的结果，因此可在提交 D₁ 后执行 E₀。项目先按两块分别交换计数，所有 rank 对相同顺序的逻辑集合操作达成一致，随后才允许提前启动下一块。",
        "取一个纯教学模型，D₀、D₁ 各 3 个时间单位，E₀、E₁ 各 5，C₀、C₁ 各 2。串行为 20。若 D₁ 与 E₀ 使用独立资源，D₁ 的 3 单位可藏在 E₀ 的 5 单位里，按项目的顺序其余都串行，则总长 17。17 是给定执行顺序、两种独立资源及固定服务时长的结果。若网络搬运与专家计算争用内存带宽，两者同时运行时可能都变慢，只能通过测量判断端到端收益。",
      ],
      table: {
        headings: ["阶段", "可用哪些数据", "必须等什么"],
        rows: [
          ["发 D₀", "块 0 已打包", "recv splits 已知"],
          ["发 D₁、算 E₀", "块 1 的缓冲独立", "块 0 的 payload 与专家号均就绪"],
          ["C₀ 与 E₁", "块 0 的分支结果", "读取块 1 前等待 D₁"],
          ["反向", "本次前向的拆分表", "所有 rank 按对应次序执行逆交换"],
        ],
      },
    },
    {
      title: "异步 API 返回了什么",
      paragraphs: [
        "Gloo 的 async_op=True 给调用者 Work 句柄。函数返回只表示本线程可以继续提交独立工作。写入目标张量的操作可能尚未完成。dispatch.py 让 Transfer 同时保留发送张量和 Work，finish() 逐个 wait 后才读接收结果。不能把 packed 的内存交给下一块复用，也不能提前读取 incoming。",
        "各进程可以在不同绝对时间进入集合操作，但同一组的逻辑调用序列必须能一一匹配。若 rank 0 发下一块的特征而 rank 1 发本块的返回，分片长有时会碰巧相等，这样可能交换错误张量而不是立即报错。给操作命名，把两个 rank 的事件序列先各自排好，再按逻辑编号配对。",
      ],
    },
    {
      title: "一次 trace 能证明多少",
      paragraphs: [
        "用 --trace-dir 导出每个进程的 CPU trace，找 dispatch-1 和 expert-0 的先后，另找 wait-dispatch-1 和 expert-1。项目的旁路脚本检查实际提交次序。host 事件不能直接给出每条链路的占用，也不能把不同进程的时间戳当作天然对齐的设备时钟。",
        "不挂 profiler 再测配对样本。每个 rank 在独立分配完成后同时从 barrier 进入计时区，计时从发特征到恢复 y；两端取最大值。这个窗口排除了路由、计数预处理和全部反向，所以整步收益要另外采集。小输入和 CPU/Gloo 可用于澄清依赖与核验数值，不代表多 GPU 中 NCCL kernel 与 tensor core 的并发效率。",
      ],
    },
  ],
  summary:
    "先把可重排的依赖表达成正确程序，再分开核验异步提交、实际重叠与端到端收益。只要串行与异步得出的梯度或一次更新不同，性能对比就失去同一工作负载的前提。",
  exercise: {
    question: "在上面的时序模型中，若 E₀ 只有 1 单位、D₁ 仍需 3，最多能掩盖多少 D₁？",
    answer:
      "最多 1 单位，余下 2 单位尚未被 E₀ 覆盖。能否再与 C₀ 并行取决于链路与实际的发射顺序；不能直接认为这两项独立。",
  },
  task: "分别以 --schedule serial 和 --schedule async 加 --trace-dir 录制，再用 trace_report.py 按相应 schedule 检查。预期只有异步版本会在 expert-0 之前提交 dispatch-1。",
  lessons: ["communication-tail", "trace-critical-path", "moe-routing", "streams"],
  sources: [
    tutelPaper,
    source("tutel", "tutel/impls/overlap.py", 8, 66, "Tutel 的分片、流交接和计算循环"),
  ],
  links: [{ title: "对照设备时间线与计时窗口", url: "/infra/benchmarks/#cuda-trace" }],
};

const tutel: Chapter = {
  id: "tutel",
  title: "读 Tutel：从不规则选择到有槽位的流水线",
  lead: "教学项目按真实行数分配接收缓冲。若预先约定每位专家接收多少槽，交换的形状更规则，编写通信计算流水线也更容易；代价是空槽、容量溢出和不同的优先级。带着这个权衡读 Tutel，比搜索一次 all_to_all 更容易理解整个运行时。",
  concepts: ["容量因子", "编码槽位", "门控编码器", "异步流", "Tutel", "优先路由"],
  sections: [
    {
      title: "从入口追到专家内核",
      paragraphs: [
        "固定提交 f6610fd 的 tutel/impls/moe_layer.py 构造 MOELayer，在初始化时登记 gate 和 experts，并建立进程组与本地专家的关系。forward 接受末轴是特征的输入，把前面的样本轴整理成二维行。gate 生成 logits，再经选路得到同时约束编码与解码的 critical data。",
        "按三个目录分工：impls/fast_dispatch.py 计算每条分配的专家编号、槽位、门控权重和容量；experts/ffn.py 持有各本地专家的前馈参数；impls/communicate.py 把集合通信、流交接和反向封成 autograd 操作。第一次沿单一普通 FFN 路径读。预处理、自适应并行、量化和特定推理 kernel 有各自分支，需从本次输入和配置判断是否进入。",
      ],
    },
    {
      title: "为第二选择预留正确的偏移",
      paragraphs: [
        "假定两枚 token 的选择依次为 [E0,E1]、[E0,E1]。在关闭按重要性排序时，第一选择的掩码在 E0 上作前缀计数，两行进入槽 0、1；第二选择均进入 E1 的槽 0、1。若第二枚的选择改为 [E1,E0]，E0 的第二选择必须从该专家已被第一选择占用的数量之后开始。读 extract_critical 中的 acc_base，它把前几轮选择在每位专家上的计数加到新一轮槽位上。",
        "选择容量时，此提交对正 capacity_factor 先取 ceil(本地样本数/E)，再与系数相乘取整，乘 top_k，最后按 alignment 对齐。未优先重排时，先到的分配获得较低槽位。若实际占用超过容量，必须按编码内核的边界语义检查哪些分支得以执行；比较两个实现之前固定丢弃策略和实际接纳的 token 分支。",
      ],
    },
    {
      title: "沿着反向和两条流核对读写者",
      paragraphs: [
        "fast_encode 把数据写进 [专家,容量,H] 的槽，专家侧读取这些槽并应用每个专家的权重，fast_decode 将有效的分支读回。GatingEncoder 和 GatingDecoder 都显式定义 backward，里面分别要把激活梯度送回正确行、在需要时形成 gate 梯度。is_postscore 决定权重在哪一侧参与，不可因为解码后位置正确就再乘一次。",
        "实际写地址可在 jit_kernels/sparse.py 的 create_forward 跟到。以 FP32、H=4、容量 2 为例，E1 的槽 0、列 3 对应一维偏移 (1×2+0)×4+3=11。若传入槽 2，内核先检查 location < capacity，这个分支不会写入。create_backward_data 在越界时把该分支输入梯度写零。掌握这个界限后，再去问哪些 token 在容量紧张时丢失了梯度。",
        "单层打开 a2a_ffn_overlap_degree>1 且输入在 CUDA 设备上时，forward 进入 overlap.py。它要求切分维度可整除。当前流 release 后通信流 acquire，被分发数据到达后计算流才能进入 expert_fn，计算完再把输出交回通信流。修改实验先在这个执行路径的边界记录每块的容量和进入时刻；比较前后输出、活跃槽数与反向结果，再使用设备时间线辨别忙碌时段是否交叠。",
      ],
    },
  ],
  summary:
    "固定槽位把动态路由转成规则布局，排序、容量和 stream 边界共同决定哪些分支被执行、何时结果可读。跨项目比较应对齐接纳率和权重乘入位置。",
  exercise: {
    question:
      "两枚 token 的选择是 [E0,E1]、[E1,E0]。第二枚对 E0 的第二选择为什么不能写槽 0？",
    answer:
      "第一枚的第一选择已占 E0 的槽 0。两轮的掩码若各自从零编号，会互相覆盖。加上 E0 在第一轮的计数 1，让第二枚写入槽 1。",
  },
  task: "在固定提交打开 extract_critical，把两个 token 的 masks_se、acc_base 与 locations_s 手工写三列。再在纸上把槽容量限制为 1（这是手工设定，默认系数在本例中得到 2），列出哪两条分配将落在可用槽位之外。",
  lessons: ["moe-routing", "communication-tail", "dropless-tiles"],
  sources: [
    tutelPaper,
    source("tutel", "tutel/impls/moe_layer.py", 86, 115, "构造 gate 和专家配置的入口"),
    source("tutel", "tutel/impls/moe_layer.py", 257, 367, "选路、编码、专家调用与解码"),
    source("tutel", "tutel/impls/fast_dispatch.py", 143, 205, "槽位和对齐容量"),
    source("tutel", "tutel/impls/fast_dispatch.py", 16, 83, "编码与解码的显式反向"),
    source("tutel", "tutel/experts/ffn.py", 52, 119, "本地专家权重与执行分支"),
    source("tutel", "tutel/impls/communicate.py", 302, 411, "计算流与 NCCL 流的交接"),
    source("tutel", "tutel/impls/overlap.py", 8, 66, "流水切分与恢复"),
    source(
      "tutel",
      "tutel/jit_kernels/sparse.py",
      16,
      64,
      "实际 CUDA 编码与反向数据内核的地址和容量判断",
    ),
  ],
  links: [{ title: "Tutel 论文的实验和局限", url: "/infra/research/#paper-tutel" }],
};

const blocks: Chapter = {
  id: "megablocks",
  title: "读 MegaBlocks：用稀疏结构保留全部分配",
  lead: "若容量固定，热门专家满槽后只能舍弃或重排部分分支。若按最热门专家把所有槽都加大，大量算术可能用于填充。MegaBlocks 的 dropless 路径选择保留所有有效分配，同时只为实际存在的专家块安排主要计算。",
  concepts: [
    "块稀疏拓扑",
    "dropless routing",
    "SDD",
    "DSD",
    "稀疏转置",
    "grouped GEMM",
  ],
  sections: [
    {
      title: "稀疏发生在大矩阵的哪个位置",
      paragraphs: [
        "把所有专家的第一个投影横排成 W=[W₀,W₁,…]。每行激活只应计算属于该分配专家的输出列段。如果把整个结果都算完再乘零掩码，就失去了专家稀疏性的好处。把行按专家排列后，有效结果集中形成一串对角方向的块。这个布局允许在已知结构上计算 dense×dense→sparse（SDD），激活后再做 sparse×dense→dense（DSD）。",
        "再追到 backend/kernels.py 的 Triton 程序 _padded_copy。每个 program 由自己的编号和 bin_ids 得知负责哪条已排序分配。bins 给出各专家真实行的累积终点，padded_bins 给出补齐后的累积终点。对于 E0 有 3 行、补到 4 行的例子，E1 的第一条分配在排序后编号 3，在填充输出中编号 4。守住这个相差一行的地址变换，才能把真实 token 写入正确专家块。",
        "用行块大小 2 做纸面例子：E0 有 3 行、E1 有 1 行，分开向上对齐后分别占 4 行与 2 行，保留 4 条有效分配，另有 2 个边界位置。纸面块大小只为演算，固定源码 ParallelDroplessMLP 实际使用 blocking=128，FFN 的局部维度还须满足块宽约束。dropless 指对容量溢出的处理，不代表没有尾块、没有填充或没有路由代价。",
      ],
    },
    {
      title: "在源码中重建一份动态拓扑",
      paragraphs: [
        "在固定提交 952db33 中先打开 layers/router.py 的 LearnedRouter.forward 记录 scores、选中权重和 top_experts。layers/moe.py 的 MoE 构造 router 和专家子模块，ParallelMLP 根据是否开启专家并行选择本地或分布式 forward_fn。dmoe.py 的 dMoE 采用 ParallelDroplessMLP；后者构造相应 MLP 并设置块宽。",
        "跟踪 sparse_forward_once 时，indices_and_padded_bins 用专家排序和计数建立真实边界及补齐边界。padded_gather 产生按专家分段的行。topology 将 padded_bins 映射成块列编号和行偏移，还构造转置所需的索引。稀疏拓扑只描述哪里有块；权重和激活值仍需通过实际内核搬运计算。局部结果经 padded_scatter 写回原顺序并组合门控权重。",
      ],
    },
    {
      title: "区分论文中的机制及本次真正经过的后端",
      paragraphs: [
        "同一个固定提交支持 mlp_impl='sparse' 与 grouped 两条 dropless 路径。前者的 SparseMLP 可沿 stk.ops.sdd、激活、stk.ops.dsd 阅读；后者按真实 tokens_per_expert 调用 grouped GEMM。开启特定的 memory-optimized 变体时，显式 backward 会使用转置结构或相应分组矩阵乘构造参数与输入梯度。仅看配置名带有 dMoE，无法推断是哪个 GPU kernel。",
        "EP 开启后，moe.py 的 parallel_forward_once 先交换接收计数，再交换数据和计算分组信息，局部专家完成后按来源恢复。读 layers/all_to_all.py 核对逆交换的 splits。在不影响输出的位置记录每个训练步的有效分配数、各专家对齐行数及专家内核时间，再与原布局、相同路由和相同参数比较。若观察到小专家过多使尾块浪费主导，这正是限制条件。",
      ],
    },
  ],
  summary:
    "块稀疏和 grouped 是两种实现路径，两者都要承受从输入路由到局部布局的转换。读论文结论时要回到该版本、该配置、该负载下真正调用的内核。",
  exercise: {
    question:
      "四个本地专家接收 [129,1,0,126] 行。在各专家独立补到 128 的倍数时有多少个行块，多少实际行？",
    answer:
      "2+1+0+1=4 个行块，共 512 个行位置，真实行数 256。这里只算行方向，实际二维块数还需乘局部 FFN 宽度方向的块数。",
  },
  task: "在固定源码为一次本地前向列出 grouped 与 sparse 共有的输入，再列出只有 sparse 需要的 padded_bins、块结构和转置索引。由这些结构估计 128 行边界两侧的工作量变化。",
  lessons: ["dropless-tiles", "grouped-gemm", "expert-placement"],
  sources: [
    blocksPaper,
    source("blocks", "megablocks/layers/router.py", 61, 114, "Router 构造与专家选择"),
    source(
      "blocks",
      "megablocks/layers/dmoe.py",
      18,
      205,
      "设计块结构、排序、补齐与稀疏前向",
    ),
    source(
      "blocks",
      "megablocks/layers/dmoe.py",
      239,
      326,
      "grouped 对照路径与 dMoE 类型",
    ),
    source(
      "blocks",
      "megablocks/layers/moe.py",
      237,
      425,
      "专家并行的计数、搬运与逆操作",
    ),
    source("blocks", "megablocks/layers/mlp.py", 187, 288, "显式稀疏前反向内核"),
    source(
      "blocks",
      "megablocks/backend/kernels.py",
      44,
      139,
      "Triton 的填充前缀与 gather 地址",
    ),
    source("blocks", "megablocks/layers/mlp.py", 397, 491, "grouped 内核与梯度"),
    source("blocks", "megablocks/layers/all_to_all.py", 8, 44, "通信的 autograd 边界"),
  ],
  links: [
    {
      title: "MegaBlocks 论文导读与可对照的系统",
      url: "/infra/research/#paper-megablocks",
    },
  ],
};

const research: Chapter = {
  id: "research",
  title: "用反例和测量筛选专家系统的改进",
  lead: "现在我们可以得到四种东西：选人结果、跨 rank 的分配矩阵、本地专家的行数和执行时间线。提出研究问题的第一步，是说明哪一项控制现象，如何在固定其他项时改变它，以及什么结果会推翻我们的解释。",
  concepts: [
    "匹配对照",
    "通信需求矩阵",
    "临界 rank",
    "端到端瓶颈",
    "实验重放",
    "可证伪假设",
  ],
  sections: [
    {
      title: "用两个矩阵拆开“负载均衡”和“通信均衡”",
      paragraphs: [
        "两个源进程各产生 8 条分配，每个目的进程也恰好处理 8 条。矩阵 A=[[8,0],[0,8]] 与 B=[[0,8],[8,0]] 的行和、列和相同。A 在本地完成专家计算，B 的 16 行都跨进程。再固定每位专家处理的行数，两者的专家算术量仍可相等。单看专家直方图，无法区分这两个系统。",
        "若网络有节点、交换机或共享出口，应把 rank 映射到实际拓扑，计算同一个出口必须服务的总字节。最大单边负载、链路可用带宽及其方向都是量纲明确的条件。项目记录 224 B 来自 FP64 特征和特定路由，仅是去程远端逻辑激活；计算完整训练流量还需加返回、反向、元数据与其他并行层。",
      ],
      table: {
        headings: ["配置", "各 rank 接收", "远端行", "有效专家 FLOP"],
        rows: [
          ["A：本地放置", "[8,8]", "0", "相同"],
          ["B：交换放置", "[8,8]", "16", "相同"],
        ],
      },
    },
    {
      title: "一个小到能被推翻的实验",
      paragraphs: [
        "候选解释：在同样两块输入上，提前提交第二块可以缩短从第一次分发到合并结束的前向窗口。强基线必须有相同的两块、相同的分组计算与计数表，不能拿单块不同矩阵形状的实现直接相除并把一切归因于重叠。先逐项检查最终的损失、梯度和 SGD 更新一致。",
        "随项目附的 observations.json 来自两个 CPU/Gloo 进程，每个进程限一条计算线程，输入共 8 枚，FP64，H=4、I=6、k=2。先预热三对，再交替先后顺序采九对，每次取两个 rank 本地计时的最大值。此次串行与异步的窗口中位数为 0.629 ms 与 0.446 ms。这个观测包括 host 提交和等待，并未测 GPU 链路利用率。换机器复跑时应保留全部样本，用不同作业重复，若收益消失，应保留该反例。",
      ],
      code: {
        language: "shell",
        source:
          "python train.py --benchmark my-run.json\npython train.py --schedule async --trace-dir traces\npython trace_report.py traces --schedule async",
      },
    },
    {
      title: "从小实验走到真实训练日志",
      paragraphs: [
        "要检验机制能否迁移，取一段真实训练的路由轨迹，在相同 dtype、专家宽度、放置和拓扑上重放；区分均匀、热点稳定与热点迁移的窗口。固定接纳策略、训练目标、有效 token 数和数值容限，分别记录专家计算、暴露在关键路径上的通信以及完整迭代。仅当端到端结果也改善，才能主张这套工作负载的训练步收益。",
        "可以反过来提出一个足以否定方案的条件：若最慢 rank 被很长的单个专家 GEMM 占满，分片减少的等待比新增的调度成本更小，固定流水深度就会变差。将丢弃样本、更改有效 batch、强制同步或额外复制成本写入结果，才能决定继续研究自适应分块、改变放置，还是停下这条假设。",
      ],
    },
  ],
  summary:
    "一次实验先回答一个有边界的问题。控制实际分配、比较同一计算图、重放相同轨迹，再把局部时间放回完整迭代。",
  exercise: {
    question:
      "某优化把异步调用提交时间缩短 30%，反向和整步时间均不变。现在能报告的结论是什么？",
    answer:
      "可以报告该配置和计时窗内 host 提交变快。需要检查它是否处于关键路径、工作是否推迟到 wait 或后续内核，以及测量噪声；尚不能据此给出训练吞吐改进。",
  },
  task: "直接读取 observations.json 的两列纳秒数，分别排序取第五项，再除以一百万换为毫秒。另由每一对原始值算差，比较“两个中位数的差”和“配对差的中位数”。",
  lessons: [
    "expert-placement",
    "communication-tail",
    "scaling-experiment",
    "measurement-contracts",
    "moe-aux-loss",
  ],
  sources: [
    tutelPaper,
    blocksPaper,
    {
      title: "PyTorch Profiler 的活动类型与事件导出",
      url: "https://docs.pytorch.org/docs/2.9/profiler.html",
    },
  ],
  links: [{ title: "已有系统研究问题及证伪条件", url: "/infra/research/#questions" }],
};

const moeBook: Book = {
  id: "moe",
  title: "MoE 训练系统：从路由到性能证据",
  domain: "稀疏模型与训练系统",
  intro:
    "一组八枚 token 贯穿这一册。我们先写出可以手算的路由和逐行专家参考，再把权重拆到两个进程，在非均匀交换、空专家和两种流水顺序下完成相同的一次更新。最后沿相同的分配表读 Tutel 与 MegaBlocks，辨认论文所改变的系统环节。",
  outcome:
    "能从路由得到通信矩阵和分组 GEMM 形状，检验参数更新，并为一种专家系统优化设计可被推翻的实验。",
  project: "experts",
  parts: [
    { title: "给每条分配建立数学与数据身份", chapters: [routing, dispatch] },
    { title: "把分配变成可执行的并行程序", chapters: [grouped, overlap] },
    { title: "在工业系统中检验模型与假设", chapters: [tutel, blocks, research] },
  ],
};
export const moeBooks: Book[] = [moeBook, megatronBook];
