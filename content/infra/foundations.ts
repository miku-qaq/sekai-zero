import type { Lesson } from "./types.ts";

const toolkit = "https://docs.nvidia.com/cuda/archive/12.6.3";
const guide = toolkit + "/cuda-c-programming-guide/index.html";
const runtime = toolkit + "/cuda-runtime-api/";
const reviewed = { reviewed: true, sources: true, code: false, benchmark: false };
const revision = { updated: "2026-11-27", version: "1.0" };
const gpuEnvironment =
  "目标环境为 Linux、CUDA Toolkit 12.6.x、兼容驱动及该工具链支持的 NVIDIA GPU。下列命令在可见目标 GPU 的机器上编译。";
const gpuStatus =
  "已核对 CUDA 12.6.3 接口文档。CUDA 编译、设备执行与性能采样待真机验证。";

export const foundations: Lesson[] = [
  {
    ...revision,
    id: "pointers",
    module: "01",
    title: "指针、地址与对象的寿命",
    english: "Pointers and Object Lifetime",
    summary: "沿着一次函数调用，跟踪数组元素、指向元素的指针，以及保存这个指针的变量。",
    level: "基础",
    minutes: 40,
    prerequisites: [],
    goals: [
      "逐层读出 p、&p 和 *p 的类型",
      "用二级指针更新调用方变量",
      "判断借用的地址何时失效",
    ],
    sections: [
      {
        depth: "L1",
        title: "先给三个对象命名",
        paragraphs: [
          "温度采样器保存了三个整数 8、13、21。你想让另一个函数选中第二个数，回来后再修改它。直接传入 13 会复制数值。传入元素的地址，函数就可以定位同一个整数。要让函数改变调用者下一次将访问哪个元素，还要把保存地址的变量交给它。",
          "在纸上画一排数组单元，再画一个名为 cursor 的格子，将它连到第一个单元。slot 连到 cursor。给 *slot 赋值只会移动第一条连线。给 **slot 赋值才会改动连线尽头的整数。这张图按 C++ 对象关系绘制，机器上的虚拟地址每次运行都可能变化。",
        ],
        table: {
          headings: ["表达式", "示例中的类型", "读取它会得到什么"],
          rows: [
            ["samples[0]", "int 左值", "数组中的第一个整数"],
            ["cursor", "int* 左值", "一个数组元素的地址"],
            ["&cursor", "int** 纯右值", "保存该地址的变量 cursor 自身的地址"],
            ["slot", "int** 左值", "初始化为 &cursor 后，保存着 cursor 的地址"],
            ["*slot", "int* 左值", "可读写的 cursor"],
            ["**slot", "int 左值", "cursor 当前指向的元素"],
          ],
        },
      },
      {
        depth: "L2",
        title: "走过 select_second 的调用边界",
        paragraphs: [
          "下列片段取自实验。main 把 cursor 初始化为 samples.data()，再令 slot 指向 cursor。调用函数时，两个指针参数都按值复制。函数用局部副本 slot 找回原来的 cursor，并把 base + 1 写入其中。对象的地址被复制，三个整数本身没有经过这次参数传递。",
          "函数首先检查空地址及元素数量。调用方仍须保证 base 确实指向至少 count 个存活的连续整数。返回后 *cursor += 2 读取第二个整数并写回 15。若把函数体换成 base = base + 1，只会改变本次调用里的 base，调用者继续指向旧元素。",
        ],
        code: {
          language: "cpp",
          source: `bool select_second(int** slot, int* base, std::size_t count) {
  if (slot == nullptr || base == nullptr || count < 2) return false;
  *slot = base + 1;
  return true;
}`,
        },
      },
      {
        depth: "L2",
        title: "数组边界与所有权",
        paragraphs: [
          "base + 1 以 int 为单位前进。在同一数组内，指针相减得到元素个数。长度为 n 的数组允许构造尾后位置 base + n，用来结束循环。这个位置没有可读取的元素。指针类型也不会记录 n，因此长度需要单独传递。",
          "实验的 std::array 拥有三个元素，cursor 借用其中之一。本例的数组由 main 持有，因此辅助函数 select_second 返回后 cursor 仍可使用。若改成由辅助函数创建自己的局部数组，再返回指向其元素的指针，数组会随辅助函数退出而结束寿命；此后通过返回的地址读取原元素会触发未定义行为。std::vector 的元素通常在动态存储中，扩容重新分配时，旧元素的地址同样会失效。RAII 让容器在析构时释放资源，借用方仍需遵守寿命约定。",
        ],
      },
      {
        depth: "L3",
        title: "把所有权图迁移到 CUDA",
        paragraphs: [
          "把 cursor 换成 main 中的局部变量 float* d。调用 cudaMalloc 时，CPU 端函数需要把一个新设备地址交还给 main。&d 给出写回地址的位置。调用方随后可以把 d 的值作为参数传给 kernel。到这里，函数参数传递仍然遵照 C++ 的按值规则。",
          "按对象寿命讨论时，d 具有自动存储期。编译器可以利用寄存器或栈槽，也可以消去中间变量。设备分配的寿命另由 CUDA 释放操作控制。即使 d 离开作用域，丢失的地址也不会替你释放设备分配。将这两条寿命各画成一条时间线，就能解释为何工程代码使用专门的资源所有者。",
        ],
      },
    ],
    mentor:
      "先盖住程序输出，预测 cursor 改指向后 old_cursor 会读到什么。随后用实验里的两个检查定位是哪条连线发生了变化。",
    exercise: {
      question:
        "两个指针 p、q 最初都指向 samples[0]。调用 select_second(&p, samples.data(), 3) 后，*q 和 p − q 各是多少？",
      answer:
        "*q 仍为 8。p 与 q 指向同一数组的相邻元素，p − q 为 1。被函数改写的是 p 这个指针变量，q 保存着原地址。",
    },
    references: [
      {
        title: "C++ 工作草案 · 对象寿命 [basic.life]",
        url: "https://eel.is/c++draft/basic.life",
      },
      {
        title: "C++ 工作草案 · 指针算术 [expr.add]",
        url: "https://eel.is/c++draft/expr.add",
      },
      {
        title: "CUDA 12.6.3 Runtime API · cudaMalloc 的输出参数",
        url: runtime + "group__CUDART__MEMORY.html",
      },
    ],
    lab: {
      file: "pointers.cpp",
      environment:
        "C++17，支持 AddressSanitizer 与 UndefinedBehaviorSanitizer 的 Clang。已在 macOS arm64、Apple Clang 21.0.0 运行。",
      command:
        "clang++ -std=c++17 -Wall -Wextra -Werror -pedantic -g -fsanitize=address,undefined pointers.cpp -o pointers\n./pointers",
      check:
        "检查改指向、旧指针、写回值和长度不足的分支。成功时输出 offset 1、value 15 和 PASS。地址由系统分配。",
      benchmark:
        "实验验证地址关系。输出一行地址或运行检测器的耗时无法用于推导内存读取延迟。",
      status: "本机已编译并运行，四组逻辑检查通过，ASan 与 UBSan 未报告错误。",
    },
    quality: { ...reviewed, code: true },
    simulator: "pointers",
  },
  {
    ...revision,
    id: "gpu-architecture",
    module: "03",
    title: "一个线程块如何进入 SM",
    english: "Following a Block into an SM",
    summary:
      "从向量加法的两次读取出发，把逻辑线程映射到执行单元，并估算一个 SM 能同时容纳多少工作。",
    level: "基础",
    minutes: 45,
    prerequisites: [],
    goals: [
      "区分指令延迟与设备吞吐量",
      "解释 block、warp、SM 的职责",
      "从具体设备属性建立驻留上界",
    ],
    sections: [
      {
        depth: "L1",
        title: "同一行加法需要哪些硬件",
        paragraphs: [
          "计算 out[i] = a[i] + b[i] 需要两次取数、一次加法和一次写回。单个 i 的加法要等自己的输入就绪，但 i = 7 无需等 i = 6。CPU 可以用缓存、乱序执行和 SIMD 加速这段程序。GPU 则把大批独立的 i 显式组织成线程，SM 手里同时保留多组工作。",
          "延迟是从一次请求发出到结果可用的时间。吞吐量计量一个时间窗内完成了多少工作。多个请求可同时在途，因此即使一次访存在两个设备上耗时相同，总吞吐量也可能相差很大。若算法沿着单条指针链追踪下一地址，能提前准备的独立请求就少得多。",
        ],
      },
      {
        depth: "L2",
        title: "从 grid 看见执行资源",
        paragraphs: [
          "在普通 CUDA kernel 中，一个 grid 包含许多 block。每个 block 的线程由一个 SM 接纳，并以 warp 为单位组织。SM 可以同时驻留多个 block，同一 block 的线程可以共享片上 shared memory。程序可以依赖块内约定的同步语义，普通 kernel 的各块则需要能以任意顺序独立执行。",
          "标量乘加和矩阵乘累加会使用不同类别的指令。Tensor Core 加速特定输入格式与布局的矩阵乘累加；一行普通浮点加法没有发出矩阵运算的语义。若要检验实际编译路径，可以保留目标型号、编译参数和 SASS，再用 profiler 查看指令类别。",
        ],
        table: {
          headings: ["资源", "谁可使用", "对程序的影响"],
          rows: [
            ["寄存器", "线程的私有值", "每线程分配量与驻留、溢出相关"],
            [
              "共享内存",
              "普通 block 内参与协作的线程",
              "以 block 为单位申请，显式装入及同步",
            ],
            ["L2", "设备上多个 SM 的访问路径", "复用的数据有机会在芯片上命中"],
            ["设备 DRAM", "设备内存系统", "片外流量与访问模式制约有效带宽"],
          ],
        },
      },
      {
        depth: "L2",
        title: "纸上先算一次驻留上限",
        paragraphs: [
          "设想一个教学配置，每 SM 可驻留 2,048 个线程，可分配 64 KiB 共享内存；每块 256 个线程，使用 24 KiB 共享内存。仅考虑这两项，线程额度允许 8 块，共享内存只容得下 2 块。这个简化模型给出最多 2 块、16 个 32 线程 warp，与本机实测无关。",
          "真实上限还受每 SM 的最大 block/warp 数、编译后的寄存器分配、分配粒度和共享内存配置影响。实验向 CUDA 查询具体 kernel 在不同块大小下的最大驻留块数。即使得到很高的理论 occupancy，整个 grid 也可能太小，许多 SM 分不到工作。",
        ],
        formula:
          "B ≤ min(⌊T_SM / T_block⌋, ⌊S_SM / S_block⌋)　（S_block > 0，只计两项约束）",
      },
      {
        depth: "L3",
        title: "把型号差异变成可核验的记录",
        paragraphs: [
          "Ampere 调优指南列出计算能力 8.0 的驻留上限为每 SM 64 个 warp，8.6 为 48 个。讨论 A100 与 RTX A6000 时，先按完整型号核对计算能力，再代入对应上限。设备名、SM 数、warpSize 和 L2 容量均可用 cudaGetDeviceProperties 查询。",
          "从可证伪的解释开始。若怀疑某 kernel 被寄存器压力限制，先记录编译器报告的 registers/thread 和 API 推导的驻留，再看 Nsight Compute 的实际 occupancy、eligible warps 与本地内存流量。强行降低寄存器上限可能触发 spill，届时驻留数增加与耗时增加可以同时发生。",
        ],
      },
    ],
    mentor:
      "把一张 GPU 的查询结果放在纸上，只圈出能从 cudaDeviceProp 获取的信息。剩下的判断分别需要编译产物或运行时计数器。",
    exercise: {
      question:
        "在教学配置里，每块共享内存改为 8 KiB，线程数保持 256。只考虑上文两项约束，一次最多容得下多少块？",
      answer:
        "两项分别允许 8 块，因此简化上界为 8。要声称实际可驻留 8 块，仍要核验寄存器分配、每 SM 的最大块数及具体 kernel 属性。",
    },
    references: [
      {
        title: "CUDA 12.6.3 编程指南 · Hardware Implementation",
        url: guide + "#hardware-implementation",
      },
      {
        title: "Ampere 调优指南 · SM 与计算能力差异",
        url: toolkit + "/ampere-tuning-guide/index.html#occupancy",
      },
      {
        title: "CUDA Runtime · cudaDeviceProp 属性定义",
        url: runtime + "structcudaDeviceProp.html",
      },
      {
        title: "CUDA Runtime · Occupancy API",
        url: runtime + "group__CUDART__OCCUPANCY.html",
      },
    ],
    lab: {
      file: "gpu-architecture.cu",
      environment: gpuEnvironment,
      command:
        "nvcc -std=c++17 -arch=native -Xptxas=-v gpu-architecture.cu -o gpu-architecture\n./gpu-architecture",
      check:
        "程序读取设备与 kernel 属性，检查推算的 warp 数在设备上限以内。对照编译器的寄存器输出，记录每组 block 可驻留数量。",
      benchmark:
        "此程序仅做查询。要检验驻留与耗时的关系，可用下一章向量加法固定 N，更换块大小，记录同时变化的执行时间与实际 occupancy。",
      status: gpuStatus,
    },
    simulator: "gpu-architecture",
    quality: reviewed,
  },
  {
    ...revision,
    id: "cuda-model",
    updated: "2026-11-28",
    version: "1.1",
    module: "04",
    title: "写出第一个 CUDA Kernel",
    english: "The CUDA Execution Model",
    summary:
      "把向量加法映射到 grid，推导最后一块的边界，再分开检查启动错误、执行结果和时间。",
    level: "基础",
    minutes: 55,
    prerequisites: ["pointers", "gpu-architecture"],
    goals: [
      "从正长度 n 算出块数并检查一维 grid 的边界",
      "从线程坐标推导唯一的元素下标",
      "验证尾块并解释计时范围",
    ],
    sections: [
      {
        depth: "L1",
        title: "把循环的迭代交给逻辑线程",
        paragraphs: [
          "CPU 循环从 i = 0 递增到 n − 1，每轮只计算一个独立元素。CUDA 的写法是给每个逻辑线程一份相同的函数体，线程用自己的坐标算出 i。启动方填写每个 block 有多少线程、总共发多少个 block。执行先后由设备安排。",
          "设有 1,003 个元素，每块 128 个线程。前七块处理 896 个元素。第八块有 107 个有效位置，剩下 21 个线程的下标已越过数组末尾。于是启动 8 块，并让每个线程先检查 i < n。将 n / 128 的向下取整误作块数，会让最后 107 个结果始终没有人写。",
        ],
        formula:
          "blocks = ⌈n / T⌉，i = blockIdx.x × T + threadIdx.x，0 ≤ threadIdx.x < T",
      },
      {
        depth: "L2",
        title: "跟踪一次启动及一次回传",
        paragraphs: [
          "下面是实际实验的完整 kernel。__global__ 声明设备入口，两个 const 限制对输入的写入。先将 blockIdx.x 提升到 std::size_t 再相乘，避免先在 32 位下求积。对于 i = 128，只有 block 1 的线程 0 会写 c[128]。例程使用固定的小规模输入。接收外部长度时，可用 n / T + (n % T != 0) 防止向上取整时加法溢出，并检查块数在设备 maxGridSize[0] 范围内，再转换为启动参数。",
          "Host 先为三个数组申请设备空间，再把 a、b 从主机复制过去。执行 add<<<blocks, threads>>>(da, db, dc, n) 会向当前流提交工作。kernel 收到的是设备地址和 n 的参数值。不同线程写不同元素，所以加法无需块内屏障。最后把 dc 复制回主机并逐个核对。",
        ],
        code: {
          language: "cuda",
          source: `__global__ void add(const float* a, const float* b, float* c, std::size_t n) {
  std::size_t i = std::size_t(blockIdx.x) * blockDim.x + threadIdx.x;
  if (i < n) c[i] = a[i] + b[i];
}`,
        },
      },
      {
        depth: "L2",
        title: "让测试能发现漏写",
        paragraphs: [
          "实验用与下标相关的小整数构造浮点输入，并确保期望和大于零。输出缓冲区先清零，任何完全漏写的位置都会和参考值不同。数值在 FP32 的精确整数表示范围内，逐元素相等便能检出这里的错误。矩阵乘法的舍入累计则需要另外设计误差标准。",
          "启动后立即检查 cudaGetLastError 可捕获启动配置等错误。在同步点还要检查执行结果，非法地址等执行期故障可能到此才呈现。测试 n = 1、128、129 分别覆盖单有效线程、满块和刚跨边界的尾块。若公共接口还要支持空向量，可以在 host 层提前返回，避免提交零块 grid。",
        ],
      },
      {
        depth: "L3",
        title: "给性能比较划定边界",
        paragraphs: [
          "一次加法在算法层读两个 float、写一个 float，逻辑字节数为 12n。这个数字适合定义有效带宽，硬件到 DRAM 的实际字节数还会受缓存命中、写流量与事务粒度影响。连续执行 50 次同一输入容易复用缓存，尤其是小数组。",
          "实验先预热并同步，再在同一流的两个 event 之间提交 50 次调用。测得的是这批工作的流时间间隔，可能包含设备等待主机继续提交的空档。若问题是整个应用搬运数据的成本，还应使用 host 时钟覆盖复制、提交和最终同步，并在报告里单列两种时间。",
        ],
        formula: "t_avg = 事件间隔（秒）/ 50　　BW_effective = 12n / t_avg　[B/s]",
      },
    ],
    mentor:
      "先选 n = 129 和 T = 128。亲手写出负责最后一个有效元素的坐标，再判断下一条线程为何要跳过写入。",
    exercise: {
      question:
        "若误写成 i = blockIdx.x + threadIdx.x，为什么 n = 128 会通过，n = 129 也未必暴露错误？还需要哪个测试？",
      answer:
        "单块时 blockIdx.x 恰为零，下标碰巧正确。两块时第二块从 1 开始，两个块会写大量相同位置，形成数据竞争。n = 129 时第二块仍可覆盖位置 128，因此单靠最终数值未必能检出错误。应加上更大的多块样例，例如 n = 1,003，此时大量尾部位置完全漏写，也可另行检查每个位置的写入次数。",
    },
    references: [
      {
        title: "CUDA 12.6.3 编程指南 · Thread Hierarchy",
        url: guide + "#thread-hierarchy",
      },
      {
        title: "CUDA 12.6.3 最佳实践 · Timing、Effective Bandwidth",
        url: toolkit + "/cuda-c-best-practices-guide/index.html",
      },
      { title: "CUDA Runtime · API 同步行为", url: runtime + "api-sync-behavior.html" },
    ],
    lab: {
      file: "cuda-model.cu",
      environment: gpuEnvironment,
      command:
        "nvcc -std=c++17 -O3 -arch=native -lineinfo cuda-model.cu -o cuda-model\n./cuda-model\ncompute-sanitizer --tool memcheck ./cuda-model",
      check:
        "1、128、129、1003、1048579 个元素逐个对照 CPU 参考；每个规模成功后输出 PASS。额外运行 Compute Sanitizer 可检查设备越界。",
      benchmark:
        "每组预热后统计 50 次同流提交的平均间隔，排除主机与设备之间的复制。比较两种块大小时保持 N、代码生成目标和测试输入一致，重复启动进程采样并报告离散程度。",
      status:
        "TITAN Xp、nvcc 11.1.105、sm_61 已编译运行，五种长度的加法逐元素匹配 CPU；其中 n=1,003 跨八个块，n=1,048,579 包含单独的尾块。实跑记录仅用于正确性，未执行额外的 memcheck。",
    },
    simulator: "cuda-model",
    quality: { ...reviewed, code: true },
  },
  {
    ...revision,
    id: "warp-scheduler",
    module: "03",
    title: "Warp 调度与延迟隐藏",
    english: "Warp Scheduling and Latency Hiding",
    summary:
      "在单发射槽模型中跟踪两条存在数据依赖的指令，再对照实际 GPU 的调度器指标。",
    level: "进阶",
    minutes: 45,
    prerequisites: ["gpu-architecture", "cuda-model"],
    goals: [
      "区分驻留、就绪与被选中的 warp",
      "推导一个有数据依赖的发射时间线",
      "解释分支和显式同步的关系",
    ],
    sections: [
      {
        depth: "L1",
        title: "有工作驻留，为什么仍会空等",
        paragraphs: [
          "想象一组线程刚发出 x = a[i]，下一条指令需要使用 x。即使加法器空闲，这组线程也必须等待操作数返回。若同一调度器手里还有另一组就绪线程，就可以先发后者的指令。第一次访存的延迟保持原值，设备却能在等待期间完成别的工作。",
          "NVIDIA CUDA 将同一 block 内按线性线程编号相邻的线程编成 warp，本文档所述的 warp 宽度为 32。二维块中 x 最先变化。block 的末尾可以产生未填满的 warp，其他 block 的线程不会来填补这些空 lane。",
        ],
        table: {
          headings: ["术语", "此刻的含义"],
          rows: [
            ["Resident / active", "已经驻留在 SM 上，持有执行资源"],
            ["Eligible", "当前具备发射下一条指令的条件"],
            ["Issued", "被调度器选中并发出指令"],
          ],
        },
      },
      {
        depth: "L2",
        title: "推导一个可以手算的时间线",
        paragraphs: [
          "现在固定模型。所有 W 个 warp 同时驻留，一个发射槽每拍最多选一个 warp，按轮转次序从就绪者中选择。每个 warp 只有 LD、USE 两条指令；在第 t 拍发出的 LD，供 USE 使用的结果在 t + L 拍就绪。模型忽略缓存、流水线结构、分区、带宽竞争与屏障。",
          "令 W = 2、L = 4。第 0、1 拍分别发两个 LD。第 2、3 拍没有可用结果，第 4、5 拍才发出两个 USE。推广到任意正 W、L，最初 W 拍都发 LD，第一个 USE 最早在第 max(W,L) 拍发出。因后续结果逐拍就绪，接下来 W 拍都可以发 USE。",
        ],
        formula: "空闲拍数 = max(0, L − W)，总拍数 = 2W + max(0, L − W)",
      },
      {
        depth: "L2",
        title: "分支活跃掩码与同步",
        paragraphs: [
          "warp 发射一条指令时，只有参与该指令的 lane 会执行其操作。若偶数 lane 和奇数 lane 在条件分支中分别做不同工作，编译器可以使用带谓词的指令，或者实际采用分支。由此产生的活跃 lane 数和指令开销要看具体编译结果，不能把源码中一个 if 固定换算成双倍耗时。",
          "Volta 起支持 Independent Thread Scheduling。若参与的线程通过 shared memory 交换值，需要定义谁参与以及何时数据可见。对同一 warp 的一组线程，可在满足掩码参与条件时使用 __syncwarp(mask)。块内跨 warp 协作通常使用所有未退出线程一致到达的 __syncthreads()。仅仅知道两条语句出现在同一 warp 中，无法建立所需的内存同步。",
        ],
      },
      {
        depth: "L3",
        title: "如何把模型问题交给 profiler",
        paragraphs: [
          "实际 GPU 上一个 SM 可含多个调度器，指令有不同吞吐量，访问延迟也随缓存和并发请求变化。把 Python 模型的 W 增大，得到的是假设下的发射机会。要判断某段真实 kernel 是否缺少可发射指令，可以在 Nsight Compute 的 Scheduler Statistics 中比较 Active、Eligible 与 Issued，并核实具体指标的统计单位与架构支持。",
          "若发射槽经常空闲，且源码所在位置的访存依赖等待突出，可用等量的独立地址读取替换依赖链，检验是否增加并发请求。记录请求数量、缓存工作集、寄存器占用和耗时。若带宽已饱和，单纯增加在途请求可能不会改善总吞吐。",
        ],
      },
    ],
    mentor:
      "把 W 固定为 2，只改 L。从哪一拍开始出现空槽？先用笔标出每个 LD 的结果何时可用，再运行脚本。",
    exercise: {
      question:
        "在 W = 4、L = 4 的模型中，第一条 LD 仍需 4 拍才可被消费，为何总共 8 拍就能发完 8 条指令？",
      answer:
        "第 0 至 3 拍依次发四条 LD，第 4 至 7 拍依次发四条 USE。各自的等待与其他 warp 的工作重叠。这项结论依赖单发射槽和固定就绪时间。",
    },
    references: [
      {
        title: "CUDA 12.6.3 编程指南 · SIMT Architecture",
        url: guide + "#simt-architecture",
      },
      {
        title: "CUDA 12.6.3 编程指南 · Synchronization Functions",
        url: guide + "#synchronization-functions",
      },
      {
        title: "Nsight Compute Profiling Guide · Scheduler Statistics",
        url: "https://docs.nvidia.com/nsight-compute/ProfilingGuide/index.html#sections-and-rules",
      },
    ],
    lab: {
      file: "warp-scheduler.py",
      environment:
        "Python 3.9 或更新版本，仅使用标准库，可在 CPU 上运行。已在 macOS arm64、Python 3.13.9 验证。",
      command:
        "python3 warp-scheduler.py --warps 2 --latency 4\npython3 warp-scheduler.py --warps 4 --latency 4",
      check:
        "脚本先核验单 warp 的完整轨迹，以及 88 组 W 与 L 的空槽数和指令依赖。上述两次调用的空槽数分别应为 2、0。",
      benchmark:
        "输出仅为离散教学模型的拍数。重复执行 Python 的墙钟耗时无法解释真实 SM 的性能。",
      status:
        "本机已通过内置检查。另将命令行支持的全部 2,048 组 W、L 的逐拍输出与独立构造的闭式轨迹比较，结果一致。",
    },
    simulator: "warp-scheduler",
    quality: { ...reviewed, code: true },
  },
  {
    ...revision,
    id: "cuda-memory",
    module: "04",
    title: "沿着 cudaMalloc 追踪一个地址",
    english: "CUDA Pointers and Address Spaces",
    summary:
      "拆开指针变量、设备分配、寻址能力与数据可见性，比较普通显存、页锁定内存和托管内存。",
    level: "进阶",
    minutes: 55,
    prerequisites: ["pointers", "cuda-model"],
    goals: [
      "说明分配调用读写了哪一块存储",
      "为不同分配类型选择合法访问方式",
      "区分地址映射、物理驻留与执行同步",
    ],
    sections: [
      {
        depth: "L1",
        title: "CPU 手上的一张地址条",
        paragraphs: [
          "在典型的独立显卡上，主机程序安排设备申请一块 int 大小的显存。主机端需要记住这个地址，之后才知道向哪里传送数据、让 kernel 读取哪里、最后释放哪一块分配。保存地址所需的本地变量和用于保存数组元素的设备存储拥有各自的寿命。",
          "先写出三个问题。变量 allocation 本身位于哪个执行环境？它所保存的地址标识哪块分配？下一条指令在哪个处理器上执行？在本章的普通独立显卡、cudaMalloc 设备内存示例里，CPU 可以复制和传递这个地址。要得到其中的整数，使用 cudaMemcpy 回传给主机，或者让设备指令在 GPU 上读取。",
        ],
      },
      {
        depth: "L2",
        title: "逐行读懂输出参数",
        paragraphs: [
          "第一行建立一个主机端的局部指针对象，给它一个明确的空初值。第二行传入 &allocation，它的类型正好是 void**。分配成功后，运行时把新地址写回这个主机对象。sizeof(int) 指定字节数，分配本身不会清零数据。第三行把地址转换成元素类型，创建一个同值的设备地址别名 d。",
          "CUDA C++ 常见写法 int* d = nullptr; cudaMalloc(&d, bytes); 可以利用类型化重载。同样要在使用 d 前检查返回值。下载示例直接使用 void* 输出槽来展示接口契约，也避免把一个任意 T** 强制转换后当作 void** 写入。cudaFree(d) 成功后，allocation 和 d 都不能再用于访问原来的 int。",
        ],
        code: {
          language: "cuda",
          source: `void* allocation = nullptr;
check(cudaMalloc(&allocation, sizeof(int)), "allocate device int");
int* d = static_cast<int*>(allocation);`,
        },
      },
      {
        depth: "L2",
        title: "沿着 41 到 42 比较三种分配",
        paragraphs: [
          "实验把 41 放进 cudaMallocHost 申请的页锁定主机内存，复制到 cudaMalloc 分配，kernel 加一，再从设备复制回来。这里使用同一默认流和同步的 D2H 回传；CPU 在回传成功后检查 42。页锁定描述主机内存不会被操作系统换页，便于 DMA。使用它时仍应按分配方式、设备能力与映射约定判断 GPU 怎么访问。",
          "支持 managedMemory 时，实验还用 cudaMallocManaged 建立一个两端可访问的分配，主机初始化后启动 kernel，等待 cudaDeviceSynchronize 成功才读取结果。底层可能迁页或远程访问，取决于设备、平台和策略。相同地址不能告诉你某页当前在哪个处理器附近，也不能替代并发访问所需的同步。",
        ],
        table: {
          headings: ["实验中的 API", "本例 CPU 操作", "本例 GPU 操作", "释放"],
          rows: [
            ["cudaMalloc", "持有地址，显式复制数据", "kernel 原地加一", "cudaFree"],
            [
              "cudaMallocHost",
              "初始化与读取 staging",
              "通过 H2D、D2H 搬运",
              "cudaFreeHost",
            ],
            [
              "cudaMallocManaged",
              "初始化，同步后读取",
              "kernel 操作同一逻辑对象",
              "cudaFree",
            ],
          ],
        },
      },
      {
        depth: "L3",
        title: "把接口保证与物理实现分开检验",
        paragraphs: [
          "Unified Virtual Addressing 在受支持的系统里给主机与设备内存提供统一的虚拟地址空间。CUDA 可以按指针查询分配属性，并可在相应条件下推断复制方向。Unified Memory 进一步提供可由 CPU 与 GPU 访问的内存。实验用 cudaPointerGetAttributes 核对分配类型；这个调用不会报告每一页的实时物理驻留情况。",
          "主机 Runtime 在 CUDA 上下文中管理设备操作，并与驱动协作建立可用的设备分配。公开契约规定返回值、大小、对齐和错误。每次是否立即为某一页提交物理显存、如何维护页表等细节应依据具体平台的证据。用一次计时反推内部驱动调用序列，会把上下文初始化、分配器行为与驱动工作混在一起。",
          "若研究托管内存的第一次 GPU 访问，可比较主机已初始化页面的首次扫描和随后扫描。让两组处理相同数量的字节，固定访问步长，单独记录同步、迁移活动和 kernel 时间，再用显式传输作为对照。冷启动与稳态回答不同的问题，应保存各自的测量数据。",
        ],
      },
    ],
    mentor:
      "在代码旁分别标 Host 或 Device。遇到一个星号就问此刻运行哪一侧的指令、被访问对象由哪一种 API 创建。",
    exercise: {
      question:
        "把主机局部变量 d 的地址 &d 交给 kernel，与传递 d 有何区别？若只把 d 赋值为 nullptr，原设备分配会怎样？",
      answer:
        "d 的值定位设备分配。&d 定位主机上的局部指针对象；普通独立显卡程序不能把它当作包含设备数据的可用地址。清空 d 只改写主机变量，仍须用保留的有效分配地址调用 cudaFree 回收资源。",
    },
    references: [
      {
        title: "CUDA Runtime 12.6.3 · Memory Management",
        url: runtime + "group__CUDART__MEMORY.html",
      },
      {
        title: "CUDA Runtime 12.6.3 · Unified Addressing 与指针属性",
        url: runtime + "group__CUDART__UNIFIED.html",
      },
      {
        title: "CUDA Runtime 12.6.3 · Driver 与 Runtime 上下文",
        url: runtime + "driver-vs-runtime-api.html",
      },
      {
        title: "CUDA 12.6.3 编程指南 · Unified Memory Programming",
        url: guide + "#unified-memory-programming",
      },
    ],
    lab: {
      file: "cuda-memory.cu",
      environment:
        gpuEnvironment +
        " 需要统一虚拟寻址。程序根据 managedMemory 属性选择托管内存分支。",
      command:
        "nvcc -std=c++17 -arch=native -lineinfo cuda-memory.cu -o cuda-memory\n./cuda-memory\ncompute-sanitizer --tool memcheck ./cuda-memory",
      check:
        "检查三类分配的 type 和回读值 42。如果设备不支持托管内存，程序明确报告跳过该分支。每个 CUDA 调用均检查返回值。",
      benchmark:
        "单个 int 的传输用于验证语义。测试带宽时可独立改变缓冲大小，报告有效载荷、复制方向、预热次数、每次同步边界及中位数。",
      status: gpuStatus,
    },
    simulator: "cuda-memory",
    quality: reviewed,
  },
];
