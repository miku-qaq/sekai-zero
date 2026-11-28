import type { Chapter } from "./types.ts";
import {
  section as s,
  gpuGuide,
  best,
  source,
  simulation,
  file,
} from "./gpu-shared.ts";
const runtime = source(
  "NVIDIA · CUDA Runtime 内存管理接口",
  "https://docs.nvidia.com/cuda/cuda-runtime-api/group__CUDART__MEMORY.html",
);
const compiler = source(
  "NVIDIA · nvcc 编译阶段与目标架构",
  "https://docs.nvidia.com/cuda/cuda-compiler-driver-nvcc/index.html",
);

export const cudaBasics: Chapter[] = [
  {
    id: "first-launch",
    title: "从空文件到第一个设备函数",
    lead: "上册把 35 个输出分给两个线程块。现在从一个空目录开始，把这个分工写成能编译、能报错、能验算的程序。",
    concepts: ["Host 与 Device", "Kernel launch", "Index bound", "编译与异步错误"],
    prerequisites: ["gpu/sm-and-warps"],
    sections: [
      s(
        "先在主机写一个可预测的结果",
        [
          "把输入设为 a[i]=i、b[i]=2。主机循环应得到 c[0]=2、c[34]=36。先在纸上列出这两个边界，然后再让许多线程运行同一段代码。C++ 文件后缀 .cu 使 nvcc 处理其中的设备部分；main 仍是常规主机函数。",
          "__global__ 修饰被启动的设备函数。下列函数不为每个线程创建输入数组。所有线程得到指向同一批数组的参数，各自根据编号选择读取和写入的位置。长度用元素计数，后面 cudaMemcpy 的长度用字节计数。",
        ],
        {
          code: {
            language: "cpp",
            source:
              "__global__ void add(const float* a, const float* b, float* c, int n) {\n    int i = blockIdx.x * blockDim.x + threadIdx.x;\n    if (i < n) c[i] = a[i] + b[i];\n}\n// 主机端，三个指针都已指向设备存储。\nadd<<<(n + 31) / 32, 32>>>(a_device, b_device, c_device, n);",
          },
        },
      ),
      s("循着调用者走完整个生命期", [
        "Project A 的 hello-add.cu 从 std::vector 创建输入，lab::Buffer 在构造时为设备分配对应元素数。两次 cudaMemcpy 将输入上传，再启动函数，将输出拷回后由 CPU 逐元素核验。离开 main 时三个 Buffer 各自由其析构函数归还分配。第一次阅读可以先把 Buffer 当作拥有一段设备存储的对象，后章会展开构造的每一步。",
        "两块各 32 个线程，共 64 个编号。第一块负责 0…31，第二块编号 0、1、2 写出 32…34，其余线程因条件为假跳过。若把块数写成 n/32，只会启动一块，最后三项根本没被计算。应先验证输出是否覆盖所有元素，再研究是否充分利用机器。",
      ]),
      s("将编译错误、启动错误与执行错误分开定位", [
        "在下载工程的目录执行 nvcc -O2 -std=c++17 -arch=sm_61 hello-add.cu -o hello-add，再执行 ./hello-add，sm_61 应替换成实际 GPU 与 Toolkit 共同支持的目标。看见 PASS all 35 elements; output[34]=36 表示输出全部匹配此输入。只有 CPU 的主机可在同一目录执行 c++ -O2 -std=c++17 reference_test.cpp -o reference && ./reference。看到 PASS cpu reference 后，用下方坐标模拟器追踪线程索引。",
        "启动通常是异步的。调用 cudaGetLastError 能在这里发现无效启动配置；执行中的非法访问需要在同步边界检查，例如本例阻塞的设备到主机复制。定位错误时可暂在启动后加 cudaDeviceSynchronize 并检查返回值，再使用支持该 GPU 的 Compute Sanitizer 做 memcheck。",
      ]),
    ],
    summary:
      "一个可检验的程序包含主机输入、设备分配、索引映射、启动、完成边界和可复算输出。",
    exercise: {
      question: "N=65 且每块 32 线程，总共有多少线程启动，哪些实际写入？",
      answer:
        "向上取整得到 3 块，启动 96 个线程。前 65 个写输出，最后一块只有 threadIdx.x=0 写下标 64。",
    },
    task: "先保留原程序，从终端依次执行 ./hello-add 1、./hello-add 32、./hello-add 33。运行前写下预测，再核对末项是否分别为 output[0]=2、output[31]=33、output[32]=34。在自己的一份副本中把 blocks 改成 n / 32 并重新编译。N=1 会触发无效启动；N=33 只启动一块，已清零的末项仍为 0，主机检查会指出错在下标 32。回到原式并重跑同一组输入。",
    lessons: ["cuda-model", "grid-stride-add", "environment", "cuda-fatbinary"],
    sources: [gpuGuide, compiler],
    links: [file("hello-add.cu"), simulation("cuda-model", "检查尾块中的活动线程")],
  },
  {
    id: "address-spaces",
    title: "从一个指针追到设备分配",
    lead: "第一个程序的工作已经能复现，但设备分配那一行仍像黑盒。把指针变量、存储对象和虚拟地址拆开，就能解释它为何需要传地址的地址。",
    concepts: [
      "指针变量",
      "二级指针",
      "虚拟地址",
      "UVA",
      "Unified Memory",
      "Runtime 与 Driver",
    ],
    sections: [
      s(
        "主机究竟持有什么",
        [
          "int n=35 会建立一个 int 对象存放数值。float* d_data=nullptr 同样建立一个对象，但它能存储指向 float 的地址值。若声明位于 main，d_data 是主机上的自动存储期变量；编译器可以优化其实际存放位置。当 &d_data 被传给主机函数时，语义上这个地址标识的是主机指针对象自身。",
          "设备上的 140 字节是另一个对象。即使成功分配后 d_data 的位模式像普通地址，把 d_data 这个变量复制给另一个主机指针，只复制地址值，既不复制 35 个 float，也不转移释放责任。",
        ],
        {
          table: {
            headings: ["表达式", "它表示什么", "本例谁能使用"],
            rows: [
              ["d_data", "主机变量中的地址值", "CPU 可保存、复制，交给 API/kernel"],
              ["&d_data", "主机指针变量自身的地址", "Runtime 可写回新地址"],
              ["d_data+3", "设备数组选定元素的地址", "相应设备 kernel 可以解引用"],
              ["&host[3]", "主机数组元素地址", "CPU 可按其类型读取、写入"],
            ],
          },
        },
      ),
      s(
        "为什么接口要多一层指针",
        [
          "C/C++ 调用按值传参。若函数参数只有 float* p，就算内部写 p=new_address，调用者手中的那一份指针值也不会变。想修改调用者存放地址的那个对象，函数需要找到它，于是传 &d_data。在支持类型化重载的 CUDA C++ 中可直接传 float**；底层 C 接口的输出参数形如 void**。",
          "下面用 void* 明示 C 接口的意图。分配成功后 raw 得到设备地址；把它转换成 float* 决定后面指针算术的元素长度。cudaMalloc 不会自动填入 a、b 的数值。程序仍要复制输入、完成计算、选择正确复制方向并且只释放一次。",
        ],
        {
          code: {
            language: "cpp",
            source:
              "void* raw = nullptr;\nLAB_CUDA(cudaMalloc(&raw, 35 * sizeof(float)));\nfloat* d_data = static_cast<float*>(raw);\nLAB_CUDA(cudaMemcpy(d_data, host.data(), 35 * sizeof(float),\n                    cudaMemcpyHostToDevice));\n// 让设备的工作完成后归还这段分配。\nLAB_CUDA(cudaFree(d_data));",
          },
        },
      ),
      s("地址值、可访问性和物理落点是三个问题", [
        "虚拟地址是在特定地址空间中标识字节的编号。硬件和驱动的映射使虚拟页可以对应某类物理存储，不要求相邻虚拟地址总是物理相邻。UVA（统一虚拟寻址）使受支持系统中的地址空间统一，Runtime 可区分相应范围。CPU 能持有 cudaMalloc 返回的设备地址，不因此获得直接解引用普通离散 GPU 显存的权限。",
        "Unified Memory 是另一层内存管理机制。cudaMallocManaged 提供受管理分配，系统依平台能力、访问方式和提示管理可访问性、页迁移或远端访问。映射的 pinned host memory、支持硬件一致性的系统还有各自条件。不能由一个地址的数值推断物理位置，也不能假定换 API 就消除了迁移或同步费用。",
      ]),
      s("哪些事情承诺给调用者", [
        "CUDA Runtime 提供分配、复制、启动等高层操作，底层驱动处理上下文、模块加载和提交等工作。Driver API 让程序显式管理更多对象；二者能在遵守上下文约定时协作。初学者首先应通过 API 的返回状态和设备属性判断分配是否可用。",
        "程序可以依赖文档定义的大小、对齐、生命周期与同步契约。某个版本用了哪些内部锁、如何选择内部页、是否立即填充某层缓存，都不能从这行源码推出。若研究页迁移，另用受支持工具采集相应事件，并记录平台能力。",
      ]),
    ],
    summary:
      "CPU 可持有设备指针值。输出参数、访问权限、数据迁移和资源所有权分别解决不同问题。",
    exercise: {
      question:
        "把 d_data 复制到 saved，随后 cudaFree(d_data) 并令 d_data=nullptr，saved 还能用来读取第 3 项吗？",
      answer:
        "两个指针值曾引用同一分配。释放结束了存储生命周期，给 d_data 赋空并不改变 saved。saved 已不能用来读取原分配。",
    },
    task: "对照 device.cuh 的构造和析构，在纸上画出 host 的 Buffer 对象、data 成员以及设备分配。标出哪一个对象的地址会作为 cudaMalloc 的第一个实参。",
    lessons: ["pointers", "cuda-memory", "cuda-fatbinary"],
    sources: [runtime, gpuGuide],
    links: [file("device.cuh"), simulation("cuda-memory", "沿地址路径走一次复制")],
  },
  {
    id: "layout-and-exchange",
    title: "让线程按连续地址读写二维数据",
    lead: "指针加一按元素移动。矩阵每前进一行要跨过更多元素。把线程坐标接到这些偏移上，便能解释为什么两种等价的转置程序请求的字节数会不同。",
    concepts: [
      "Row-major",
      "Leading dimension",
      "Grid-stride loop",
      "Coalescing",
      "Shared transposition",
    ],
    sections: [
      s(
        "在同一张纸上写两种坐标",
        [
          "令输入有 R=3 行、C=5 列，A[r,c]=10r+c。输出 B 形状为 [5,3]。原来的 (2,1) 值 21，源下标 2×5+1=11，目的下标 1×3+2=5。若上传的是带 pitch 的设备矩阵，行跨度需要用 API 返回的字节 pitch，不能直接拿逻辑 C 代替。",
          "每个线程按 x 负责 c、按 y 负责 r。读入 A[r*C+c] 时同一行的相邻线程读取连续元素，写 B[c*R+r] 时却按 R 跳跃。若只交换线程的角色，读和写的连续性也会对调。",
        ],
        {
          formula:
            "row-major offset = row × leading_dimension + column；FP32 字节偏移 = 4 × offset。",
        },
      ),
      s("共享内存把一次跨步写拆成两次局部操作", [
        "令各 lane 把一个方块连续读入 shared tile。全块同步之后，交换块坐标与块内行列，从 tile 的另一方向取值，使目的矩阵的写也沿紧邻的地址。矩形矩阵的最后一块可能只有几列，读和写应分别以其所属坐标检查界限。",
        "若 tile 行距恰为 32 个 FP32，按列读取可能让不同字集中在同一 shared bank。把数组声明成 tile[32][33] 时，分配稍大，逻辑 tile 仍然是 32×32。这个改动解决的是共享读取阶段，同步和全局地址的边界判断仍要保留。",
      ]),
      s("当 grid 大小和数组大小分离", [
        "对于一维流式操作，可以令线程先处理 base=blockIdx.x*blockDim.x+threadIdx.x，然后每次加 gridDim.x*blockDim.x。取 N=11、2 块各 2 线程，编号 0 处理 [0,4,8]，1 处理 [1,5,9]，2 处理 [2,6,10]，3 处理 [3,7]。",
        "固定 grid 的好处是可以按设备资源选择足够块数，尾部工作分摊给已有线程；代价是每个线程可能多次循环。大数组应检查索引类型容量，32 位乘法先溢出再赋给 64 位变量仍然错误。",
      ]),
    ],
    summary:
      "让每个线程分别写清数学坐标、地址式和活动条件，再优化同一条指令中各 lane 的访问。",
    exercise: {
      question:
        "矩阵 A 为 3×5，物理行距为 8，B 为紧密行主序转置。A[2,1] 源与目的下标各是多少？",
      answer: "源为 2×8+1=17，目的仍为 1×3+2=5。",
    },
    task: "打开配套矩形转置实验，在入边和出边各标出一个可能越界的坐标。对照真机正确性记录的非方形案例。",
    lessons: ["shared-transpose", "memory-access", "grid-stride-add", "cuda-memory"],
    sources: [best, gpuGuide],
    links: [
      source("下载矩形转置实验", "/infra-labs/memory-access.cu"),
      source("核对五项 CUDA 实验", "/infra-textbook/cuda-checks.json"),
      simulation("shared-banks", "修改共享行距"),
    ],
  },
  {
    id: "cooperation",
    title: "从块内规约到扫描与直方图",
    lead: "逐元素算子让线程各管各的位置。现在要求全行总和或者桶的计数，多个线程的结果必须发生关系。先定义输出，再选择用树、屏障、原子或额外 kernel 表达依赖。",
    concepts: [
      "Block barrier",
      "Warp shuffle",
      "Reduction",
      "Prefix scan",
      "Atomic histogram",
      "内存可见性",
    ],
    sections: [
      s("归约树必须收齐哪些值", [
        "令输入为 [1,2,3,4,5]，用 4 个线程分段读取。线程 0 持有 1+5=6，其他线程分别持有 2、3、4。放入共享内存并同步后，跨度 2 的合并得到 [9,6]，跨度 1 得到 15。线程 2、3 后半程不执行加法，仍必须与本块其他参与者遵守屏障的契约。",
        "同一 warp 内可以用 __shfl_down_sync 将寄存器值沿 lane 索引交换。参与掩码必须与实际执行者匹配，取值的源 lane 必须有效。只剩部分行时可以令全部线程贡献零元并保持约定的参与集合；不能从不存在的 lane 读取一个未定义的值当作零。",
      ]),
      s("扫描把中间部分和也保留下来", [
        "Inclusive scan 的第 i 项等于 x[0]…x[i] 的和。用 x=[1,3,2,4] 演示逐轮跨距相加，步长 1 时从旧值同时读，得到 [1,4,5,6]，步长 2 时得到 [1,4,6,10]。一步之内若某线程先覆盖旧数组，其他线程可能读到本轮新值而重复累计。patterns.cu 用两个共享数组交替保存，轮末整块同步。",
        "超过一个块时先扫各块并写出块和，再 scan 块和，最后给第 b 块每个值加上 b−1 号块的累计和。样例块长 128，二层支持最多 128² 元素。若要扩展到更多块，应递归扫描块和，不能无限扩大一次 block 的线程数。",
      ]),
      s("直方图用计数地址表达冲突", [
        "输入 [2,2,5,2] 的 8 桶直方图只有第 2 桶为 3、第 5 桶为 1。若三个线程都先读到同一个旧值 0，然后各自写 1，会遗漏两次增量。atomicAdd 使目标位置的读改写相对于其他相关更新原子完成。热门桶争用时，执行成本仍可能很高。",
        "先在每个 block 建立 8 个共享桶，初始化完会合。每个线程对本块桶执行原子加，会合后由前 8 个线程把各桶合并到全局桶。这使全局更新上界接近 8×块数，但增加共享原子、同步与清零开销。原子计数本身也不替代其他地址上生产者、消费者之间的发布协议。",
      ]),
    ],
    summary:
      "归约输出一个总量，扫描保留前缀，直方图按数据值更新桶。依赖形状决定同步单位和跨块阶段。",
    exercise: {
      question: "两个块的局部扫描分别为 [1,4] 与 [2,6]，修正后的拼接结果是什么？",
      answer: "第一块总和 4，因此第二块每项加 4，拼接为 [1,4,6,10]。",
    },
    task: "运行 patterns.cu 中的 127、128、129、259 四种长度，检查最后一项与 CPU 的逐项前缀相等，再改变桶分布制造高度倾斜的输入。",
    lessons: ["reduce", "warp-tail-reduction", "block-barriers", "atomic-publication"],
    sources: [gpuGuide, best],
    links: [
      file("patterns.cu"),
      file("ops.cuh"),
      simulation("reduce", "单步合并部分和"),
    ],
  },
  {
    id: "streams-and-graphs",
    title: "用流、事件和图表达异步工作",
    lead: "块内的屏障无法让主机、拷贝引擎和另一个 kernel 等待正确对象。把这些参与者画成带依赖的时间线，才能解释何时可以读回、何时可以复用缓冲区。",
    concepts: [
      "Stream",
      "Event",
      "Pinned memory",
      "Async transfer",
      "CUDA Graph",
      "生命周期",
    ],
    sections: [
      s(
        "同流有序，跨流写出交接点",
        [
          "一个 CUDA stream 代表有序工作队列。令 copy 流上传输入并记录 input_ready，compute 流等待这个事件，再在同一数组上做两次加一。算完记录 output_ready，copy 流等它后才下载。CPU 最后等待 copy 完成，然后检查第 i 项是否等于 i+2。",
          "这种安排保证正确的先后关系。它没有创造可以重叠的独立任务；若只有一个批次，下载仍必须等计算。要观察流水重叠，可以用两套缓冲让第 2 批上传与第 1 批计算同时具备执行条件，再检查设备是否有可用的拷贝和计算资源。",
        ],
        {
          table: {
            headings: ["队列", "第一个操作", "接下来", "何时可复用输入"],
            rows: [
              [
                "copy",
                "H2D",
                "record input_ready，等待 output_ready，再 D2H",
                "H2D 已完成后主机可改源缓冲",
              ],
              [
                "compute",
                "wait input_ready",
                "两个 kernel，record output_ready",
                "所有使用者均完成后才能覆盖设备缓冲",
              ],
              ["host", "构造输入", "提交工作，等待最终完成", "D2H 完成后读取结果"],
            ],
          },
        },
      ),
      s("异步接口需要地址有效到完成边界", [
        "页锁定（pinned）主机内存让驱动可直接安排相应的 DMA 传输，是常见离散 GPU 上实现可预期异步重叠的条件之一。使用 pageable 内存的调用可能先进行 staging，具体阻塞行为依 API 与方向变化。程序应根据完成事件决定何时可以改写和释放原地址。",
        "时间线上写出申请、最后一个读者、释放三点。如果主机在提交 cudaMemcpyAsync 后立即向同一 pinned 缓冲写下一批，即使下一步的 kernel 数学公式完全正确，也可能收到被覆盖的数据。",
      ]),
      s("把重复的提交序列固定为图", [
        "timeline.cu 在 compute 流中捕获两个加一 kernel，得到 graph，再实例化可执行图。每次重放沿用合法的参数与设备地址，但上传的数据可变。三次输入分别从 i、i+1、i+2 开始；期望每次都增加 2。",
        "捕获、实例化有一次性成本，重放可减少一批短 kernel 的主机提交开销。图不自动减少设备端需要完成的数学工作，也不会自动解决动态形状和数据依赖。要测试是否值得，应测不同重放次数的端到端时间，并把初始构图成本单列。",
      ]),
    ],
    summary:
      "流记录有序工作，事件记录可等待的完成点，图封装可重放的依赖结构。正确性先由缓冲区生存期和依赖保障。",
    exercise: {
      question:
        "给定上传 3 ms、计算 5 ms、下载 2 ms，一个批次按明确依赖串联，忽略其他成本其路径多长？",
      answer:
        "一个批次的依赖链是 3+5+2=10 ms。分三条流并不消除这些依赖。跨不同批次、不同缓冲才可能获得重叠。",
    },
    task: "运行 timeline.cu 的三次重放。对照 streams 模拟器画第二个批次，标出如果复用同一输出地址，哪条新依赖会消除重叠。",
    lessons: ["streams", "trace-critical-path"],
    sources: [gpuGuide, runtime],
    links: [
      file("timeline.cu"),
      simulation("streams", "比较多流时间线"),
      simulation("cuda-graphs", "测算图重放的摊销条件"),
    ],
  },
];
