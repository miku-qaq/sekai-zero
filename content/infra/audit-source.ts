import type { CourseReview } from "./review-types.ts";
import type { Lesson } from "./types.ts";

const cuda =
  "https://docs.nvidia.com/cuda/archive/12.6.3/cuda-c-programming-guide/index.html";
const runtime = "https://docs.nvidia.com/cuda/archive/12.6.3/cuda-runtime-api/";
const practice =
  "https://docs.nvidia.com/cuda/archive/12.4.1/cuda-c-best-practices-guide/index.html";
const cutlass =
  "https://github.com/NVIDIA/cutlass/blob/f7b19de32c5d1f3cedfc735c2849f12b537522ee/";
const nccl =
  "https://github.com/NVIDIA/nccl/blob/178b6b759074597777ce13438efb0e0ba625e429/";
const megatron =
  "https://github.com/NVIDIA/Megatron-LM/blob/c550cf6c41c31cd3ec72e05c25ea0c979f2b6631/megatron/core/transformer/moe/";

function review(
  standardTitle: string,
  concepts: string[],
  check: string,
  boundary: string,
  source: string,
  extension?: Lesson["sections"],
): CourseReview {
  return {
    standardTitle,
    concepts,
    check,
    boundary,
    source,
    ...(extension ? { extension } : {}),
  };
}

