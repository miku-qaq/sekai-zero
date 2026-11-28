import type { Lesson } from "./types.ts";

type Section = Lesson["sections"][number];
function section(
  depth: Section["depth"],
  title: string,
  paragraphs: string[],
  illustration: Omit<Section, "depth" | "title" | "paragraphs"> = {},
): Section {
  return { depth, title, paragraphs, ...illustration };
}
const quality = { reviewed: true, sources: true, code: false, benchmark: false };
const cpuChecked = { ...quality, code: true };
const edition = { updated: "2026-11-28", version: "1.0", quality };
const guide = {
  title: "NVIDIA · CUDA 12.6.3 编程指南",
  url: "https://docs.nvidia.com/cuda/archive/12.6.3/cuda-c-programming-guide/index.html",
};
const best = {
  title: "NVIDIA · CUDA 最佳实践，访存与吞吐",
  url: "https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html",
};
const nvcc = {
  title: "NVIDIA · nvcc 的编译阶段与架构选项",
  url: "https://docs.nvidia.com/cuda/cuda-compiler-driver-nvcc/index.html",
};
const binaries = {
  title: "NVIDIA · cuobjdump 与 nvdisasm",
  url: "https://docs.nvidia.com/cuda/cuda-binary-utilities/index.html",
};
const sanitizer = {
  title: "NVIDIA · Compute Sanitizer 的 memcheck、racecheck 与 synccheck",
  url: "https://docs.nvidia.com/compute-sanitizer/ComputeSanitizer/index.html",
};
const cutlass = {
  title: "NVIDIA CUTLASS · Efficient GEMM in CUDA",
  url: "https://docs.nvidia.com/cutlass/latest/media/docs/cpp/efficient_gemm.html",
};
const ncu = {
  title: "NVIDIA · Nsight Compute Profiling Guide",
  url: "https://docs.nvidia.com/nsight-compute/ProfilingGuide/index.html",
};
const ptx = {
  title: "NVIDIA · PTX ISA 指令、类型与目标架构",
  url: "https://docs.nvidia.com/cuda/parallel-thread-execution/index.html",
};
const bwCompatibility = {
  title: "NVIDIA · Blackwell 二进制与 PTX 兼容性指南",
  url: "https://docs.nvidia.com/cuda/blackwell-compatibility-guide/index.html",
};
const flash1 = {
  title: "Dao 等 · FlashAttention，算法 1 与反向重计算",
  url: "https://arxiv.org/abs/2205.14135",
};
const flash2 = {
  title: "Dao · FlashAttention-2，循环顺序与 warp 划分",
  url: "https://arxiv.org/abs/2307.08691",
};

