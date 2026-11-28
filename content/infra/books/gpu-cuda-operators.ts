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
const workshop = source(
  "下载算子工程，领取自己的 GEMM 练习目录",
  "/infra/projects/operators/",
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
          "取 A=[[1,2,3],[4,5,6]]、B=[[1,0],[0,1],[2,3]]。算 C[0,1] 时，三个乘积是 0、2、9，加起来是 11。四个点积排回各自的位置，得到 [[7,11],[16,23]]。若 K=0，长度为零的和取 0；若 M 或 N 为 0，则没有需要写回的元素。",
          "GEMM 是通用矩阵乘法（general matrix multiplication）。库接口还允许保留旧输出的一部分：α 缩放这次算出的点积，β 缩放原先的 C。假设右下角原本是 10，取 α=0.5、β=2，新值就是 0.5×23+2×10=31.5。练习固定 α=1、β=0，所以只把点积 23 写回。SGEMM 的 S 表示 single precision，本章的输入和输出都是 32 位浮点数。",
        ],
        { formula: "C新[r,c] = α × Σ(q=0…K−1) A[r,q] × B[q,c] + β × C旧[r,c]" },
      ),
      s(
        "把纸上的一列翻译成内存里的三个地址",
        [
          "用从 0 开始的下标。把 A 一行接一行摊成 [1,2,3,4,5,6]，把 B 摊成 [1,0,0,1,2,3]。要算右下角 C[1,1]，A 要跳过整整一行的 3 个数，再向右走；B 要从第 1 列开始，每次往下跨一整行的 2 个数。下表的偏移均以 float 元素计数，指针加法会自动换算成字节。",
          "最后把 23 写到 C 的偏移 1×2+1=3。工程的 reference.hpp 用 r、col、q 三重循环依次算四个坐标，用 double 乘加后存回 float。先遮住公式，在纸上给左下角画三对箭头，应当走 A 的偏移 3、4、5 和 B 的偏移 0、2、4，得到 16。两个相邻维度不相等，让错误的步长容易暴露。",
        ],
        {
          table: {
            headings: ["q", "读 A[1,q]", "读 B[q,1]", "更新同一项部分和"],
            rows: [
              ["0", "偏移 3 → 4", "偏移 1 → 0", "0 + 4×0 = 0"],
              ["1", "偏移 4 → 5", "偏移 3 → 1", "0 + 5×1 = 5"],
              ["2", "偏移 5 → 6", "偏移 5 → 3", "5 + 6×3 = 23"],
            ],
          },
        },
      ),
      s(
        "把生成输出坐标的两层循环交给 grid",
        [
          "从 CPU 代码上划掉枚举行、列的两层循环，为每一个 (r,col) 发一个线程。保留沿 q 的循环，每个线程有自己的 sum。fmaf(a,b,sum) 表示把 a×b 加到旧 sum，按一次舍入得到新的浮点值。直到遍历完 K 才写 C，线程之间无需合并部分和。",
          "下面是 gemm.cuh 中 dot<true> 的展开写法。约定 blockDim.x 与 blockDim.y 都为 16。横向 x 分配给输出列，纵向 y 分配给输出行。调用前，设备指针 A、B 分别存有 M×K、K×N 个 FP32，C 留出 M×N 个位置，与前面的向量加使用相同的上传和下载流程。",
        ],
        {
          code: {
            language: "cuda",
            source: `__global__ void one_output(const float* A, const float* B, float* C,
                           int M, int N, int K) {
    int col = blockIdx.x * blockDim.x + threadIdx.x;
    int row = blockIdx.y * blockDim.y + threadIdx.y;
    if (row >= M || col >= N) return;
    float sum = 0.0f;
    for (int q = 0; q < K; ++q)
        sum = fmaf(A[row*K + q], B[q*N + col], sum);
    C[row*N + col] = sum;
}
// 在主机端，M、N > 0 时发射
// dim3 block(16,16), grid((N+15)/16, (M+15)/16);
// one_output<<<grid,block>>>(d_A, d_B, d_C, M, N, K);`,
          },
        },
      ),
      s(
        "用一个非方阵检查网格，再检查访存方向",
        [
          "取 M=19、N=21、K=23。向上取整得到 2×2 个 block，每块最多写 16×16 个结果。要算 C[17,18]，从右下 block(1,1) 出发，选线程 (x=2,y=1)。它写 C[375]，沿 K 从 A[391]、B[18] 走到 A[413]、B[480]。这些坐标与这个块最终在哪个 SM 上运行无关。若网格用整数除法直接向下取整，只有左上块被发射，右边与底边会保留初始化时的值。",
          "两个维度都映射正确之后，才轮到访存。工程的 dot<false> 把块内 tx 映射到行、ty 映射到列；dot<true> 把 tx 映射到列。两个版本的网格都以 blockIdx.x 选列块、blockIdx.y 选行块。固定一个 warp 同时发出的那条指令，就能把相邻线程的地址逐一画出来。",
          "单独取 N=K=64、FP32、三个数组首址按 32 B 对齐、左上块、q=0。16×16 块内，第一个 warp 的前 16 个 lane 的 ty=0，后 16 个的 ty=1，tx 各走 0…15。一个 32 B 扇区容纳 8 个 float。表内统计每条标量访存指令的地址触及多少个不同扇区。缓存命中、写回策略及后续迭代会改变实际片外流量。",
        ],
        {
          table: {
            headings: ["同一个 warp", "读 A，固定 q=0", "读 B，固定 q=0", "写 C"],
            rows: [
              [
                "tx 沿行",
                "偏移 0,64,…,960，第二组重复 → 16",
                "前组都读 0，后组都读 1 → 1",
                "每一行只写列 0 和 1，跨 16 行 → 16",
              ],
              [
                "tx 沿列",
                "前组都读 0，后组都读 64 → 2",
                "两组都读 0…15 → 2",
                "先写 0…15，再写 64…79 → 4",
              ],
            ],
          },
        },
      ),
      s(
        "把自己在 Mac 上写的练习带到 NVIDIA 机器",
        [
          "已经在 Linux GPU 机器上写练习的读者可以直接继续。若先在 Mac 上通过了 CPU 判题，请在 Mac 终端进入含有 operators 文件夹的上一层，确认第一条命令列出自己的文件。将 GPU_HOST 改为平时 SSH 登录用的地址或别名。下列命令会在远端新建目录，复制整个工程，包括已经写好的 my-gemm。",
        ],
        {
          code: {
            language: "bash",
            source: `# Mac：从解压位置执行
ls operators/my-gemm/student.py operators/gemm-workshop.py
GPU_HOST='你的用户名@你的服务器'
RUN_DIR=$(ssh "$GPU_HOST" 'mkdir -p "$HOME/cuda-labs" && mktemp -d "$HOME/cuda-labs/gemm.XXXXXX"')
test -n "$RUN_DIR" && scp -r operators "$GPU_HOST:$RUN_DIR/" && ssh -t "$GPU_HOST" "cd '$RUN_DIR/operators' && exec bash -i"

# 进入远端 shell 后，逐行执行
pwd
python3 gemm-workshop.py cpu my-gemm
nvidia-smi -L
nvcc --version`,
          },
        },
      ),
      s("根据远端回显接着做", [
        "pwd 的路径末尾应为 cuda-labs/gemm.随机字符/operators，CPU 判题应复现 Mac 上的 PASS。如果提示缺少 student.py，先用 pwd 和 ls my-gemm 查看是否进入了刚复制的目录。nvidia-smi -L 会列出系统可见的 GPU，nvcc --version 应显示编译器版本。在集群上还要从作业分配信息确认自己可用的 GPU。随后按工程页第 4 阶段编译自己的 student.cuh，每次修改后重新编译。",
        "如果 SSH 只能登录集群入口，就把工程传到登录节点与计算节点共享的主目录，记下 pwd 打印的完整路径。按集群的作业分配流程进入已分配的 NVIDIA 节点，再 cd 到刚才记下的路径，重复最后三条检查。如果能看到 GPU 却找不到 nvcc，请加载该集群提供的 CUDA Toolkit 环境。只有 CPU 的机器仍可运行地址判题和归档测量练习。",
      ]),
      s(
        "对照原理独立的参考与工业基线",
        [
          "先测 19×21 输出、K=23 的矩形边，再测整齐尺寸。check.cu 用可精确表示的二进制分数与小整数生成输入，初始化输出为 NaN 位形，使未写尾项容易被发现。程序检查每个值的有限性及误差。一般浮点数据应使用有意义的绝对、相对容差，尤其要注意误差尺度接近零时的行为。",
          "用纸算例给判题器做一次反向检查。在自己的草稿里把 B[q*N+col] 换成 B[col*K+q]。所有地址仍在这 6 个数之内，程序可能顺利结束，但新输出变成 [[1,14],[4,32]]。第一个位置就该报错；若你的测试只测全一矩阵，它会放过这种错误。恢复正确的下标，再换非方阵、负数和不能整除 tile 的维度。",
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
    task: "下载 operators.zip。若尚未解压，在压缩包所在目录运行 unzip operators.zip -d operators，再运行 cd operators。执行 python3 gemm-workshop.py start my-gemm。只看矩阵形状，先补 my-gemm/student.py 中的 offsets 和 owner，再运行 python3 gemm-workshop.py cpu my-gemm。设备阶段在 student.cuh 写出 strided 与 contiguous，两版分别用 ./gemm-grade strided 和 ./gemm-grade contiguous 核对。若连纸算矩形也错，先打印一个输出的三对偏移；若只有右端或底端缺值，先查网格与边界。生成器和编译步骤见工程页。",
    lessons: ["gemm", "gemm-hierarchy", "tensors", "memory-access"],
    sources: [cublas, gpuGuide],
    links: [
      workshop,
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
      s(
        "四个人各算一项，哪些输入可以共用",
        [
          "继续用上一章的矩形。左上方 2×2 个输出交给同一个 block，四个线程各算一项。取 K 方向的前两个乘数时，上面两项都用 A 的 [1,2]，左边两项都用 B 第 0 列的 [1,0]。让四个线程各带一项 A、一项 B 到块共享的两张小表，大家就可以就地取数。我们把这样的一块矩形区域叫 tile。",
          "以 T=2 画出完整过程。输出 tile 始终固定，A 的输入块沿列向右移动，B 的输入块沿行向下移动。每轮在两个输入块内部做一次小矩阵乘法，把结果加到各线程一直保存的 sum。最后一轮只有 q=2 一项有效，补上的零让相同的两步循环仍然适用。",
        ],
        {
          table: {
            headings: ["K 阶段", "共享小表 left", "共享小表 right", "本轮之后四个 sum"],
            rows: [
              ["出发前", "尚未装入", "尚未装入", "[[0,0],[0,0]]"],
              ["start=0，q=0,1", "[[1,2],[4,5]]", "[[1,0],[0,1]]", "[[1,2],[4,5]]"],
              [
                "start=2，q=2 与补零",
                "[[3,0],[6,0]]",
                "[[2,3],[0,0]]",
                "[[7,11],[16,23]]",
              ],
            ],
          },
        },
      ),
      s(
        "同一个线程先搬运，再消费别的线程搬来的数",
        [
          "跟着线程 (x=1,y=0)，它始终负责输出右上角。第一轮它搬 A[0,1]=2 和 B[0,1]=0，填进 left[0,1]、right[0,1]。做点积时它取 left 的第 0 行和 right 的第 1 列，得到 1×0+2×1=2。其中 right[1,1]=1 来自线程 (1,1)。第二轮，它自己负责装入的 A 列已越界，写进零；线程 (0,0) 却已把 A[0,2]=3 装进 left[0,0]。这一次能再加 3×3，最终写回 11。",
          "把教学 tile 放大到工程的 T=16。输入装载只有两个统一的地址模板。输出行 row 决定 left 搬 A 的哪一行，start+x 给出列；输出列 col 决定 right 搬 B 的哪一列，start+y 给出行。两张小表就绪后，每个线程固定自己的 y 和 x，只移动内层下标 j。",
        ],
        {
          code: {
            language: "cuda",
            source: `// 对照 gemm.cuh 的 tiled；block 形状为 T×T，x、y 为块内坐标。
__shared__ float left[T][T], right[T][T];
float sum = 0.0f;                        // 每个线程独有，跨 K 阶段保留
for (int start = 0; start < K; start += T) {
    left[y][x]  = row < M && start+x < K ? A[row*K + start+x] : 0.0f;
    right[y][x] = start+y < K && col < N ? B[(start+y)*N + col] : 0.0f;
    __syncthreads();
    for (int j = 0; j < T; ++j)
        sum = fmaf(left[y][j], right[j][x], sum);
    __syncthreads();
}
if (row < M && col < N) C[row*N + col] = sum;`,
          },
        },
      ),
      s("在时间线上安放两道屏障", [
        "第一道屏障在两张小表都写好后会合全块线程；此后每个消费者都能读到其他线程这轮写的值。假设 warp 0 较快算完本轮，warp 1 仍在累加。若允许 warp 0 立刻回到循环顶端，它可能把下一轮的新值盖在 warp 1 正要读取的旧值上。第二道屏障把复用同一块存储的时刻推迟到最后一个读者结束。只有一个 warp 恰好先后执行的观测无法证明代码始终正确。",
        "再来到 M=19、N=21、K=23 右下块，下一轮 start=16。C 只剩 3 行 ×5 列能写，left 要搬 A 剩下的 3 行 ×7 个 q，right 要搬 B 剩下的 7 个 q ×5 列。线程 (5,1) 的输出列是 21，已经越界，但它应搬进 A[17,21]；线程 (2,6) 的输出行是 22，却要搬 B[22,18]。在块首按输出坐标提前 return 会同时漏掉这些输入。分别判断两次装载的合法范围，所有线程执行屏障，最后用输出范围决定能否写回。",
      ]),
      s("算一遍复用的账，决定是否值得动手", [
        "用 4×4 矩阵再检查一次。若 A 前两行是 [1,2,3,4]、[5,6,7,8]，B 前两列均为 [1,1,1,1]，2×2 输出 tile 的两个 K 阶段分别贡献 [[3,3],[11,11]] 和 [[7,7],[15,15]]。每一阶段只需从两个输入块读 8 个标量，完成 8 次乘加；四个线程各自从原数组读则会请求 16 个标量。",
        "实际 T=16 的完整 K 阶段从全局数组取两个 16² 的 FP32 方块，共 2,048 B。每个输入元素在块内供 16 个输出使用，完成 16³ 次 FMA，记作 8,192 FLOP。只算这层输入装载的算术强度是 4 FLOP/B。要兑现这份复用，还要付出共享内存读写和块内等待；边缘 tile 可能花力气乘上许多零。",
      ]),
      s("再让一个线程拥有 2×2 结果", [
        "把 256 个单输出线程改成 64 个线程，每个线程持有四个累加寄存器。对一个 q，取两个 A 值、两个 B 值即可作外积，更新四个输出。块仍负责 16×16 区域。增加每线程复用会改变寄存器使用量、地址计算、每块 warp 数和共享内存访问模式。",
        "在 micro_tile 的 8×8 线程块里追 (tx=1,ty=2)。按 ty×8+tx 得块内线性编号 17，负责搬 shared 的第 17/4=4 行，从第 4×(17%4)=4 列开始的四个元素。计算时它拥有局部第 4、5 行与第 2、3 列的四个输出。源码把线性编号命名为 lane；这里它的取值范围是 0…63，硬件 warp 内的 lane 编号则为 0…31。搬运与计算可以分别分工，只要拼好同一张共享表。",
        "自己的 register 练习用另一张容易检查的搬运表。每个线程在 16×16 共享 tile 的四个 8×8 象限各搬一个槽。对同一个 (tx=1,ty=2)，按 (行,列) 写出 (2,1)、(2,9)、(10,1)、(10,9)。64 个线程合起来正好填满 256 个槽。计算时仍持有相邻 2×2 个输出，按 2×ty+i 和 2×tx+j 寻址。对照两张搬运表之后，你可以只改搬运方式，保留相同的乘加和写回。",
        "固定一个 q，若 left 中的两行给出 2、3，right 中的两列给出 5、7，四个 acc 本轮依次加上 [[10,14],[15,21]]。再换下一个 q，继续加在同四个位置。这样从 shared 取来的四个值支持四次乘加；等所有 K 阶段结束才把四个结果按各自边界写出。",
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
    task: "合上示例，在 my-gemm/student.cuh 独立补 shared 阶段。先写输出坐标，两处装载谓词各写一行，画出何时可读、何时可覆盖，再写 K 循环。运行 ./gemm-grade shared。接着用 8×8 个线程写 register 阶段，核对右下 tile 的 15 个有效输出，运行 ./gemm-grade register。首个不匹配的行列与其负责线程，要能从错误位置反推回去。",
    lessons: [
      "gemm-hierarchy",
      "gemm",
      "block-barriers",
      "occupancy-limits",
      "roofline",
    ],
    sources: [best, cutlass],
    links: [
      workshop,
      file("gemm.cuh"),
      observations,
      simulation("gemm", "尝试改变 tile 大小"),
    ],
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
        "沿用右下块来选路径。B 的物理行距 N=21，若基址按 16 B 对齐，B[16,16] 的起始偏移是 (16×21+16)×4=1408 B，可以连续读第 16…19 列。下一行的 B[17,16] 偏移 1492 B，模 16 余 4，即使还有足够多的列也必须回退。B[16,20] 的起始地址又恢复对齐，但该行只剩一个数，应只读 B[16,20]，另三个分量补零。两种检查各自能拒绝不同的错误输入。",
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
              ["K=35，序言", "把 q=0…15 装入 0 号槽并会合", "尚未请求 q=16"],
              [
                "start=0",
                "用槽 0 累加 q=0…15",
                "先读 q=16…31 到寄存器，算完当前块后放入槽 1 并会合",
              ],
              [
                "start=16",
                "用槽 1 累加 q=16…31",
                "读取 q=32…34，余下位置补零，放入槽 0 并会合",
              ],
              ["start=32", "用槽 0 消费末块", "没有下一块；三个有效 q 参与数学结果"],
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
      source("用原始计时检验自己的优化解释", "/infra/books/performance/gemm-evidence/"),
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