export const sourceAudit: Record<string, CourseReview> = {
  "gpu-architecture": review(
    "流式多处理器与线程块驻留",
    ["SM", "寄存器文件", "共享内存", "块驻留"],
    "2,048 个线程槽可容纳 8 个 256 线程块；64 KiB 的共享内存只容纳两个各需 24 KiB 的块，对应 16 个驻留 warp。",
    "计算实际最大驻留量还需检查硬件最大块数、寄存器、warp 数与资源分配粒度。",
    cuda + "#hardware-implementation",
    [
      {
        depth: "L2",
        title: "从延迟和带宽估算需要多少在途数据",
        paragraphs: [
          "假设一个存储层级持续输出 256 GB/s，每个请求从发出到数据返回需 400 ns。稳定期内若想填满这条通路，平均在途数据约为 256×10⁹×400×10⁻⁹＝102,400 B。按每笔请求恰好 128 B 的教学模型，约需同时保持 800 笔在途请求。",
          "把它与一个指针链对照。若下一次地址完全依赖当前返回值，同一条链一次只有一笔有效请求。驻留更多可独立前进的 warp，或令每个 warp 同时操作多条无关链，才可能接近所需并发。这个估算针对所选层级的全体请求，不能直接解释成“每个 SM 必须驻留 800 个 warp”。",
        ],
        formula: "平均在途字节 ≈ 稳态完成字节率 × 平均响应时间",
      },
    ],
  ),
  "warp-scheduler": review(
    "SIMT 指令发射与延迟隐藏",
    ["warp", "就绪指令", "轮转发射", "独立线程调度"],
    "单发射槽、两条指令的模型在 W=2、L=4 时，LD 占第 0、1 拍，USE 占第 4、5 拍，空闲两拍。",
    "一个真实 SM 具有分区、多个调度器及不同执行管线；模型的总拍数不能当作硬件周期预测。",
    cuda + "#simt-architecture",
    [
      {
        depth: "L3",
        title: "把一个 stall 假设拆成两个能区分的对照",
        paragraphs: [
          "以固定总数据量分别做一条依赖链和多条独立链，保持每次访存的元素大小、地址分布、块大小与校验和可比。若主要限制来自上一条 load 的返回，独立链应能增加可发射工作；若已经打满带宽，增加独立链可能只增加排队。",
          "在同一测量窗口并列看驻留 warp、eligible warps、发射槽利用率、DRAM 吞吐和设备时长。若多条链因为寄存器增加而造成 spill，要把额外 local load/store 单独记下来。单一 stall 百分比的变化不能定位全部因果链。",
        ],
      },
    ],
  ),
  "gpu-generations": review(
    "GPU 架构演进与 CUDA 二进制兼容性",
    ["计算能力", "cubin", "PTX JIT", "架构专用目标"],
    "带架构专用后缀的 compute_90a 代码有独立的兼容边界；验证通用后备要同时检查 fatbin 所含 PTX 与目标驱动。",
    "运行在某代 GPU 并不能证明启用了该代可用的 TMA、Tensor Core 指令或低精度路径。",
    "https://docs.nvidia.com/cuda/blackwell-compatibility-guide/index.html",
  ),
  "atomic-publication": review(
    "CUDA 原子操作的内存序与作用域",
    ["release", "acquire", "thread scope", "前进保证"],
    "同设备、同内存同步域的消费者用 acquire 读到生产者 release 发布的 1，可通过这次同步观察此前写入的 payload。",
    "跨块用 block scope 缺少共同作用域；等待者占满驻留资源时，内存序本身也不能保证生产者得到调度。",
    "https://nvidia.github.io/cccl/unstable/libcudacxx/extended_api/memory_model.html#example-message-passing",
  ),
  "occupancy-limits": review(
    "寄存器与共享内存约束下的 Occupancy",
    ["寄存器分配", "活跃 warp", "occupancy API"],
    "65,536 个寄存器、256 线程/块，64 个寄存器/线程时理想上界为四块，65 个时三块。",
    "按线程数简单相乘忽略分配粒度；把寄存器强压回阈值还可能增加本地内存流量。",
    runtime + "group__CUDART__OCCUPANCY.html",
  ),
  "cuda-model": review(
    "CUDA 启动模型与向量加法边界",
    ["grid", "block", "全局索引", "CUDA Event"],
    "T=128、N=129 需两个块；第 2 块仅 lane 0 对应有效索引 128。两次 FP32 读、一次写给出 12N 有效字节。",
    "计时不含传输时得到设备 kernel 的有效带宽；错误下标造成的重复同值写可能逃过只检查输出数值的测试。",
    cuda + "#thread-hierarchy",
  ),
  "cuda-memory": review(
    "CUDA 地址空间、指针参数与对象寿命",
    ["cudaMalloc", "UVA", "页锁定内存", "托管内存"],
    "cudaMalloc 接收指向指针变量的地址，并把设备分配的地址写回；d 和 &d 具有不同对象身份。",
    "统一虚拟地址中的数值与主机可以直接解引用的映射是两件需分别检查的事情；释放要使用匹配的分配 API。",
    runtime + "group__CUDART__MEMORY.html",
  ),
  "memory-access": review(
    "全局访存合并与共享内存转置",
    ["sector", "空间局部性", "bank conflict", "tile 转置"],
    "在 32 B sector、32 个 FP32 lane 且首地址对齐的模型里，stride=1 涉及 4 个 sector，stride=2 涉及 8 个。",
    "这份计数作用于一个 warp 的一条指令，cache 重用和 DRAM 控制器可改变实际片外流量。",
    practice + "#coalesced-access-to-global-memory",
    [
      {
        depth: "L2",
        title: "错开一个元素，为什么多触及一个 sector",
        paragraphs: [
          "先让 lane 0 访问字节 0，最后一个 lane 访问 124～127。32 个连续 FP32 恰好覆盖 sector 0、1、2、3。把基址右移 4 B，覆盖范围变为 4～131，sector 4 也必须参与，指令请求的有效字节仍为 128 B。",
          "若每个 sector 在该层按 32 B 计，单条指令理想有效利用率变为 128/(5×32)=80%。下一个 warp 可能复用边缘 sector；应分别核对指令级 sector 计数、L2 命中和实际 DRAM 字节，三者的分母不同。",
        ],
      },
    ],
  ),
  reduce: review(
    "分层并行归约与加法次序",
    ["单位元", "块内归约树", "块间部分和", "舍入次序"],
    "N=257、每块处理 256 项时产生两个部分和，第二块只读一个有效值；零单位元使全块仍可按同一树归约。",
    "浮点加法不满足结合律，换归约树后需按输入尺度设置误差判据。",
    cuda + "#warp-shuffle-functions",
    [
      {
        depth: "L3",
        title: "相同输入换一棵树，浮点结果可能变化",
        paragraphs: [
          "在 FP32 舍入下，用 [2²⁵,−2²⁵,1] 构造测试。先将前两项相消得到 0，再加 1 得 1；先算 −2²⁵+1 则可舍入回 −2²⁵，最后得到 0。两棵树都将每个输入使用一次。",
          "测试时先用小整数和唯一位置标签排查漏项，再加入相消与跨数量级数据，分别报告绝对误差和规模相关误差。把并行内核与任意一种 FP32 顺序逐位比较，可能把可解释的舍入差别误报为索引错误。",
        ],
      },
    ],
  ),
  normalization: review(
    "LayerNorm 与 RMSNorm 的前向统计与反向传播",
    ["总体方差", "均方根", "逐行归约", "仿射参数"],
    "H=2、输入 [4,4] 时，LayerNorm 的 z=0；取 r=2、a=[1,2]，dx=r(a−mean(a))=[−1,1]。",
    "正 epsilon 会打破理想的精确缩放不变性，归一化轴改变也会改变参与统计的位置集合。",
    "https://docs.pytorch.org/docs/2.9/generated/torch.nn.LayerNorm.html",
  ),
  "grid-stride-add": review(
    "Grid-stride 循环的覆盖与整数索引",
    ["grid stride", "余数类", "索引溢出"],
    "T×B=12、N=26 时，线程 1 的索引是 1、13、25；索引 25 的唯一所有者由 25 mod 12 得出。",
    "在乘法结果已经溢出后再转成 64 位仍会破坏步长，应在有风险的乘法发生前提升类型。",
    cuda + "#thread-hierarchy",
  ),
  "block-barriers": review(
    "线程块屏障的一致参与与共享内存复用",
    ["__syncthreads", "共享阶段", "尾块谓词"],
    "尾块可以让无有效数据的线程写入加法单位元，所有参与者仍以相同顺序越过 producer/consumer 屏障。",
    "共享槽在次轮被覆写前，还要保证上一轮所有使用者已读完；只设置生产完成屏障可能留下覆盖竞态。",
    cuda + "#synchronization-functions",
  ),
  "row-softmax": review(
    "数值稳定的 CUDA 行 Softmax 与双规约",
    ["行最大值", "指数和", "单位元", "块内规约"],
    "宽度 129、128 个线程、等值有限行中，线程 0 负责两列，第二次规约得 129，每个概率为 1/129。",
    "全屏蔽行与正无穷输入超出本课有限分数约定，不能套用分母至少为 1 的论证。",
    "https://arxiv.org/abs/1805.02867",
  ),
  "online-softmax": review(
    "在线 Softmax 的可合并统计量",
    ["向量分子", "重标定", "因果掩码", "块合并"],
    "旧状态 m=ln2、ℓ=1.5、u=5，与分数 ln4、v=8 合并时旧量都乘 1/2，得到输出 10.5/1.75=6。",
    "空块和全屏蔽行要在计算 −∞−(−∞) 前分支处理；块内位置还要映射到全局序号。",
    "https://arxiv.org/abs/1805.02867",
    [
      {
        depth: "L3",
        title: "把两个分块结果直接合并",
        paragraphs: [
          "若两个线程组分别完成状态 A=(mₐ,ℓₐ,uₐ) 与 B=(mᵦ,ℓᵦ,uᵦ)，先取 m=max(mₐ,mᵦ)，再用 e^(mₐ−m) 和 e^(mᵦ−m) 缩放两套分母与分子，分别相加。u 是值向量所在维度的一整行，不能只传一个已经归一化的输出均值。",
          "例如 A 是前两个 key 的状态 (ln2,1.5,5)，B=(ln4,1,8)。把两段独立求出的均值 (5/1.5) 与 8 直接平均得到约 5.667。正确算法以 0.75 与 1 作为共同刻度下的质量，得到 6。在实数算术下，合并等价于对并集求同一组带权和；浮点舍入会让不同树形次序出现微小差异。",
        ],
        formula: "m=max(mₐ,mᵦ)；ℓ=e^(mₐ−m)ℓₐ+e^(mᵦ−m)ℓᵦ；u=e^(mₐ−m)uₐ+e^(mᵦ−m)uᵦ",
      },
    ],
  ),
  "shared-transpose": review(
    "共享内存 Bank 映射与 Padding",
    ["bank index", "转置", "广播", "padding"],
    "32 个 4 B bank、标量 FP32、32 个 lane 读同列不同字时，行距 P=32/33/34 分别产生 32/1/2 路冲突。",
    "同地址广播与同 bank 不同字不同；向量指令拆分与架构 bank 几何改变时要重新计数。",
    practice + "#shared-memory-and-memory-banks",
  ),
  "warp-tail-reduction": review(
    "Warp Shuffle 归约的参与掩码与尾部",
    ["active mask", "shuffle", "有效载荷", "单位元"],
    "完整 32 lane 中，前 19 个 lane 持有 1～19，其余补零并参与 shuffle，五层合并后 lane 0 得到 190。",
    "把前 19 位写进 mask 不能让未参与的源 lane 自动返回零；部分物理 warp 要另行设计归约。",
    cuda + "#warp-shuffle-functions",
  ),
  gemm: review(
    "矩阵乘的块级复用与 cuBLAS 基线",
    ["GEMM", "算术强度", "行列布局", "尾块"],
    "M=15、N=17、K=19，T=16 的网格含两块，每块需两轮 K；逻辑输出 [15,17] 不应因 padding 膨胀。",
    "按块统计逻辑读写量忽略跨块缓存复用；cuBLAS 行主序适配还要校验 leading dimension 和操作数顺序。",
    "https://docs.nvidia.com/cuda/archive/12.4.1/cublas/index.html#cublas-t-gemm",
    [
      {
        depth: "L2",
        title: "从一次 tile 推出算术强度的上界",
        paragraphs: [
          "令 CTA 计算 Bₘ×Bₙ 的输出 tile，一轮 K 深度为 Bₖ。假设输入各只从选定层级读一次，A 与 B 的输入元素数分别是 BₘBₖ 与 BₖBₙ，FLOP 数是 2BₘBₙBₖ。单项 s 字节时，仅计算输入的算术强度为 2BₘBₙ/[s(Bₘ+Bₙ)]，这一项里 Bₖ 约掉了。",
          "取 Bₘ=128、Bₙ=64、Bₖ=32、FP16，可得 12,288 B 的输入与 524,288 FLOP，约 42.67 FLOP/B。若完整 K 只有 32 且 FP32 输出必须写回一次，再计 32,768 B，强度降至约 11.64 FLOP/B。K 变长时应把输出流量按整个主循环摊销。",
        ],
      },
    ],
  ),
  "gemm-hierarchy": review(
    "GEMM 的 CTA、Warp 与线程分片",
    ["CTA tile", "warp tile", "fragment", "数据复用"],
    "128×128 的 CTA tile 由 64×32 的 warp tile 覆盖，需要 2×4=8 个 warp。独立 K 片对同一输出坐标贡献部分和。",
    "warp fragment 的寄存器分布由所选布局和指令决定；从 tile 个数不能推出每个 lane 的具体寄存器编号。",
    cutlass + "include/cutlass/gemm/kernel/gemm.h#L235-L275",
  ),
  "gemm-pipeline": review(
    "GEMM 主循环的软件流水与双缓冲",
    ["生产消费", "双缓冲", "K tile", "流水线启动与排空"],
    "两资源独立时，三片的首片加载 2、计算 7，流水完成时间为 2+7+2×7=23 个时间单位。",
    "第 3 片只能复用已结束读取的第 1 片槽位；异步搬运发出与数据可读是不同事件。",
    cutlass + "include/cutlass/gemm/threadblock/mma_pipelined.h#L332-L375",
    [
      {
        depth: "L3",
        title: "在 CUTLASS 里区分两组看起来很像的“下一片”",
        paragraphs: [
          "在 v3.5.1 的 MmaPipelined 中，smem_write_stage_idx 指向 CTA 共享内存中的写阶段，warp_frag_A[2] 则是线程寄存器侧的两份 warp 片段。前者在 CTA 生命周期内防止共享槽位过早复用，后者便于一边消费当前 fragment 一边准备下一组。二者容量、同步范围和索引单位都不同。",
          "沿固定文件看三处。第 277 行的 gmem_wait 在这个模板中执行 __syncthreads；第 335～343 行依次写入共享槽、同步、旋转读写迭代器；第 372～376 行 warp_mma 读当前寄存器槽并累加。判断某次覆盖是否安全，应问仍有谁会从旧 shared 地址读取，而非要求寄存器上所有旧数据都已参与算术。",
        ],
      },
    ],
  ),
  "mma-precision": review(
    "矩阵乘累加的输入、累加与输出精度",
    ["Tensor Core", "FP16 舍入", "FP32 累加", "输出转换"],
    "按最近偶数舍入，1+2⁻¹² 转 FP16 得 1；若依赖这个差构造点积，FP32 累加无法恢复已经丢掉的差值。",
    "Tensor Core 的输入类型、累加器和输出转换由实际指令及算子配置决定。",
    "https://docs.nvidia.com/cuda/parallel-thread-execution/index.html",
  ),
  "attention-io-tiling": review(
    "FlashAttention 的 IO 感知分块与重算",
    ["HBM 流量", "在线归一化", "softmax 统计", "重计算"],
    "N=1024、每项 2 B，显式 S 与 P 各写一次读一次，基线逻辑中间流量为 4×1024²×2=8 MiB。",
    "优化目标是减少中间读写；稠密注意力仍需做成对算术，实际 DRAM 计数受融合和缓存影响。",
    "https://arxiv.org/abs/2205.14135",
  ),
  "attention-warp-partition": review(
    "FlashAttention-2 的 Q 分块与 Warp 工作划分",
    ["query tile", "sliced-Q", "sliced-K", "并行度"],
    "B=2、H=8、序列长 130、每块 64 行 Q，Q 方向形成 48 个输出块，末块只有两个有效 query。",
    "更多 Q 块可改善并行度，实际收益仍受头宽、寄存器压力、掩码和版本后端影响。",
    "https://arxiv.org/abs/2307.08691",
  ),
  streams: review(
    "CUDA Stream 顺序、Event 依赖与缓冲寿命",
    ["stream", "event", "页锁定内存", "流水"],
    "阶段时间合计 6 ms、最长阶段 3 ms，8 批在三个独立资源的理想流水中用时 27 ms，串行为 48 ms。",
    "同流有序并不保证异流物理重叠，数据就绪与允许主机复用输出槽应分别建立依赖。",
    cuda + "#asynchronous-concurrent-execution",
  ),
  "megatron-dispatch": review(
    "Megatron-Core MoE 的派发、专家执行与结果恢复",
    ["EP all-to-all", "split sizes", "permute", "unpermute"],
    "固定版本 token_dispatcher.py 第 621 与 624 行分别发送隐藏行和概率；第 765～766 行在回程调换前程的 input_splits 与 output_splits。",
    "Top-k、专家 TP、shared experts、padding 及替代 dispatcher 会改变行数、权重应用位置和通信。",
    megatron + "token_dispatcher.py#L617-L626",
    [
      {
        depth: "L3",
        title: "推导返程的转置关系与三条调试断言",
        paragraphs: [
          "令 Cₛ𝑑 表示从源 rank s 分到目的 rank d 的有效副本数。前程在源 s 的发送列表是 C 的第 s 行，在目的 d 的接收列表是 C 的第 d 列。若专家仅按行变换隐藏向量，每个接收副本都有一行输出，返程的源与目的对调，计数矩阵就成为 Cᵀ。",
          "例 C=[[0,2],[1,1]] 时 rank 0 前程发 [0,2]、收 [0,1]，回程必须发 [0,1]、收 [0,2]。可先断言每对 rank 的发送段与对端接收段等长；再给 token 携带 (源 rank,原行,专家号) 检查内容；最后给专家不同的线性系数并核对路由权重。纯恒等专家可能掩盖重复乘权或错误重排。",
        ],
        table: {
          headings: ["验证层", "能发现的反例"],
          rows: [
            ["仅检查总行数", "漏发一行会暴露；将等长的两段互换还可通过"],
            ["检查每对 splits", "能发现长度对不上；同一段中两行交换仍可通过"],
            ["检查原 token 与专家输出", "可检测等长段中行序、专家归属与单次加权错误"],
          ],
        },
      },
    ],
  ),
  "nccl-source": review(
    "NCCL All-Reduce 的调优选择与 Ring/Simple 设备原语",
    ["算法选择", "协议", "ring.index", "方向字节数"],
    "固定实现 all_reduce.h 在首发与末收之间有一个同时接收、归约、写入和发送的边界原语；每 rank 每方向有 2(P−1) 份块传输。",
    "环内位置可不同于用户 rank；channel 独立分片和尾部粒度会改变单边有效字节。",
    nccl + "src/device/all_reduce.h#L13-L78",
    [
      {
        depth: "L3",
        title: "从两卡特例还原一般环，核对公式的分母",
        paragraphs: [
          "当 P=2 且 N 可平分时，两个中间循环的 P−2 次迭代都为零。设备执行“首发 → 收并规约、写回并转发 → 末收”。三条原语中各自向外发送的净载荷为 N/2、N/2、0，共 N；接收总量同为 N。按发送方向定义的模型量在 P=2 时恰等于逻辑输入。",
          "改为 P=4、N=128 B，chunk=32 B，每个方向 6 次传输，单 rank 发送 192 B。把四个 rank 的发送量相加得到 768 B，得到的是各 rank 的总发送工作量；把各 rank 的时间也累加，会丢掉环中多条边并行的事实。微基准以 collective 完成时长计，仍需说明参与 rank、消息大小与归一化规则。",
        ],
      },
    ],
  ),
  "fusion-legality": review(
    "PyTorch FX 图改写的等价条件与数值验证",
    ["FX Graph", "addmm", "复用计数", "反向等价性"],
    "若 torch.mm 结果既返回又用于偏置加法，删除该节点会破坏第二个输出；限定单消费者后才执行本课替换。",
    "出现 addmm 节点只证明图被改写。布局、别名、dtype、autograd 与后端实际 kernel 数分别需要证据。",
    "https://docs.pytorch.org/docs/2.9/fx.html",
  ),
  "ptx-sass": review(
    "CUDA 源码、PTX 与机器指令的证据链",
    ["PTX", "SASS", "FMA", "JIT"],
    "取可表示的 FP32 因子 (1+2⁻²³)、(1−2⁻²³)，乘积先舍入再减 1 得 0；一次融合乘加可保留 −2⁻⁴⁶。",
    "是否融合及最终装载哪份 cubin/PTX 要核对目标、编译选项和机器码；静态指令数不等于实际运行时间。",
    "https://docs.nvidia.com/cuda/cuda-binary-utilities/index.html",
  ),
  "backend-dispatch": review(
    "PyTorch SDPA 后端选择与掩码正确性",
    ["SDPA", "因果掩码", "强制后端", "形状约束"],
    "Q、K 令分数相等、V=[2,6]。无因果掩码两行均取平均 4；方形因果掩码的首行只能得到 2。",
    "两个实现彼此一致可能是调用者同时传错掩码；要再与手算 oracle 比较，固定 dtype、dropout 与候选后端。",
    "https://docs.pytorch.org/docs/2.9/generated/torch.nn.functional.scaled_dot_product_attention.html",
  ),
  triton: review(
    "Triton 块程序、掩码与逐元素融合",
    ["program_id", "块掩码", "逻辑流量", "算子融合"],
    "连续 FP32 的标量乘法、加法与 ReLU 分成三次内核时，逻辑流量为 (8+12+8)N B；融合后为 12N B。",
    "用长度 257 检查尾部谓词；若对照路径已被其他编译器融合，需按真实边界重新建立流量账。",
    "https://triton-lang.org/main/getting-started/tutorials/01-vector-add.html",
  ),
};