export const kernelStudio: Lesson[] = [
  {
    ...edition,
    id: "cuda-fatbinary",
    module: "00",
    title: "编译成功的 CUDA 程序，换一张卡还能启动吗？",
    english: "CUDA fatbinaries and driver JIT",
    level: "基础",
    minutes: 24,
    prerequisites: ["environment", "cuda-model"],
    summary:
      "从一个可执行文件拆出主机代码、设备机器码和 PTX，沿着加载器的选择解释架构不匹配。",
    goals: ["读懂 arch 和 code 分别约束什么", "从实际产物判断是否带有 PTX 后备"],
    sections: [
      section("L1", "同一个文件为何要装两种设备代码", [
        "nvcc 处理带有 __global__ 的源文件时，主机侧启动代码由主机工具链编译，设备代码可以生成虚拟指令 PTX，也可以经 ptxas 生成针对实际 SM 的机器码 cubin。fatbinary 可同时容纳几个目标。成功链接只证明这些部分成功打包。",
        "例如一台 sm_80 设备有机会直接装入为 sm_80 生成的 cubin。若换成另一代且没有兼容 cubin，驱动还可以尝试把包里的兼容 PTX 即时编译成新机器码。PTX 的目标特性及版本、驱动能力都要满足。",
      ]),
      section(
        "L2",
        "构造只有机器码和同时保留 PTX 的两个产物",
        [
          "下载基础课的 cuda-model.cu，在支持这两个目标选项的 NVIDIA Toolkit 上执行下列命令。两次都以 compute_80 的虚拟特性编译；第二份额外把这份 PTX 放回最终文件。用 cuobjdump 检查段内容，可以把“应该带有”变成可观察的产物差异。",
          "只查看 nvcc --version 能辨认这台机器上的编译器版本，无法证明别人交来的 app 里到底含哪些设备目标。构建命令中出现 arch=compute_80 也不足以证明最终保留了 PTX，要同时检查 code 列表。",
        ],
        {
          code: {
            language: "shell",
            source:
              "nvcc cuda-model.cu -gencode arch=compute_80,code=sm_80 -o native\nnvcc cuda-model.cu -gencode 'arch=compute_80,code=[sm_80,compute_80]' -o portable\ncuobjdump --list-elf portable\ncuobjdump --dump-ptx portable",
          },
        },
      ),
      section("L3", "测试后备路径是否真的可用", [
        "在兼容 GPU 与驱动上，分别正常运行，再单次以 CUDA_FORCE_PTX_JIT=1 ./portable 运行，以检验强制走 PTX 时是否还能完成数值自检。记录驱动、设备和两份文件的段列表。若库依赖也含设备代码，强制 JIT 的结果可能同时受依赖影响。",
        "换代时没有可用机器码且包内也缺少兼容 PTX，启动阶段可能报告 no kernel image。应补齐目标重新构建。PTX JIT 首次运行还可能含编译耗时，比较稳态前先预热。本课给出 compute_80 的构建与检查步骤。本站在 sm_61 上运行的 CUDA 正确性实验覆盖另一种目标架构，此处跨架构兼容性与 JIT 时间仍需在各自设备上验证。",
      ]),
    ],
    mentor:
      "架构标签描述的是被编进产物的代码。收到二进制时，先看里面有什么，再分析目标机器能装入哪一段。",
    exercise: {
      question:
        "两个产物都含 sm_80，只有 B 还含 compute_80 PTX。若新设备不能装入旧 cubin，但驱动能将该 PTX 编译到新设备，哪个产物有后备路径？",
      answer:
        "B 可以尝试驱动 JIT。A 只有不兼容 cubin，缺少生成新机器码所需的设备表示。若驱动无法解析该 PTX 版本，B 也不能依靠此路径运行。",
    },
    references: [nvcc, bwCompatibility, binaries],
  },
  {
    ...edition,
    id: "gpu-generations",
    module: "03",
    title: "从 Volta 到 Blackwell，哪些假设可以跟着内核迁移？",
    english: "Feature-gated kernels across GPU generations",
    level: "进阶",
    minutes: 28,
    prerequisites: ["gpu-architecture", "cuda-fatbinary"],
    summary:
      "把代号、计算能力、指令特性与算法约束逐个对应，为同一矩阵乘保留可验证的通用路径。",
    goals: [
      "辨认独立线程调度、异步复制与 TMA 的适用范围",
      "为架构专用实现设计运行时选择与降级",
    ],
    sections: [
      section(
        "L1",
        "代号是查文档的入口",
        [
          "以 V100、T4、A100、L40、H100、B200 为具体例子，它们分别属于 Volta、Turing、Ampere、Ada、Hopper、Blackwell。下面的计算能力只指表中型号。同一代品牌下的不同芯片可能拥有不同计算能力，不宜用字符串包含某个商品名来选择设备指令。",
          "迁移前先记下模型形状、元素类型、计算能力和可用共享内存，再问算法使用了哪些必须满足的语义。Volta 的独立线程调度使依靠同一 warp 偶然锁步的旧代码尤其值得重查；需要交换共享数据时要使用适当的显式同步。",
        ],
        {
          table: {
            headings: ["示例型号", "计算能力", "移植时的一个核对点"],
            rows: [
              ["V100 / T4", "7.0 / 7.5", "检查 warp 参与者和同步"],
              ["A100 / L40", "8.0 / 8.9", "按具体设备检查拷贝和矩阵指令"],
              ["H100 / B200", "9.0 / 10.0", "核对 TMA、架构专用目标和工具链支持"],
            ],
          },
        },
      ),
      section("L2", "为同一份 tile 准备通用和专用实现", [
        "设每阶段把 A、B 共 16 KiB 搬入共享内存。通用路径让线程执行加载、写共享内存和块内同步。Ampere 可针对合适的 global→shared 拷贝使用异步拷贝能力；Hopper 可在满足描述符、布局和对齐条件时用 TMA 搬多维块。两条路径都须保证消费者在数据完成后才读取，覆盖旧缓冲区前已完成消费。",
        "Hopper 用特定架构特性编译的 sm_90a/compute_90a 代码有限定的兼容规则。把 H100 快速路径直接当作未来 Blackwell 的后备可能无法装载。给通用实现另外构建兼容目标，在实际设备上用型号、功能、布局和失败回退条件选择。",
      ]),
      section("L3", "先设计一份能跨代验证的输入", [
        "拿 M=65、N=33、K=17 的非整 tile 矩阵，让旧卡运行通用实现，再在新卡同时运行通用与专用实现，对照参考输出。再加入对齐与非对齐切片、零长度由调用方短路的情形。只测能整除的大矩阵，通用回退在生产中可能从未走过。",
        "对每条实际选择的路径记下编译目标、数据布局和误差，再单独计时。内核在新卡能够运行和启用该卡的专用加速能力是两项分别验证的结论。本课程的代际能力来自 NVIDIA 文档，本次未运行这些显卡。",
      ]),
    ],
    mentor:
      "把最低语义要求写成输入和设备都能检查的条件。看见新代号后，才知道应该重测哪条路径。",
    exercise: {
      question:
        "团队只为 H100 留下 sm_90a cubin 与 compute_90a PTX，就宣称可在 B200 自动 JIT。缺哪一项证据，怎样补？",
      answer:
        "带 a 的目标面向架构专用特性，不能据此推导新代 JIT。为通用实现另行打包兼容 PTX 或构建面向 B200 的实现，检查二进制内容，并用真实 B200 驱动运行正确性测试。",
    },
    references: [
      bwCompatibility,
      {
        title: "NVIDIA · Volta 调优与独立线程调度",
        url: "https://docs.nvidia.com/cuda/volta-tuning-guide/index.html",
      },
      {
        title: "NVIDIA · Ampere 异步数据移动",
        url: "https://docs.nvidia.com/cuda/ampere-tuning-guide/index.html",
      },
      {
        title: "NVIDIA · Hopper Tensor Memory Accelerator",
        url: "https://docs.nvidia.com/cuda/hopper-tuning-guide/index.html",
      },
      {
        title: "NVIDIA · 各款 GPU 的计算能力",
        url: "https://developer.nvidia.com/cuda-gpus",
      },
      {
        title: "NVIDIA · 早期 GPU 的计算能力",
        url: "https://developer.nvidia.com/cuda-legacy-gpus",
      },
    ],
  },
  {
    ...edition,
    id: "grid-stride-add",
    module: "04",
    title: "固定八个线程，如何完整处理十个元素？",
    english: "Grid-stride coverage and launch errors",
    level: "基础",
    minutes: 22,
    prerequisites: ["cuda-model"],
    quality: cpuChecked,
    summary:
      "用余数给每个输出分配唯一线程，把空输入、尾部、索引溢出和异步执行错误纳入向量加法。",
    goals: ["证明 grid-stride 的覆盖和唯一性", "分开定位启动配置错误和设备执行错误"],
    sections: [
      section("L1", "写出每个线程实际承担的下标", [
        "假设有两个 block，每个四个线程。全局线程号 t 为 0 到 7。长度 n=10 时，线程 0 做下标 0 和 8，线程 1 做 1 和 9，剩下六个线程各做一个。每次把 i 增加 8，就能在固定大小的 grid 上处理更长输入。",
        "对每个合法 i 做带余除法 i=q×8+r。只有线程 r 会在第 q 轮访问它，这给出了完整覆盖和无重复写的证明。把步长误写为 blockDim.x=4 会使线程 0 和 4 都处理下标 4，即使写入相同值也不能作为正确的并发设计。",
      ]),
      section(
        "L2",
        "在乘法发生前提升索引类型",
        [
          "设 n 用 size_t 保存。若先用 32 位类型计算 blockIdx.x×blockDim.x，再将结果赋给 size_t，大 grid 的中间乘积可能已溢出。使一个操作数先转为 size_t，并对步长做同样处理。",
          "长度为 0 时由主机直接返回，可避开计算出零个 block 的启动。n 不是步长倍数时，循环条件负责停止尾部。将输出预填哨兵，用非恒定输入并检查每个位置，能抓住漏算和写错下标的错误。",
        ],
        {
          code: {
            language: "CUDA C++",
            source:
              "size_t t = size_t(blockIdx.x) * blockDim.x + threadIdx.x;\nsize_t stride = size_t(gridDim.x) * blockDim.x;\nfor (size_t i = t; i < n; i += stride) {\n    c[i] = a[i] + b[i];\n}",
          },
        },
      ),
      section("L3", "给两个错误发生点分别留证据", [
        "kernel 启动后立即检查 cudaGetLastError() 来发现非法启动配置等错误。调试时再检查 cudaDeviceSynchronize() 的错误返回，等待设备执行结束后才能将越界等异步错误尽量定位到这一轮。其他 API 也可能报告之前异步操作的错误，诊断时用干净进程、检查每次调用。",
        "CPU 附件验证多种 grid 与输入长度的访问计数。在 GPU 上可以让原实现处理 0、1、恰等于步长及刚越过步长的长度，随后用 compute-sanitizer --tool memcheck 检验设备访问。实际测带宽时应移除逐轮调试同步，并控制计时区间。",
      ]),
    ],
    mentor:
      "一份正确的加法输出还可能遮住重复写。写出访问次数，并用最后一个元素逼出尾块。",
    exercise: {
      question:
        "三块、每块四线程，n=26。线程 1 和线程 11 各访问哪些位置？改成每线程仅写一次会漏几个？",
      answer:
        "线程 1 访问 1、13、25，线程 11 访问 11、23。只写一次只能覆盖 0 到 11，漏掉 14 项。",
    },
    references: [guide, sanitizer],
    lab: {
      file: "grid-stride-add.py",
      environment: "Python 3.9+，标准库，CPU",
      command: "python3 grid-stride-add.py",
      check:
        "对空输入、边界长度、不同 grid 逐元素断言唯一所有者，同时自检后续课程的 bank、warp 尾部与驻留模型。",
      benchmark: "检查逻辑模型，未执行 CUDA 或采集 GPU 带宽。",
      status: "CPU 模型实跑通过，GPU 未测",
    },
  },
  {
    ...edition,
    id: "block-barriers",
    module: "04",
    title: "尾块有无效线程，屏障该放在哪里？",
    english: "Uniform participation in block barriers",
    level: "进阶",
    minutes: 23,
    prerequisites: ["grid-stride-add", "cuda-memory"],
    summary:
      "跟踪一个四线程尾块的共享数据生产与消费，推导第一次同步和下一轮覆写前同步的不同作用。",
    goals: ["给循环里的两条数据依赖找到对应屏障", "使用谓词处理边界，保持块内会合条件"],
    sections: [
      section("L1", "一块内传递四个数", [
        "四个线程分别把输入写入 shared[t]，然后每个线程读取相邻位置。例如线程 0 要读 shared[1]。CUDA 不保证线程 1 已先完成共享写入。生产和消费之间需要适用范围内的同步，让此前的写入对同块参与线程可见。",
        "最后一块只剩两个有效元素，令线程 2、3 用加法单位元 0 填共享槽位，就能让整块照常完成同一段程序。用于最大值的填充值应根据数据类型与目标换成负无穷或适当的最小值。",
      ]),
      section(
        "L2",
        "把条件放在读入和写出，而非会合点",
        [
          "若写成 if (i<n) { load; __syncthreads(); consume; }，在部分有效的块里条件随线程变化。CUDA 对块级屏障要求一致参与；条件分歧可能挂起或产生错误。将合法性谓词限制在取值和写出层面，让所有线程按相同顺序经过屏障。",
          "循环还要考虑反方向依赖。线程 0 读完第 k 块后想把第 k+1 块写进相同 shared[0]，此时较慢线程可能仍要读取第 k 块的 shared[0]。消费结束后再会合，或用带完成协议的不同缓冲区隔开两代数据。",
        ],
        {
          code: {
            language: "CUDA C++",
            source:
              "tile[t] = i < n ? x[i] : 0.0f;\n__syncthreads();\nfloat other = tile[(t + 1) % blockDim.x];\nif (i < n) out[i] = other;\n__syncthreads();  // 循环复用同一 tile 前",
          },
        },
      ),
      section("L3", "怎样构造能暴露同步错误的验证", [
        "以 blockDim=4 对长度 3、4、5、8 分别生成参考输出，最后一个不完整块的补零邻居也要核对。让循环多读至少两块，才可能暴露缓冲区的跨轮覆写。遇到所有线程都有效的样例通过，仍应单独跑条件分歧的尾块。",
        "在有 GPU 的环境运行 Compute Sanitizer 的 synccheck，再用 racecheck 检查共享内存争用；这些检查覆盖的错误类型不同。通过一次运行不足以证明所有调度安全。不同 block 的共享内存独立，块内屏障也不提供跨块会合。本课未测 CUDA 设备。",
      ]),
    ],
    mentor:
      "画出每条共享内存访问的最后一个读者。屏障放置取决于这个读者和下一位写者的顺序。",
    exercise: {
      question:
        "n=6、每块 4 个线程。第二块只有线程 0 和 1 输出。线程 2、3 是否仍须参与这段块级屏障？",
      answer:
        "按照所示算法，四个线程都参加，它们要为无效输入写入单位元并按相同顺序会合。只对合法 i 执行输出写入。",
    },
    references: [guide, sanitizer],
  },
  {
    ...edition,
    id: "atomic-publication",
    module: "03",
    title: "计数器已经是 1，旁边的数据就能读了吗？",
    english: "Atomic scope and release–acquire publication",
    level: "进阶",
    minutes: 28,
    prerequisites: ["block-barriers"],
    summary:
      "区分一次原子加法与一组消息的发布，用生产者、就绪标记和消费者推导可见性与等待的前提。",
    goals: ["区分原子性、顺序、作用域和进度", "写出共享 payload 的发布与接收条件"],
    sections: [
      section("L1", "一个原子操作只直接保护它操作的位置", [
        "两个线程同时更新一个普通计数器且未同步，会在 CUDA C++ 内存模型中形成数据竞争，程序行为未定义。在纸上把读、加、写拆开，两条路径都读到旧值 0 的交错可以说明一次更新怎样丢失，但这张图无法枚举真实程序的输出。若初值为 0，每个线程都在匹配作用域内执行一次原子 fetch_add(1)，两个更新按这个对象的修改次序生效，完成后得到 2。哪个线程先更新由具体执行决定。若任务只是统计数量，并在整个 kernel 完成后由主机读取，就可以在匹配的作用域内采用 relaxed 计数。",
        "现在换成生产者先写 payload=42，再用 ready 通知消费者。ready 的值和 payload 是不同位置。只证明 ready 的写入是原子的，尚未证明读取 ready 的线程能按预期读到新 payload。",
      ]),
      section(
        "L2",
        "沿着一对 release 与 acquire 画出先后关系",
        [
          "假设 ready 用 cuda::atomic<int, cuda::thread_scope_device> 表示，初值 0，生产者与消费者在同一设备、同一内存同步域且共享数据。生产者写 payload 后做 release store 1；消费者 acquire load 读到这个发布的 1 之后才读 payload。生产者先前的写入通过这对操作建立 happens-before 关系。",
          "若消费者读到旧值 0，它应返回或另行重试，不能先读 payload 再事后检查标记。若作用域只覆盖 block 而参与者分属两个 block，作用域也不匹配。重复复用同一缓冲槽还需保证旧消费者未读完之前不被新一轮覆写。",
        ],
        {
          code: {
            language: "CUDA C++（两个角色的操作）",
            source:
              "// 生产者\n*payload = 42;\nready.store(1, cuda::memory_order_release);\n// 消费者：此处只尝试一次\nif (ready.load(cuda::memory_order_acquire) == 1) {\n    *observed = *payload;\n}",
          },
        },
      ),
      section("L3", "可见性规则还需要一项调度前提", [
        "假设普通 kernel 的 resident blocks 都在循环等待，而发布 ready 的 block 尚未被安排运行。即使每个内存序都写对，也可能因等待者占满资源而没有进展。常见做法是将生产和消费拆成同一 stream 上有序的两个 kernel，或使用满足启动条件的协作机制。",
        "用两个独立的一次性标记运行实验时，先固定初始化、作用域、唯一写者和消费者的数据范围。记录消费者是否看到 ready 后才断言 payload=42。仅在一次运行中碰巧读到 42 无法验证一个错误的 relaxed 消息协议。本课进行语义推导，未实测 GPU。",
      ]),
    ],
    mentor: "回答“线程安全”前，把受保护的内存位置、参与线程以及谁保证进度写出来。",
    exercise: {
      question:
        "同一设备两个 block 通过 ready 发布 payload。若 ready 的 acquire/release 都改为 block scope，其他代码不变，会失去哪项保证？",
      answer:
        "两个线程不在共同的 block 作用域内，不能从这对操作推出跨块 happens-before。应使用覆盖两者的作用域，并另行保证两个角色有机会执行。",
    },
    references: [guide, ptx],
  },
  {
    ...edition,
    id: "occupancy-limits",
    module: "03",
    title: "每线程多用一个寄存器，为什么可能少驻留一个块？",
    english: "Resource cliffs and occupancy",
    level: "进阶",
    minutes: 25,
    prerequisites: ["gpu-architecture", "warp-scheduler"],
    quality: cpuChecked,
    summary:
      "在明确给定资源的 SM 模型中找出限制项，并解释更高 occupancy 何时可能损害吞吐。",
    goals: ["算出整块分配造成的驻留台阶", "区分 active、eligible 与实际发射的 warp"],
    sections: [
      section("L1", "一个块必须把四份资源同时凑齐", [
        "先设一个教学 SM 有 2048 个线程槽、65536 个 32 位寄存器、64 KiB 共享内存、最多 32 个驻留块，warp 宽 32。每个 block 用 256 线程、每线程 64 寄存器、每块 8 KiB 共享。按线程可容纳 8 块，寄存器可容纳 4 块，共享内存可容纳 8 块，最小值为 4。",
        "四个块共有 1024 个线程、32 个 warp，相对于假设的 64 个最大 warp，理论 occupancy 为 50%。这个比值描述驻留资源。warp 即使驻留，也可能在等内存、数据依赖或屏障。",
      ]),
      section(
        "L2",
        "哪种改变能跨过下一道台阶",
        [
          "把寄存器从 64 提高到 65 个，粗略每块要 16640 个，四块需要 66560，超过 65536，于是最多三块，理论占用降至 37.5%。若改成每线程 32 寄存器，但每块共享内存增至 32 KiB，则最多两块，此时瓶颈换成共享内存。",
          "真实硬件按架构规定的粒度分配寄存器和共享内存，还存在每块、每 SM、各分区等限制。这个简单模型给直觉，实际 kernel 应结合编译器资源报告与 cudaOccupancyMaxActiveBlocksPerMultiprocessor 在目标设备复核。",
        ],
        {
          table: {
            headings: ["寄存器/线程", "共享/块", "整块上限（模型）"],
            rows: [
              ["64", "8 KiB", "4"],
              ["65", "8 KiB", "3"],
              ["32", "32 KiB", "2"],
            ],
          },
        },
      ),
      section("L3", "寄存器限制可能把工作挤到别处", [
        "若为了驻留更多 warp 强行压低寄存器使用，编译器可能放弃部分展开、重算值，或把临时值 spill 到 local memory。额外指令和访存的代价可能超过延迟隐藏收益。用同一输入比较两版的寄存器数、spill、eligible warps、耗时与校验结果。",
        "在 grid-stride 实验的 resident 函数中可复算三个台阶。真机上增加动态共享内存作为占用实验时，要确认没有同时改变有效数据流和算法。若 eligible warp 已充足而吞吐由访存带宽限制，仅提高理论驻留量未必改变关键路径。GPU 计数器本次未测。",
      ]),
    ],
    mentor: "看到一个占用百分比，追问它的分母、限制项以及等待中的 warp 能否实际发射。",
    exercise: {
      question:
        "保留每线程 65 寄存器、256 线程/块，把共享内存从 8 KiB 降到 4 KiB，理想模型能从三块回到四块吗？",
      answer:
        "不能。寄存器仍使四块总计 66560，超过容量。四块需要每线程至多 64 寄存器，且其余约束也须满足。",
    },
    references: [guide, ncu],
  },
  {
    ...edition,
    id: "shared-transpose",
    module: "04",
    title: "矩阵转置中，多留一列为何能改变 bank 冲突？",
    english: "Padded shared-memory transpose",
    level: "进阶",
    minutes: 27,
    prerequisites: ["memory-access", "block-barriers"],
    quality: cpuChecked,
    summary:
      "用 32 个 lane 的地址算出共享内存映射，区分全局合并访问、同址广播和共享 bank 冲突。",
    goals: [
      "从 word stride 求出不同地址落入的 bank",
      "为非方形尾块分别写出输入与输出界限",
    ],
    sections: [
      section("L1", "先看一行写和一列读", [
        "限定一个模型：每个 32 位字占一个 bank 单位，32 个 bank，编号为 word_index mod 32，一条 warp 指令中每个 lane 读一个 FP32。将 tile[r][c] 按行主序存入共享内存，行距 P 个字。固定行读列号 0 到 31，会均匀命中 32 个 bank。",
        "转置要读同一列的 32 行。若 P=32，lane l 读 word=l×32+c，所有地址落在同一个 bank，却是 32 个不同字。若所有 lane 都读同一个字 c，硬件可做广播。两者 bank 编号相同，关键差别是 distinct addresses。",
      ]),
      section(
        "L2",
        "把行距从 32 改为 33",
        [
          "P=33 时，bank=(33l+c) mod 32=(l+c) mod 32，恰好每个 bank 一次。P=34 时，每次前进两个 bank，只走到 16 个编号，每个同时承担两个不同地址。对于本例的一列，冲突重数由 gcd(P,32) 给出。一次访问跨多个字或不同架构组织时，要按实际事务重新分析。",
          "全局矩阵可保持正常布局，额外一列只存在于 shared tile。让 warp 按行合并地读入全局输入，块内同步后交换行列索引，再让 warp 按行写出转置后的全局结果。若只改共享行距而仍逐列跨步写全局内存，另一个瓶颈仍在。",
        ],
        {
          formula:
            "FP32 共享 tile 中，bank(l,c)=(lP+c) mod 32。对一列分别取 P=32、33、34，冲突重数为 32、1、2。",
        },
      ),
      section("L3", "用 35×17 矩阵暴露边界条件", [
        "输入为 35 行 17 列，输出是 17 行 35 列。用输入元素 100r+c 填充，输出的 [16,34] 应等于 3416。读入阶段按输入的行列界限判定，写出阶段按交换后的输出坐标判定，并确认被写出的每一项都对应合法的源槽位。共享内存屏障仍由整块参与。",
        "grid-stride 实验的 bank_rounds 对每个 bank 统计不同字数，分别验证三种行距与广播。真机可比较未填充与填充的转置，用 copy 内核作为带宽参照，同时核验全局事务及共享冲突指标。CPU 模型没有计量设备速度。",
      ]),
    ],
    mentor: "画表时为每个 lane 同时写下地址和 bank。只列 bank 会把广播误判成冲突。",
    exercise: {
      question:
        "若 P=48，固定列时 lane 0 到 31 会用多少个 bank，每个 bank 承担多少个不同字？",
      answer:
        "48 mod 32=16，所以 bank 只在 c 与 c+16（模 32）之间交替，使用两个 bank，各要处理 16 个不同字。",
    },
    references: [best, guide],
  },
  {
    ...edition,
    id: "warp-tail-reduction",
    module: "04",
    title: "最后只有 19 个数，warp 归约该传哪个掩码？",
    english: "Warp shuffle participation and tails",
    level: "进阶",
    minutes: 25,
    prerequisites: ["reduce", "block-barriers"],
    quality: cpuChecked,
    summary:
      "区分执行 shuffle 的线程与持有有效输入的线程，从完整 warp 补零推导安全的尾部求和。",
    goals: [
      "解释 shuffle mask、源 lane 与数据有效位的关系",
      "为连续尾部以及稀疏参与者选择可靠合并方法",
    ],
    sections: [
      section("L1", "19 个数据不等于 19 个物理 lane", [
        "令块大小为 32 的整数倍，处理 1 到 19 共十九个值。最后一个完整 warp 的 lane 0 至 18 读数据，19 至 31 读加法单位元 0。这里 32 个 lane 都存在并执行相同 shuffle 指令，只有部分 lane 持有有效载荷。期望总和为 19×20/2=190。",
        "对 32 个槽位依次以偏移 16、8、4、2、1 做成对合并。在第一轮，lane 0 将 1 与 lane 16 的 17 相加；lane 3 的伙伴 lane 19 持有 0。第一轮之后 lane 0 至 15 覆盖两半对应位置，以后继续折半。最后只取 lane 0 的值。",
      ]),
      section(
        "L2",
        "参与掩码是执行契约",
        [
          "在上述完整 warp 中可统一调用 __shfl_down_sync(0xffffffffu, value, delta)。被掩码点名的未退出线程必须按规定执行对应指令。若在 if (lane<19) 内仍用满掩码，就破坏了条件；若只把掩码改成前 19 位，读取未参与的源 lane 的值也没有定义，不能把它当成自动补零。",
          "可以把缺数据的 lane 留在指令中并显式选单位元。对于可能只有部分物理线程的 warp 或不连续谓词，另行设计与实际参与集合匹配的算法，例如先做压紧映射或选适用于该集合的 collective。不要让缺失 lane 与存在且存 0 的 lane 混为一谈。",
        ],
        {
          code: {
            language: "CUDA C++（要求完整 warp）",
            source:
              "const int warp_id = threadIdx.x / 32;  // 一维 block；partial 是本 block 的共享数组\nfloat v = i < n ? x[i] : 0.f;\nfor (int d = 16; d > 0; d /= 2) {\n    float peer = __shfl_down_sync(0xffffffffu, v, d);\n    if ((threadIdx.x % 32) + d < 32) v += peer;\n}\nif (threadIdx.x % 32 == 0) partial[warp_id] = v;",
          },
        },
      ),
      section("L3", "两级归约要分别验证参与集合", [
        "若一个块有 8 个完整 warp，一级产生 8 个部分和。设二级由完整 warp 0 执行，可让前 8 个 lane 读入部分和，其余 24 个补零。由于数据经 shared 跨 warp 传递，在第一级写出和第二级读取之间还要有适当块内同步。",
        "在 grid-stride 附件将有效数量从 0 扫到 32，并构造正负交替或相消数据。整数参考方便定位漏项，浮点验证还应考虑加法顺序和容差。kernel 的掩码与分歧检查需另在 NVIDIA GPU 上做，本章只实测 CPU 的逻辑归约。",
      ]),
    ],
    mentor:
      "先回答“哪些 lane 执行指令”，再回答“哪些 lane 提供有效数据”，这两个集合允许不同。",
    exercise: {
      question: "只有 16 个线程的 block 能否直接套用本文的满掩码 32 槽补零代码？",
      answer:
        "不能直接套用。高 16 个物理 lane 没有相应线程提供零或参与交换。应改成实际参与集合和合法源范围的 16 路归约，或以完整 warp 启动并让无有效数据者补零。",
    },
    references: [guide, ptx],
  },
  {
    ...edition,
    id: "gemm-hierarchy",
    module: "04",
    title: "一块 128×128 的 GEMM 输出，怎样分给八个 warp？",
    english: "Threadblock, warp and instruction GEMM tiles",
    level: "进阶",
    minutes: 32,
    prerequisites: ["gemm", "shared-transpose"],
    quality: cpuChecked,
    summary:
      "把 CUTLASS 的块级、warp 级和指令级映射到同一个矩阵乘，分别核算输入复用、累加器和尾块。",
    goals: ["把 M、N 的所有权和 K 的累加轴分开", "算出 tile 级逻辑字节与输出覆盖"],
    sections: [
      section("L1", "先在 C 上分土地，再沿 K 找贡献", [
        "一个 block 负责 C 的 128×128 矩形。把它划成 64×32 的 warp 输出块，M 方向两份、N 方向四份，共八个 warp，256 个线程。每个 warp 输出 2048 个数，若恰好均分则平均每 lane 64 个累加元素。实际 fragment 中每个元素在哪个 lane 的哪个寄存器，由选定指令和布局决定。",
        "这八个 warp 写不同 C 位置，因此不会为了同一个输出做跨 warp 的最终求和。K 轴则不同。若 K=96、每阶段取 32，每个输出要把三个阶段贡献累加到同一份 accumulator，最后再写 C。",
      ]),
      section(
        "L2",
        "计算一个阶段从全局取来的输入",
        [
          "一个阶段 A tile 有 128×32 个 FP16，B tile 有 32×128 个 FP16，合计 8192 元素、16384 字节。此阶段执行 128×128×32 次乘加，按每次乘加 2 FLOP 为 1048576 FLOP。只按 A/B tile 的一次读入记账得到 64 FLOP/B；这个模型尚未加入 C 写回、其他 block 的重复读、cache 或 padding。",
          "block 将输入放进共享内存供多个 warp 复用。warp 再把对应的子块加载成片段、用更细的矩阵乘指令更新寄存器。提高输出 tile 尺寸能增加输入复用，也会增加累加器压力。只套用 FLOP/B 公式，无法预测溢出、布局变换与尾块损失。",
        ],
        {
          table: {
            headings: ["层级", "本例归属", "要核对的状态"],
            rows: [
              ["block", "128×128 输出", "一阶段 A、B 共 16 KiB"],
              ["warp", "64×32 输出", "8 份不重叠子块"],
              [
                "指令与 lane",
                "按实际 MMA 指令布局分片",
                "跨 K 阶段累加，最后执行 epilogue",
              ],
            ],
          },
        },
      ),
      section("L3", "用不足一个 tile 的矩阵检验所有权", [
        "取 M=5、N=7、K=3，让块尺寸变为 2×3×2。在 C 上有 3×3 个块，右下块只写一行一列。第二个 K 阶段也只有一个有效 K。若在最后的 K 段把缺失槽位填旧值，右下角可能读到来自上一轮的额外乘积。",
        "下载附件，矩阵元素取与坐标相关的有符号整数，比较九种形状/分块组合与逐项点积。该模型只验证输出所有权和整个 K 的覆盖；warp fragment 布局由 CUTLASS 与目标指令定义，GPU kernel 尚未运行。",
      ]),
    ],
    mentor:
      "先回答谁写 C，再问他为这个 C 读哪些 A、B。把复用空间和归约空间画成不同的箭头。",
    exercise: {
      question:
        "保持 block 为 128×128，warp tile 改为 32×32 且每个 warp 写一块。需要多少 warp？数学量会变吗？",
      answer:
        "需要 (128/32)²=16 个 warp，即 512 个线程。有效矩阵乘加次数不变，线程资源分配、片段形状与调度均可能变化。",
    },
    references: [cutlass, ptx],
    lab: {
      file: "gemm-hierarchy.py",
      environment: "Python 3.9+，标准库，CPU",
      command: "python3 gemm-hierarchy.py",
      check:
        "对不整除的 M/N/K、单元素和多种块形状逐项比对，并对流水时间、FP16 舍入和注意力块数建立断言。",
      benchmark: "使用整数矩阵与理想资源模型，未运行 CUTLASS 或 GPU。",
      status: "CPU 对照通过，GPU 未测",
    },
  },
  {
    ...edition,
    id: "gemm-pipeline",
    module: "04",
    title: "把 GEMM 的下一块预取进来，何时可以覆写旧块？",
    english: "Double-buffered GEMM mainloops",
    level: "进阶",
    minutes: 30,
    prerequisites: ["gemm-hierarchy", "block-barriers"],
    quality: cpuChecked,
    summary:
      "用两块缓冲区画出装载、消费、释放三段生命周期，算出可重叠的时间与共享内存代价。",
    goals: ["在流水线时间轴标出两种等待", "估算双缓冲收益上界和资源代价"],
    sections: [
      section("L1", "画三块连续的 K 片", [
        "设每片输入的拷贝耗时 6 个抽象时间单位，矩阵乘耗时 4。三个片串行要 30。若有一个拷贝执行资源、一个独立计算资源、两个缓冲槽，允许装下一片，同时算上一片。第 0 片在 0～6 装入 A，6～10 计算；第 1 片 6～12 装入 B，12～16 计算；第 2 片 12～18 装入 A，18～22 计算。",
        "得到 22 的前提包括不同槽之间能并行、忽略排队与同步成本。第一次装入必须等，最后一片仍须算完。片数为 1 时，两份缓冲没有任何可隐藏的后续工作。",
      ]),
      section(
        "L2",
        "等待数据到达，也要等待空间变空",
        [
          "消费者在读取 tile i 前，等待 producer 已经完成对槽 i mod 2 的填充；生产者在重用同一槽前，等待上一个读者完成。若只等待填充完成，省略槽复用前的消费完成等待，生产者可能覆写仍被读取的数据，尤其当计算比复制慢时。异步复制 API 的完成机制和线程参与要求随指令、流水接口和架构而变。",
          "每片 FP16 A/B 在上一课占 16 KiB。两个共享槽需 32 KiB，尚未加上 padding、屏障状态、epilogue 缓冲或别的 scratch。每块需要更多共享内存时，能同时驻留的 block 数可能下降。寄存器中的 fragment 也可能采用交错装入，须分别记账。",
        ],
        {
          formula:
            "在两资源独立且无额外开销的模型中，t片=L+C+(t−1)·max(L,C)。这里 L 为装入时间，C 为计算时间。",
        },
      ),
      section("L3", "造一个能暴露覆盖错误的输入", [
        "让每个 K 阶段的 A、B 取不同整数模式，并让阶段数至少为 3，这样槽 A 必须经历一轮重用。若三个片内容完全相同，过早覆写可能不会改变结果。另测 K 不整除时的零填充，保证最后一次从未填过的位置开始时不会沿用旧值。",
        "gemm-hierarchy 附件中 schedule 独立维护 copy_free、compute_free 和每槽 buffer_free，枚举拷贝较慢、计算较慢和相等的情形，再与公式核对。实际收益需要在同一 GPU、相同 tile、匹配同步协议的单缓冲与双缓冲版本上比较。",
      ]),
    ],
    mentor:
      "每份 tile 都有“已到达”和“可覆写”两个不同的时间。用两个时间戳比一句“已同步”更容易找错。",
    exercise: {
      question:
        "三片，装入各 2、计算各 7。双缓冲教学模型最快完成时间多少？把三片都提前塞进两个槽为什么可能算错？",
      answer:
        "2+7+2×7=23。第 3 片复用第 1 片的槽；即使拷贝资源空闲，仍须等第 1 片的计算释放该槽后再覆写。",
    },
    references: [cutlass, guide],
  },
  {
    ...edition,
    id: "mma-precision",
    module: "04",
    title: "Tensor Core 用 FP32 累加，为什么点积仍可能算成零？",
    english: "MMA input precision, accumulation and layout",
    level: "进阶",
    minutes: 28,
    prerequisites: ["mixed-precision", "gemm-hierarchy"],
    quality: cpuChecked,
    summary:
      "追踪矩阵指令的输入转换、累加和写出类型，通过相消算例解释 FP32 累加的边界。",
    goals: [
      "区分输入舍入误差、累加误差和输出转换",
      "核对矩阵指令要求的形状、布局与参与者",
    ],
    sections: [
      section("L1", "矩阵乘有三个可能丢精度的时刻", [
        "考虑点积 [1+2⁻¹², 1−2⁻¹²] · [1,−1]。在高精度中，结果正好是 2⁻¹¹。输入转换到 FP16（就近取偶）后，第一个值比 1 上方的中点更近 1，第二个值正好处于 1 与下方相邻 FP16 的中点，也舍到偶数末位的 1。两个乘积是 1 与 −1，再以 FP32 累加仍为零。",
        "输入已舍入后，用更高精度累加可以减轻后续许多项相加时的误差，却不能找回初始两项之差。若最终又把输出转存 FP16，小输出还有一次舍入。解释误差前，依次注明 A、B、accumulator 和 D 的 dtype。",
      ]),
      section("L2", "一个 MMA tile 的参与者共同产生 D", [
        "从标量 D=A×B+C 扩展到矩阵时，某条 MMA 指令会明确 M/N/K 形状、操作数类型、输入布局和累加类型。以 PTX 的 mma.sync.aligned.m16n8k16.row.col.f32.f16.f16.f32 为例，一次更新 16×8 个 FP32 累加元素，K 段宽 16，对应 2048 次标量乘加。它是协作指令，操作数按指令约定分片到 warp 各 lane。",
        "若把一个 lane 的 fragment 当作普通的行主序子矩阵，用本地数组下标推它负责的 (i,j)，在不同指令上可能读错结果。使用库支持的装载和布局接口，或按该条指令的片段布局逐项核对。尾 K 的缺失项应当按数学规则填零。",
      ]),
      section("L3", "建立能区分两类误差的双参考", [
        "准备参考 R₀，用较高精度读取原始输入并求点积；再将输入先转换为目标格式、转换回高精度，求 R₁。R₁−R₀ 反映输入舍入的影响，实际输出与 R₁ 的差异还含内部累加、实现与最终写回的影响。对于强相消结果，用绝对误差配合相对误差。",
        "附件 gemm-hierarchy 的两项点积对原始和 FP16 输入分别断言。若做真机对照，记录 cuBLAS 的计算类型、math mode、矩阵布局、版本和实际 kernel，避免只凭输出 dtype 判断指令选择。本课未执行 Tensor Core。",
      ]),
    ],
    mentor: "遇到小误差时，先让参考实现吃进完全相同的舍入后输入，再讨论累加器。",
    exercise: {
      question:
        "将两个 FP16 输入提升为 FP64 后再相减，能否得到 2⁻¹¹？若想保留本例差值，应把精度改在哪？",
      answer:
        "两项已经都存成 1，提升精度后仍相等。需要在首次表示这两个值时采用足以保留该差值的输入格式，再考虑后续计算与写回。",
    },
    references: [ptx, guide, cutlass],
  },
  {
    ...edition,
    id: "attention-io-tiling",
    module: "04",
    title: "FlashAttention 第一版究竟省掉了哪几趟显存读写？",
    english: "FlashAttention v1 IO accounting and recomputation",
    level: "进阶",
    minutes: 30,
    prerequisites: ["online-softmax", "gemm-hierarchy"],
    quality: cpuChecked,
    summary:
      "从一个 1024×1024 注意力矩阵逐项核算显式中间流量，再跟随论文算法一追踪片上、片外状态。",
    goals: [
      "区分数学上的分数矩阵与实际物化的中间张量",
      "解释 v1 的分块、逐行状态和反向重算",
    ],
    sections: [
      section("L1", "先算一个可以删除的中间结果", [
        "设单头 N=1024，分数和概率暂按 FP16 存储。显式基线分三步：计算 S=QKᵀ，把 S 写到设备显存；softmax 读 S、写 P；最后读 P 与 V 相乘。单个矩阵为 2 MiB，S 与 P 各写一次读一次，合计 8 MiB 逻辑中间流量。没有把 Q/K/V、输出 O、归一化额外扫描或 cache 算进去。",
        "若在软硬件中执行了融合，实际流量会与逐步物化的模型不同。这 8 MiB 是特定基线的清单，不能直接当作测得的 DRAM 差值。全连接注意力仍需处理这些有效配对，即使分数没有写成完整矩阵。",
      ]),
      section("L2", "逐块算分数，再把它们丢掉", [
        "论文算法 1 在外层遍历 K/V 块，对应块进片上 SRAM 后，内层处理多个 Q 块。计算小片 S 后，用每行的新最大值修正旧分母与旧输出的尺度，再把本块的概率贡献和 V 加进去。此版伪代码会读写部分 O 与行统计量；不能把每次访存都说成只发生一次。",
        "假设一个 Q 块只有两行，每个 K 块三个 key，一个分数 tile 仅为 2×3。执行两个 K 块后，两行分别形成六个 key 上的归一化输出。若把每个块的 softmax 单独算完后将输出直接平均，相当于强迫两块权重相等，在某块分数更大时会改变结果。",
      ]),
      section("L3", "能重算概率，需要留下什么", [
        "反向计算要用到概率。可使用前向保存的逐行归一化统计量，配合原始 Q、K，一块一块再算概率并参与梯度计算。这样以额外矩阵运算换去存储整个 N×N 概率的成本。掩码必须与前向一致，使用 dropout 时也要能重建相同随机掩码。",
        "用已有 online-softmax CPU 实验，固定分数和值，只改变块宽，逐行同稠密输出核对。若进阶到真机，先固定 B/H/N/d、掩码与反向需求，再比较峰值显存、DRAM 计数和完整前后向时间。此处的字节数经 CPU 复算，未测 GPU。",
      ]),
    ],
    mentor:
      "把分数、概率、逐行状态、输出分别列成四行，然后给每一种流量写出“谁在读，谁在写”。",
    exercise: {
      question:
        "同一物化方式、仍用 FP16，但 N 从 1024 翻到 2048。仅 S/P 的两写两读变成多少？",
      answer:
        "每个矩阵现在为 2048²×2 B=8 MiB，四趟共 32 MiB。若实现中分数采用 FP32，应按每趟实际元素字节分别重新计算。",
    },
    references: [flash1, flash2],
  },
  {
    ...edition,
    id: "attention-warp-partition",
    module: "04",
    title: "FlashAttention-2 为什么让更多线程块沿 Q 工作？",
    english: "FlashAttention-2 work partitioning",
    level: "进阶",
    minutes: 30,
    prerequisites: ["attention-io-tiling", "occupancy-limits"],
    quality: cpuChecked,
    summary:
      "在低 batch、长序列情形手算可用 Q 块，再比较分 K 和分 Q 给 warp 带来的中间合并。",
    goals: [
      "从 B、H、N、块宽计算一个前向 grid 的独立输出块数量",
      "辨认 split-Q 与 split-K 的跨 warp 合并成本",
    ],
    sections: [
      section("L1", "整批只有四个头时，工作还能怎样拆", [
        "设 B=1、头数 H=4、序列长 1024。仅按样本和头分配一个工作单元，每头独占一条长序列，只有四个单元。每个 query 行的 softmax 只依赖这一行的全部 key。若按 64 行 Q 切块，每个头有 16 个输出块，四头共有 64 个独立 Q 块，可分给多个线程块。",
        "这些块都需要看到相应的 K/V，却负责不同 O 行，完成后无须把多个 block 的同一 O 行拼成一次归约。64 是这个教学 grid 的任务数，不能推导有 64 个 SM 同时忙碌。因果掩码下后部 Q 块需处理更多 K，任务时长也可能不同。",
      ]),
      section(
        "L2",
        "同一 block 里的四个 warp 怎样合作",
        [
          "考虑一个 Q tile 有 64 行，block 内四个 warp。按 sliced-K 思路，每个 warp 拿相同 Q 的不同 K/V 切片，为相同输出行产生部分结果，随后要按照同一归一化尺度合并。写共享内存、同步和读取部分结果都可能产生额外工作。",
          "FA2 采用沿 Q 的划分，让每个 warp 负责例如 16 行 Q 的输出，它们共同访问 K/V tile，分别维护自己行的状态。这样可以减少跨 warp 的中间输出交换。实际 MMA 的组织比示意更细，不同 head 维度、架构和前后向 kernel 也可采用不同划分。",
        ],
        {
          table: {
            headings: ["划分", "warp 各自负责", "同一输出行如何完成"],
            rows: [
              ["示意 sliced-K", "各自的一段 key", "各段部分贡献还要合并"],
              ["示意 sliced-Q", "各自的一组 query 行", "该行的各 K 段由同一所有者累加"],
            ],
          },
        },
      ),
      section("L3", "减少标量工作与保持足够并行同时考虑", [
        "论文还重新组织在线 softmax 相关的非矩阵乘操作，例如累积未归一化输出并在结束时归一化。应分开分析标量运算数量、warp 间共享交换和 grid 并行度。仅从“同样是精确注意力”或 kernel 名称无法判断各项贡献。",
        "做对照时先扫 batch×heads 小、序列长的形状，再测很多短序列；固定 dtype、head 维、掩码、训练或推理模式。若 GPU 本已拥有充足独立任务，增加 Q 块未必是主要收益。CPU 附件核验 64 个输出块的几何数量，未测 FA2 加速比。",
      ]),
    ],
    mentor:
      "问一个划分问题时，先标记 O 的所有者。同一行由谁完成决定是否需要在 warp 之间交换部分输出。",
    exercise: {
      question:
        "B=2、H=8、N=130、每个块最多 64 行 Q，按此映射有多少个输出块？最后一块有哪些有效行？",
      answer:
        "每头 ceil(130/64)=3 个，共 2×8×3=48 个。最后一块只含全局行号 128 和 129，不能把补齐的 query 当有效输出。",
    },
    references: [flash2, flash1],
  },
  {
    ...edition,
    id: "profiler-counters",
    module: "05",
    title: "带宽低，是数据搬少了，还是用的时间太长？",
    english: "Interpreting profiler counters and denominator choice",
    level: "进阶",
    minutes: 27,
    prerequisites: ["roofline", "grid-stride-add"],
    summary:
      "围绕一个 FP32 向量加法给有效字节、DRAM 计数和执行时间分别选分母，用证据判断访存假设。",
    goals: [
      "区分有效带宽与观察到的硬件流量",
      "在 profiler 的重放、预热与计时条件下解释结果",
    ],
    sections: [
      section("L1", "从固定工作量算一个可复算的速率", [
        "设 n=2²⁰ 的 FP32 向量加法 c=a+b，逻辑上每元素读 8 B、写 4 B，总有效数据为 12 MiB。假设有一次干净的 kernel 耗时为 0.2 ms，则有效带宽为 12582912/0.0002=62.91×10⁹ B/s，即约 62.9 GB/s。这里的 0.2 ms 只是教学输入。",
        "若相同工作量的运行时间变为 0.4 ms，有效带宽变成约 31.5 GB/s，即使代码搬运的有效元素数不变。于是先记录字节与时间的原值，再看速率。把不同 N 的持续时间直接拼起来，不足以判断效率。",
      ]),
      section(
        "L2",
        "向硬件询问一个具体的访存层级",
        [
          "DRAM read/write bytes、L2 流量、发出的内存请求和程序有效字节的分子不同。重复访问产生的 cache 命中可能减少 DRAM 读；跨步、不合并的访问则可能使传输的数据多于所需。将同一规模的连续与跨步输入做相同数值运算，比较各级传输和耗时，才能追问差异出现在哪里。",
          "先用 ncu --list-sections 查看本机版本支持的 section，再取 SpeedOfLight 与 MemoryWorkloadAnalysis；用 --query-metrics 查看目标设备的可用计数器。峰值百分比还要核对究竟除以 elapsed 还是 active 周期，以及比较的是哪一种持续峰值。",
        ],
        {
          code: {
            language: "shell",
            source:
              "ncu --list-sections\nncu --query-metrics\nncu --section SpeedOfLight --section MemoryWorkloadAnalysis ./vector_add",
          },
        },
      ),
      section("L3", "把计数与独立计时对齐到同一个 kernel", [
        "一个应用可能先有 warmup、内存初始化和多个计算 kernel。先用时间线确认要分析哪次调用，收窄过滤范围，固定输入和流，将硬件计数与同一 kernel 的行为对应。指标很多时 Nsight Compute 可能需要 replay；缓存控制、应用状态和采集开销会影响持续时间。",
        "在无 profiler 的环境用 CUDA events 单独重复测设备执行时间，报告预热、样本中位数和波动。若关心端到端，还需独立计主机、拷贝和同步。不能把重放报告中的单次耗时直接扩展成应用加速比。本章未执行 NVIDIA 计数采集。",
      ]),
    ],
    mentor:
      "读每个百分比前，先指出计数器在数什么、在哪个层级数，以及它除以了多长的时间。",
    exercise: {
      question:
        "两次有效流量都为 12 MiB，A 的 DRAM 读写计数为 6 MiB，B 为 15 MiB。仅凭这两个数能否说 A 的有效带宽更高？",
      answer:
        "不能，还要知道同一范围内的时间。两次有效带宽的分子相同。硬件计数说明实际到 DRAM 的流量不同，原因还需检查 cache、事务、写回时机与重放条件。",
    },
    references: [ncu, best],
  },
  {
    ...edition,
    id: "ptx-sass",
    module: "11",
    title: "源码里的乘加，最后在 GPU 上执行了几条指令？",
    english: "From CUDA source to PTX and SASS",
    level: "进阶",
    minutes: 26,
    prerequisites: ["cuda-fatbinary", "mma-precision"],
    summary:
      "对同一个 SAXPY 生成虚拟指令和特定目标机器码，区分源码运算数、静态指令与动态执行次数。",
    goals: [
      "为同一目标分别生成可对照的 PTX 与 cubin",
      "从机器码、寄存器报告与输入规模说明能验证什么",
    ],
    sections: [
      section("L1", "一行源代码跨过两个编译层次", [
        "一个线程执行 y[i]=a*x[i]+y[i]，逻辑有一次乘法和一次加法，通常按 2 FLOP 记账。编译器在条件允许时可以将它们收缩成一次 fused multiply-add；融合乘加在最后统一舍入，与先将乘积舍入到目标格式再相加可能产生不同末位。",
        "PTX 是带类型和虚拟寄存器的中间指令集；指定目标后，ptxas 将它编译成该架构的机器码，反汇编通常称 SASS。设备上运行的是装载的机器码。PTX 中一条指令与结果中的一条物理指令没有普遍的一一对应。",
      ]),
      section(
        "L2",
        "构造一个尽量短的可观察输入",
        [
          "新建 saxpy.cu，写下这个独立 kernel：__global__ void saxpy(float a,const float* x,float* y,int n){int i=blockIdx.x*blockDim.x+threadIdx.x; if(i<n) y[i]=a*x[i]+y[i];}。本例的 int 下标仅用于小规模实验。然后在支持 sm_80 的 Toolkit 中生成两个机器码变体。",
          "在反汇编中定位 saxpy，分别标出全局加载、算术和写回，以及针对尾块的控制流或谓词。比较默认允许收缩与 --fmad=false 的版本；是否出现 FFMA 或分开的运算应读本次实际产物，指令名称与调度因架构和编译器变化。",
        ],
        {
          code: {
            language: "shell",
            source:
              "nvcc -O3 -arch=compute_80 -ptx saxpy.cu -o saxpy.ptx\nnvcc -O3 -arch=sm_80 -lineinfo -Xptxas=-v -cubin saxpy.cu -o fast.cubin\nnvcc -O3 -arch=sm_80 --fmad=false -cubin saxpy.cu -o split.cubin\nnvdisasm fast.cubin\nnvdisasm split.cubin",
          },
        },
      ),
      section("L3", "静态少一条指令能说明多少", [
        "例如 128 个线程运行、n=97，数学上只有 97 个元素更新，执行 194 FLOP。反汇编中的一个相同指令位置会被多个 warp 执行，尾 warp 还有部分 lane 被屏蔽。静态行数、warp 指令数和逐元素 FLOP 的分母各不相同。",
        "将输入真值、最大误差、寄存器报告及目标设备记录在一起，再用 kernel 计时验证收益。若瓶颈为设备内存带宽，减少一次算术不一定缩短墙钟时间。此处给出可复现编译步骤，本机没有生成这两个 cubin 或测 GPU。",
      ]),
    ],
    mentor: "分析时把一句推断标注为源代码语义、虚拟指令、已编译机器码还是运行时观测。",
    exercise: {
      question:
        "在 PTX 中看见 fma.rn.f32，是否能据此报告该版本完成一次向量更新有多少纳秒？还缺什么？",
      answer:
        "PTX 能说明虚拟运算与舍入要求，时间还受最终机器码、数据规模、访存、设备和调度影响。需确认实际加载的目标，运行指定输入并用定义清楚的设备计时测量。",
    },
    references: [nvcc, binaries, ptx],
  },
  {
    ...edition,
    id: "backend-dispatch",
    module: "11",
    title: "同一个 PyTorch 注意力调用，如何查到实际选用的后端？",
    english: "Attention backend dispatch and reference checks",
    level: "进阶",
    minutes: 28,
    prerequisites: ["online-softmax", "profiler-counters"],
    quality: cpuChecked,
    summary:
      "先固定 SDPA 的数值语义，再逐个限制后端，分清不符合条件、数值偏差、冷启动与稳态速度。",
    goals: ["建立可复现的 math 参考输出", "把实现选择、运行资格与实际耗时分开验证"],
    sections: [
      section("L1", "接口相同，候选实现的条件可以不同", [
        "PyTorch 的 scaled_dot_product_attention（SDPA）描述的是分数、掩码、softmax 与加权和的结果。可用实现由安装版本、设备、dtype、shape、stride、掩码、是否需要反向等共同决定。机器支持 Tensor Core 并不意味着任意注意力输入都会选用某个 fused kernel。",
        "先构造 q,k,v 形状 [1,1,2,1]。取 Q 与 K 全零，V 两行分别为 2、6，关闭 dropout。施加因果掩码时，第一行只读到 2，第二行以 1/2、1/2 平均后输出 4。这样可以在不猜后端的情况下独立算出金标准。",
      ]),
      section(
        "L2",
        "先强制数学参考，再限制候选",
        [
          "在 PyTorch 2.9 的 sdpa_kernel 上下文中仅允许 SDPBackend.MATH，运行下面的 CPU 示例。然后在支持的 CUDA 环境把输入改到目标设备、使用目标 dtype，分别用 math 和指定 fused backend 执行并对照输出。必须记录实际返回、警告或不支持原因。",
          "若强制某后端后当前输入无法执行，不宜将这次失败计为这个后端的耗时。可以单独修改一个条件如 dtype 或最后一维 stride，再观察是否取得运行资格。恢复自动选择时，通过 profiler 或实际内核记录验证它选了谁。",
        ],
        {
          code: {
            language: "python",
            source:
              "import torch\nfrom torch.nn.functional import scaled_dot_product_attention as sdpa\nfrom torch.nn.attention import SDPBackend, sdpa_kernel\nq = torch.zeros(1, 1, 2, 1, dtype=torch.float64)\nv = torch.tensor([2., 6.], dtype=q.dtype).reshape_as(q)\nwith sdpa_kernel(SDPBackend.MATH):\n    out = sdpa(q, q, v, is_causal=True, dropout_p=0.0)\ntorch.testing.assert_close(out.flatten(), torch.tensor([2., 4.], dtype=q.dtype))",
          },
        },
      ),
      section("L3", "一张比较表至少需要两种形状", [
        "长序列 prefill 和单 token decode 的 Q/K 长度关系不同，不能只测一个整齐的方阵。对有历史缓存和多个新 query 的矩形输入，先显式写出符合绝对位置的掩码。本接口 is_causal 在非方阵上的对齐有特定约定，错误套用会让输出错却看起来更快。",
        "固定软件版本、输入、误差容限、前后向范围与 dropout。需要编译时分开记录首次与预热后的多次时间，并同时报告失败的形状。上面的 math 参考已在 PyTorch 2.9 CPU 执行，CUDA 后端的选择、数值与速度需要在目标卡上复验。",
      ]),
    ],
    mentor:
      "报告后端时，把“安装中存在”“这个输入能跑”“自动选择实际用到”“这里更快”分别写出证据。",
    exercise: {
      question:
        "将教学输入的 is_causal 改为 False，Q、K、V 保持不变。输出该是什么？若自动和 math 都返回旧值，能否说明后端正确？",
      answer:
        "两行都能看到两枚 key，各自等权平均，因此输出应为 [4,4]。两种实现彼此一致仍可能是调用方沿用了旧掩码。必须首先与手算结果核对。",
    },
    references: [
      {
        title: "PyTorch 2.9 · SDPA 选择条件和非方形因果掩码",
        url: "https://docs.pytorch.org/docs/2.9/generated/torch.nn.functional.scaled_dot_product_attention.html",
      },
      {
        title: "PyTorch 2.9 · sdpa_kernel 上下文管理器",
        url: "https://docs.pytorch.org/docs/2.9/generated/torch.nn.attention.sdpa_kernel.html",
      },
    ],
  },
];
