import type { Lesson } from "./types.ts";

const toolkit = "https://docs.nvidia.com/cuda/archive/12.4.1";
const best = toolkit + "/cuda-c-best-practices-guide/index.html";
const guide = toolkit + "/cuda-c-programming-guide/index.html";
const profiler = "https://docs.nvidia.com/nsight-compute/ProfilingGuide/index.html";
const revision = { updated: "2026-11-27", version: "1.0" };
const checkedQuality = { reviewed: true, sources: true, code: true, benchmark: false };
const gpuEnvironment =
  "目标为 Linux、CUDA Toolkit 12.4.x、兼容驱动及 nvcc 支持的 NVIDIA GPU。命令在 GPU 可见的机器运行，-arch=native 选择本机架构。";
const cudaRevision = { updated: "2026-11-28", version: "1.1" };

export const operators: Lesson[] = [
  {
    ...cudaRevision,
    id: "memory-access",
    module: "04",
    title: "从一次矩阵转置看 GPU 访存",
    english: "Coalescing and Shared Memory Banks",
    summary:
      "追踪同一个 warp 的 32 个地址，把全局内存事务、shared memory bank 与缓存流量分别算清楚。",
    level: "进阶",
    minutes: 55,
    prerequisites: ["warp-scheduler", "cuda-memory"],
    goals: [
      "从 lane 地址数出涉及的 32 B 段",
      "用二维共享内存重排一次转置",
      "用对照实验区分合并访存与 bank conflict",
    ],
    sections: [
      {
        title: "沿着一条 load 指令数地址",
        depth: "L1",
        paragraphs: [
          "设 32 个 lane 全部有效，读 FP32 数组，首地址按 32 B 对齐。lane 0 读第 0 个数，lane 1 读第 1 个，直到 lane 31。把这些地址标在每格 32 B 的纸上，前 8 个数落在第一格，整次加载只触及 4 格。",
          "在 CUDA Best Practices 给出的计算能力 6.0 及以后设备模型中，统计这条 warp 指令触及的不同 32 B 段即可描述其合并需求。把首地址挪后一个 float，32 个值跨过 5 段。相邻 warp 还可能复用边界段，因此要另外测 DRAM 读写量。",
        ],
        formula: "sector(lane) = floor((base + 4 × stride × lane) / 32)",
        table: {
          headings: [
            "相邻 lane 的元素步长",
            "不同段数",
            "128 B 唯一有效数据 / 请求段字节",
          ],
          rows: [
            ["1", "4", "100%"],
            ["2", "8", "50%"],
            ["8", "32", "12.5%"],
          ],
        },
      },
      {
        title: "让写入也沿行前进",
        depth: "L2",
        paragraphs: [
          "行主序输入的形状是 R×C，转置输出是 C×R。直接版本让线程 x 沿输入列前进，从 in[r*C+c] 连续取数，写到 out[c*R+r] 时相邻 lane 却跨 R 个元素。交换线程坐标只会把压力移到读端。",
          "让一个 block 转置一块 32×32 的子矩阵。32×8 个线程分四轮沿输入行读入共享内存，在同一块内改变读出顺序，再沿输出行写回。先交换块的行列位置，再交换块内的坐标，两次交换分别决定目标块和目标元素。只有对应输入与输出都存在的线程才读写全局内存。边界线程仍要到达块屏障。",
        ],
        code: {
          language: "cuda",
          source: `// 假设整块有效。blockDim=(32,8)，共享数组 sharedTile[32][33]。
int lane = threadIdx.x, y = threadIdx.y;
for (int j = y; j < 32; j += 8)
    sharedTile[j][lane] = input[(32 * blockIdx.y + j) * cols + 32 * blockIdx.x + lane];
__syncthreads();
for (int j = y; j < 32; j += 8)
    output[(32 * blockIdx.x + j) * rows + 32 * blockIdx.y + lane] = sharedTile[lane][j];`,
        },
      },
      {
        title: "为什么只多一列就能改变访问代价",
        depth: "L2",
        paragraphs: [
          "对这里的一条标量 FP32 shared load，使用 32 个 bank、相邻 32 位字轮流映射到相邻 bank 的模型。读取 block[lane][j] 时，行距 32 的所有 lane 在各自不同行取不同字，但 bank 编号相同。硬件必须分批服务。同一地址的多个读者则可以广播。",
          "把数组声明成 block[32][33]，相邻行起点多偏移一个 bank，每个 lane 便落在不同 bank。补齐列使每块额外占用 32×4=128 B 的 shared memory。多一次片上重排和一个屏障都有成本，应分别比较直接、未补齐、补齐三个版本。",
        ],
        formula: "bank(lane, j) = (lane × pitch_in_words + j) mod 32",
      },
      {
        title: "从事务预测到可以反驳的测量",
        depth: "L3",
        paragraphs: [
          "转置读写元素各一次，算法有效带宽为 8RC/t，计入了两次有效载荷。计数器的 DRAM 带宽则跨越显存接口。工作集能驻留 L2 时，两个数可能相差很大。先在对齐尺寸上做预测，再观察行宽为奇数时行起点偏移的影响。",
          "记录型号、时钟、R、C 和计时分布；用 ncu 的 MemoryWorkloadAnalysis 查看全局请求涉及的 sectors，再比较 shared 访问的实际与理想 wavefront。若 padding 减少额外 wavefront 却几乎没有缩短 kernel，继续查 DRAM 饱和程度和未被隐藏的 latency。一个指标下降并不足以确定整步受益。",
        ],
      },
    ],
    mentor:
      "先画出 lane 0、1、7、8 的字节地址，再补齐整个 warp。写出观察的是 global load、global store 还是 shared load。",
    exercise: {
      question:
        "将 shared tile 行距改成 34 个 FP32 字，32 个 lane 同时读固定列，会使用多少个 bank？",
      answer:
        "编号为 (34l+j) mod 32，每次前进 2 个 bank，只能遍历 16 个。32 个线程覆盖 16 个 bank，各自的两个请求指向不同地址，构成二路冲突。",
    },
    references: [
      {
        title: "CUDA 12.4.1 Best Practices · 全局内存合并",
        url: best + "#coalesced-access-to-global-memory",
      },
      {
        title: "CUDA 12.4.1 Best Practices · 共享内存与 bank",
        url: best + "#shared-memory-and-memory-banks",
      },
      {
        title: "Nsight Compute · Memory Workload Analysis",
        url: profiler + "#memory-chart",
      },
    ],
    lab: {
      file: "memory-access.cu",
      environment: gpuEnvironment,
      command:
        "nvcc -O3 -std=c++17 -arch=native -lineinfo memory-access.cu -o transpose\n./transpose",
      check:
        "CPU 按 B[c,r]=A[r,c] 验证每个元素。对齐和双边不齐的矩形各测三个版本，未写单元预置为 NaN。",
      benchmark:
        "先用一次正确性运行预热，每个 kernel 用 CUDA event 计七次取中位数。输出有效 GB/s。可追加 ncu --section MemoryWorkloadAnalysis ./transpose 分析请求。",
      status:
        "TITAN Xp、nvcc 11.1.105、sm_61 已编译运行。三种转置在 2,048×3,072 与双边有尾块的 2,051×3,075 上均逐元素匹配 CPU。此次检查没有采集 bank conflict 或 DRAM 流量计数器。",
    },
    simulator: "memory-access",
    quality: checkedQuality,
  },
  {
    ...cudaRevision,
    id: "streams",
    module: "04",
    title: "用 Stream 和 Event 画出执行依赖",
    english: "CUDA Streams and Events",
    summary:
      "把一批数据从上传到回传的路径拆成三段，在保持缓冲区所有权的前提下让不同批次并发。",
    level: "进阶",
    minutes: 50,
    prerequisites: ["cuda-model", "cuda-memory"],
    goals: [
      "区分主机返回、设备完成与同时执行",
      "为不同流之间的数据依赖放置 event",
      "测量包含拷贝的完整流水线",
    ],
    sections: [
      {
        title: "哪一步结束后 CPU 才能读结果",
        depth: "L1",
        paragraphs: [
          "CPU 把上传、kernel、回传依次提交给一条显式 stream，三项工作在流中依次执行。kernel launch 返回时，CPU 已能准备下一批参数，设备可能仍在执行前一项。访问回传到 host 的结果前，要等这条流到达回传之后的完成点。",
          "把第二批放入另一条流，设备可以在资源可用且依赖满足时穿插工作。并发取决于拷贝引擎、方向、内核资源和提交顺序。一个时间线上能排出交叠的矩形，只说明先后依赖允许这种排法。",
        ],
      },
      {
        title: "用三个事件管理一个槽的寿命",
        depth: "L2",
        paragraphs: [
          "实验让 upload、compute、download 三条非阻塞流处理同一批数据。upload 记下 loaded 事件，compute 等它再执行。compute 记下 transformed，download 等它再复制。回传后还有一个容易遗漏的依赖，下一次上传到同一设备槽之前要等旧的回传完成。",
          "每个槽都有自己的事件。cudaEventRecord 把该事件绑定到此刻这条流中已提交的工作；cudaStreamWaitEvent 让目标流后续工作等待最近一次已记录的版本。CPU 可以继续提交。先提交旧记录的等待，再重用这只事件，才会构造出预想中的跨批依赖。",
        ],
        code: {
          language: "cuda",
          source: `// 一条跨流边；producer 已经提交数据写入
cudaEventRecord(ready, producer);
cudaStreamWaitEvent(consumer, ready, 0);
readBuffer<<<grid, block, 0, consumer>>>(buffer);`,
        },
        table: {
          headings: ["事件", "记录者", "下一项可执行的工作"],
          rows: [
            ["loaded[s]", "上传流", "计算流读槽 s"],
            ["transformed[s]", "计算流", "回传流读槽 s"],
            ["finished[s]", "回传流", "下一批覆盖槽 s"],
          ],
        },
      },
      {
        title: "固定页内存与跨流时间测量",
        depth: "L2",
        paragraphs: [
          "实验以 cudaMallocHost 分配输入和输出，在测量前完成分配。固定页给 DMA 提供可稳定访问的主机缓冲区。普通可分页内存在一些传输路径上需要暂存或额外同步。主机内存被锁页有系统代价，实际工程常复用有限的缓冲池。",
          "单流和三流版本都提交相同大小的块、相同 kernel 和相同返回量。主机计时从提交第一项开始，到最后的回传流同步后结束。只把两只计时事件插进 compute 流会漏掉上传开头和下载尾部。将各流结束事件汇入同一测量流，也能构造有明确定义的设备端区间。",
        ],
      },
      {
        title: "计算流水线的理想下界",
        depth: "L3",
        paragraphs: [
          "假设每批相同，上传、计算、下载各由独立资源处理，耗时分别为 h、k、d。第一批耗时三项之和，满流水后理想节拍受最慢资源限制。若双向传输共享同一串行引擎，每批传输资源占用接近 h+d，需要重画模型。",
          "尝试减少 chunk，让单批传输变短，记录吞吐与提交次数。粒度过小会放大 launch 和事件成本。先独立测不带 profiler 的端到端分布，再用 nsys profile --trace=cuda 查看实际交叠及 host 空洞。比较相同总元素数，最后一个短批单独标注。",
        ],
        formula: "Tideal(B) = h + k + d + (B−1) × max(h, k, d)",
      },
    ],
    mentor:
      "在每一次写 device[slot] 旁边标出前一个读者。找到该读者的完成事件，就能判断下一次覆写是否安全。",
    exercise: {
      question:
        "8 个等长批次，h=2、k=3、d=1 毫秒，三个阶段各有独立资源。理想流水耗时是多少？",
      answer:
        "首批 6 ms，其后 7 个批次每 3 ms 完成一个，共 27 ms。完全串行需要 48 ms。实测还会受到主机提交、资源竞争和首尾块差异的影响。",
    },
    references: [
      {
        title: "CUDA 12.4.1 Programming Guide · Asynchronous Concurrent Execution",
        url: guide + "#asynchronous-concurrent-execution",
      },
      {
        title: "CUDA 12.4.1 Runtime API · Events",
        url: toolkit + "/cuda-runtime-api/group__CUDART__EVENT.html",
      },
      {
        title: "CUDA 12.4.1 Runtime API · Stream Management",
        url: toolkit + "/cuda-runtime-api/group__CUDART__STREAM.html",
      },
    ],
    lab: {
      file: "streams.cu",
      environment: gpuEnvironment,
      command:
        "nvcc -O3 -std=c++17 -arch=native streams.cu -o streams\n./streams\nnsys profile --trace=cuda -o stream-trace ./streams",
      check:
        "单流与跨流版本每轮逐元素核验 2x+1，包含 37 元素的尾块。输入输出使用独立固定页缓冲区，设备端轮用三个槽。Nsight Systems 为附加诊断工具。",
      benchmark:
        "同一标准输入下先预热一次，另测七次端到端墙钟时间，输出中位数与范围。结果校验与分配在计时区间外。",
      status:
        "TITAN Xp、nvcc 11.1.105、sm_61 已编译运行。单流与三流均通过逐元素检查，覆盖三个缓冲槽的多次复用与最后 37 个元素。各阶段在时间线上重叠了多少，仍需另行采集 trace。",
    },
    simulator: "streams",
    quality: checkedQuality,
  },
  {
    ...revision,
    id: "roofline",
    module: "05",
    title: "Roofline 的工作量、流量与上界",
    english: "The Roofline Performance Model",
    summary:
      "从向量更新的读写清单出发，把算法字节数、实测 DRAM 流量与设备能力放在同一个量纲下。",
    level: "进阶",
    minutes: 45,
    prerequisites: ["memory-access"],
    goals: [
      "选择运算类型和存储边界",
      "推导 ridge point 与最短可能耗时",
      "用反例检查一个看似超出屋顶的观测",
    ],
    sections: [
      {
        title: "一次向量更新要搬几个字节",
        depth: "L1",
        paragraphs: [
          "令 z[i]=a*x[i]+y[i]，数据均为 FP32，标量 a 已在寄存器中。每个输出需要两次读取和一次写入，乘和加合计 2 FLOP。理想情况下 x、y 均只经过所选边界一次，z 写一次，算术强度为 2/12=1/6 FLOP/B。FMA 即使对应一条指令，在这个计算量口径中也记为两次运算。",
          "先标出观察的边界。如果用 DRAM 读写计数器，可将硬件流量代入模型。若用最少搬运字节，就在图上写清这是算法估算。缓存命中、写回和重复读会改变这两种口径的关系。",
        ],
      },
      {
        title: "从两个耗时下界得到一条折线",
        depth: "L2",
        paragraphs: [
          "令 W 为 FLOP 数、Q 为字节数，C 为对应精度及计算单元的峰值 FLOP/s、B 为对应边界的 B/s。完成 W 至少需 W/C 秒，搬完 Q 至少需 Q/B 秒。两者能够完全重叠时仍需较大者。将 W 除以该时间，得到吞吐上界。",
          "假设一台教学设备的 C=20 TFLOP/s、B=800 GB/s，交点 C/B=25 FLOP/B。给它一个 W=2×10⁹、Q=4×10⁹ 的工作负载，强度是 0.5，带宽侧上界为 0.4 TFLOP/s，时间下界为 5 ms。这里把 C 与 B 作为硬上限。若用微基准测出的可持续带宽画线，得到的是该测试条件下的经验参考；其他访问模式可能超过这条线。",
        ],
        formula: "I = W/Q     P ≤ min(C, B × I)     t ≥ max(W/C, Q/B)",
        math: [
          {
            terms: ["I", "=", { fraction: ["W", "Q"] }],
            spoken: "算术强度 I 等于运算量 W 除以传输字节数 Q，单位是 FLOP 每字节。",
          },
          {
            terms: ["P", "≤", "min", "(", "C", ",", "B", "×", "I", ")"],
            spoken:
              "吞吐 P 小于或等于计算峰值 C 与带宽 B 乘算术强度 I 两者中的较小值。",
          },
          {
            terms: [
              "t",
              "≥",
              "max",
              "(",
              { fraction: ["W", "C"] },
              ",",
              { fraction: ["Q", "B"] },
              ")",
            ],
            spoken: "时间 t 大于或等于 W 除以 C 与 Q 除以 B 两者中的较大值，单位是秒。",
          },
        ],
      },
      {
        title: "给一个点选择合适的屋顶",
        depth: "L2",
        paragraphs: [
          "同一块 GPU 上，标量 FP32、TF32 Tensor Core、稀疏 Tensor Core 可以对应不同计算上限。只在实际数据路径和稀疏条件匹配时采用相应峰值。内存屋顶也要指明 HBM、GDDR 或 L2；以 L2 传输速度乘 DRAM 算术强度会混合两个层级。",
          "先用 Nsight Systems 找到影响端到端时间的 kernel，再用 Nsight Compute 查看 FLOP 口径、DRAM 或 cache 字节数及指令路径。用无 profiler 的 event 与同步范围确认时间。收集很多指标可能要求重放，跨运行比较要说明缓存、频率和输入条件。",
        ],
        table: {
          headings: ["输入", "记录示例", "交叉检查"],
          rows: [
            ["W", "2MNK FLOP，FMA 记 2", "是否含 padding 与重计算"],
            ["Q", "选定边界读字节 + 写字节", "算法估计或实测计数"],
            ["t", "同一 kernel 的 event 区间", "预热、重复、计时单位"],
            ["C 与 B", "精度峰值、可持续带宽", "出处、型号、频率及对应边界"],
          ],
        },
      },
      {
        title: "怎样解释落在斜线下方的点",
        depth: "L3",
        paragraphs: [
          "如果上述工作负载给定耗时 8 ms，观测吞吐为 0.25 TFLOP/s，达到模型上界的 62.5%。这点与带宽上界之间的距离还能由并行度、依赖链、访存延迟和发射开销解释。通过增大问题规模或改变并发度，结合带宽计数器检验具体假设。",
          "若算得超过上界，优先核对 GB 与 GiB、毫秒与秒、缓存重复利用、FMA 计数和计时区间。如果 Q 来自逻辑张量大小而输入被反复从 L2 服务，以 HBM 屋顶解释逻辑吞吐会出现伪超界。保留原始 W、Q、t 能让其他人复算。",
        ],
      },
    ],
    mentor:
      "拿到 TFLOP/s 先问两件事，分子算了哪些操作，分母覆盖了哪段时间。再给横轴上的字节标上存储边界。",
    exercise: {
      question:
        "还是 2×10⁹ FLOP 与相同设备，如果 Q 减为 2×10⁶ B，模型的理想下界是多少？",
      answer:
        "I=1000 FLOP/B，高于交点 25。计算至少耗费 2×10⁹/(20×10¹²)=0.1 ms，搬运至少耗费 0.0025 ms，故下界取 0.1 ms。",
    },
    references: [
      {
        title: "Williams、Waterman、Patterson · Berkeley Roofline 技术报告",
        url: "https://www2.eecs.berkeley.edu/Pubs/TechRpts/2008/EECS-2008-134.html",
      },
      {
        title: "Nsight Compute Profiling Guide · Roofline Charts",
        url: profiler + "#roofline-charts",
      },
    ],
    lab: {
      file: "roofline.py",
      environment:
        "Python 3.8+ 标准库。已用 macOS arm64、Python 3.13.9 验证命令行计算。",
      command:
        "python3 roofline.py --flops 2e9 --bytes 4e9 --bandwidth-gbs 800 --peak-tflops 20 --time-ms 8",
      check:
        "期望 I=0.5、交点 25、上界 0.4 TFLOP/s、时间下界 5 ms、按给定耗时得到 62.5%。另已验证计算侧输入、非法零值、负数、NaN、无穷大和超过上界的提示。",
      benchmark:
        "脚本计算教学模型，时间可以由使用者输入。做设备实验时请附测量边界、计数口径、硬件和原始重复样本。",
      status: "模型计算与命令行输入检查已运行。页面上的示例数值均来自假设输入。",
    },
    simulator: "roofline",
    quality: checkedQuality,
  },
  {
    ...cudaRevision,
    id: "reduce",
    module: "04",
    title: "从原子加法到分层归约",
    english: "Device-Wide Parallel Reduction",
    summary:
      "把一百万个整数变成一个和，逐步移除全局热点、减少块内屏障，并用 CUB 检查工业基线。",
    level: "进阶",
    minutes: 65,
    prerequisites: ["memory-access", "warp-scheduler"],
    goals: [
      "说明为什么跨 block 汇总需要额外机制",
      "为不满一个 warp 的尾部建立正确掩码条件",
      "公平比较原子、共享内存、shuffle 与 CUB 四条路径",
    ],
    sections: [
      {
        title: "八个数怎样变成一个数",
        depth: "L1",
        paragraphs: [
          "把 [1,2,3,4,5,6,7,8] 放在八个格子。让前半格分别加后半格，得到 [6,8,10,12]；再让前两格加后两格，得到 [16,20]；最后得到 36。有效加法仍为七次，但相互依赖的轮数从七轮变成三轮。这个结论需要同一轮的配对互不冲突。",
          "最短的设备实现可以让每个线程 atomicAdd 到同一整数。原子操作保证并发更新不丢失，却把大量请求汇聚到同一地址。实验的第二种实现先在块内求和，再把每块的和写到自己的槽位。",
        ],
      },
      {
        title: "块内树与块间接力",
        depth: "L2",
        paragraphs: [
          "每个 block 固定 256 个线程。线程 t 把一个输入载入 scratch[t]，超出 n 的位置填加法单位元 0。首次屏障使所有槽位就绪。gap 依次取 128、64、…、1，前 gap 个线程读两个槽、写一个槽，随后全块等待。把屏障移入 t<gap 的分支会让同一 block 的线程失去一致的同步路径。",
          "每块将 scratch[0] 写入 partial[blockIdx.x]，下一次 launch 在同一 stream 中读这批 partials。对 1,000,003 项，长度依次变为 3,907、16、1。两个输出数组轮用，避免某块仍在读取的输入被别块提前覆盖。单独的 __syncthreads() 只在一个 block 内生效。",
        ],
        formula: "n₀ = N     nⱼ₊₁ = ceil(nⱼ / 256)",
        code: {
          language: "cuda",
          source: `scratch[t] = i < n ? x[i] : 0;
__syncthreads();
for (int gap = 128; gap > 0; gap /= 2) {
    if (t < gap) scratch[t] += scratch[t + gap];
    __syncthreads();
}
if (t == 0) partial[blockIdx.x] = scratch[0];`,
        },
      },
      {
        title: "八个 warp 如何合并",
        depth: "L2",
        paragraphs: [
          "第三种版本用 shuffle 在 32 个 lane 的寄存器间交换值。delta 依次 16、8、4、2、1，最终 lane 0 含 warp 和。每个 warp 只把这一个值写到 shared memory。一次块屏障后，第一个 warp 的前八个 lane 取八个和，其余 lane 取零，再做一次完整 warp 归约。",
          "0xffffffff 掩码要求被命名且未退出的线程执行同一 shuffle，并且读取的来源 lane 正在参与。实验固定每块八个完整 warp，数据尾部以零表示，线程仍参加 shuffle。若在输入越界处提前 return，直接沿用这个写法会有可能读取不活跃来源。将块大小改到 32 的非整倍数还需重新设计最后一个物理 warp。",
        ],
      },
      {
        title: "把竞争、流量与精度分开评估",
        depth: "L3",
        paragraphs: [
          "为比较通信结构，实验先选值域受控的整数，所有部分和均可表示，CPU 用 64 位整型求真值。浮点数据的加法顺序影响舍入，原子竞争还可能令顺序变化。扩展到 FP32 时，用更高精度参考、误差界和多种输入分布取代逐位相等判据。",
          "把整个多遍归约计入区间。第 j 遍约读 4nⱼ B、写 4nⱼ₊₁ B，缓存会影响显存实际字节。CUB 的 scratch 查询和分配放到预热前，原子版的清零则是每次调用保证正确所需的操作，计入时间。小 n 的分布多受 launch 影响；大 n 再观察带宽和热点。",
        ],
      },
    ],
    mentor:
      "给每个中间和写上负责它的 block 和可读时机。若两个 block 在同一次普通 launch 里彼此等结果，先重新画同步边界。",
    exercise: {
      question: "257 个元素、每块 256 个线程，第二块为何需要其余 255 个线程参与？",
      answer:
        "第二块仅一个输入有效，其余位置加入单位元 0。全块仍按固定树执行到每个屏障，完整的物理 warp 也能安全运行全掩码 shuffle。第一遍输出两个部分和，第二遍把它们归并为一个值。",
    },
    references: [
      {
        title: "CUDA 12.4.1 Programming Guide · Warp Shuffle Functions",
        url: guide + "#warp-shuffle-functions",
      },
      {
        title: "CUDA 12.4.1 Programming Guide · Synchronization Functions",
        url: guide + "#synchronization-functions",
      },
      {
        title: "NVIDIA CCCL v2.3.2 · DeviceReduce::Sum 源码",
        url: "https://raw.githubusercontent.com/NVIDIA/cccl/v2.3.2/cub/cub/device/device_reduce.cuh",
      },
    ],
    lab: {
      file: "reduce.cu",
      environment: gpuEnvironment + " 需 Toolkit 中的 CUB 头文件。",
      command:
        "nvcc -O3 -std=c++17 -arch=native -lineinfo reduce.cu -o reduce\n./reduce\ncompute-sanitizer --tool synccheck ./reduce",
      check:
        "用 1、31、256、257、1,000,003 元素覆盖单元素、尾 warp、块边界、多轮归约。每种实现每轮都与 CPU 整数和比较。",
      benchmark:
        "四种路径均预热一次，event 覆盖设备端完整求和，七次取中位数。校验 D2H 与 CUB 初始化单列在区间外。",
      status:
        "TITAN Xp、nvcc 11.1.105、sm_61 已编译运行。四种实现分别跑五个长度，20 组输出均与 CPU 整数和相等。本次仅验数值，尚未运行额外的同步检查器。",
    },
    simulator: "reduce",
    quality: checkedQuality,
  },
  {
    ...cudaRevision,
    id: "gemm",
    module: "04",
    title: "GEMM 的分块、复用与库基线",
    english: "Tiled Matrix Multiplication",
    summary:
      "从一个线程计算一个点积出发，推导共享 tile 的数据复用，再用非方阵验证行主序 cuBLAS 调用。",
    level: "进阶",
    minutes: 70,
    prerequisites: ["memory-access", "roofline", "cuda-model"],
    goals: [
      "沿 M、N、K 三个轴写出行主序地址",
      "解释 tile 填充、两次屏障和复用强度",
      "在相同数学语义下比较手写 kernel 与 cuBLAS",
    ],
    sections: [
      {
        title: "先选一个输出元素",
        depth: "L1",
        paragraphs: [
          "A 的形状为 M×K，B 为 K×N，C 为 M×N。选定 row=r、col=c 后，要将 A 的第 r 行与 B 的第 c 列点乘。行主序中 A[r,q] 的线性下标为 rK+q，B[q,c] 为 qN+c，累加寄存器跟随 q 从 0 到 K−1。输出地址是 rN+c。",
          "朴素实现让一个线程负责一个输出，block 的 x 轴沿 N 前进。同一输出行的相邻列用到同一个 A 元素，不同输出行也要读 B 的同一片区域。单个线程沿 q 读 B 时步长为 N。现在固定 q，本例 blockDim.x=16，一个 warp 跨两行输出，前后两个半 warp 都在读 B 的同一段连续 16 列。行末边界处只考虑仍然有效的线程。",
        ],
        formula: "C[r,c] = Σ (A[r,q] × B[q,c]),   0 ≤ q < K",
        math: [
          {
            terms: [
              { subscript: ["C", ["r", ",", "c"]] },
              "=",
              { sumFrom: ["q", "=", 0], to: ["K", "−", 1] },
              { subscript: ["A", ["r", ",", "q"]] },
              "×",
              { subscript: ["B", ["q", ",", "c"]] },
            ],
            spoken:
              "C 的第 r 行第 c 列，等于 q 从 0 到 K 减 1 时，A 的 r 行 q 列与 B 的 q 行 c 列对应元素乘积之和。",
          },
        ],
      },
      {
        title: "沿 K 轴搬入两块输入",
        depth: "L2",
        paragraphs: [
          "用 16×16 个线程共同计算 16×16 块 C。沿 K 方向每次前进 16，线程 (y,x) 读入 A[row,base+x] 和 B[base+y,col] 各一个元素，分别写到共享数组 left[y][x] 与 right[y][x]。等待其他线程填完后，每个线程沿块内 q 做 16 次 FMA。",
          "第二次屏障在累加结束后，确保慢线程已读完这轮输入，再让下一轮覆盖共享数组。M、N、K 只要有一维不能整除 16，部分 load 就要把越界位置填零。所有线程都走到两次屏障，只有合法输出执行最终 store。",
        ],
        code: {
          language: "cuda",
          source: `// 当前 C 块与 K 分片完全落在有效区域时
left[y][x] = a[row*k + base+x];
right[y][x] = b[(base+y)*n + col];
__syncthreads();
for (int q = 0; q < tile; ++q)
    acc = fmaf(left[y][q], right[q][x], acc);
__syncthreads();`,
        },
      },
      {
        title: "tile 变大时哪些量改变",
        depth: "L2",
        paragraphs: [
          "令方形 tile 边长为 T。一个完整 K 分片搬入两个 T×T 的 FP32 块，申请 8T² 字节输入，执行 2T³ FLOP。仅看这个分片的输入，强度为 T/4 FLOP/B。把整块输出的一次 4T² 字节写回加上，K 可整除 T、无跨块缓存复用时，得到下面的块级请求模型。",
          "T 从 16 提到 32，模型中的输入复用增加，但每块线程从 256 增到 1024，寄存器、共享内存和驻留块数可能限制调度。更高效实现让一个线程计算多个输出，在寄存器内再次复用操作数，然后考虑多阶段搬运与矩阵乘指令。每一步都要重新测资源占用与误差。",
        ],
        formula: "Iblock = 2T²K / (8TK + 4T²)   FLOP/B",
        math: [
          {
            terms: [
              { subscript: ["I", "block"] },
              "=",
              {
                fraction: [
                  [2, { power: ["T", 2] }, "K"],
                  [8, "T", "K", "+", 4, { power: ["T", 2] }],
                ],
              },
              { text: "（FLOP/B）" },
            ],
            spoken:
              "按 FP32 的完整方块请求计，算术强度等于二乘 T 的平方乘 K，除以八乘 T 乘 K 加四乘 T 的平方，单位是 FLOP 每字节。",
          },
        ],
      },
      {
        title: "让行主序字节进入 cuBLAS",
        depth: "L2",
        paragraphs: [
          "经典 cublasSgemm 接收列主序视图。行主序 M×K 的 A 在同一段内存中可视为列主序 K×M 的 Aᵀ。利用 Cᵀ=BᵀAᵀ，先传 B 的指针再传 A 的指针，调用尺寸 n,m,k。两个输入均用 CUBLAS_OP_N，输出列主序 N×M 的字节即行主序 C。",
          "此调用的 Bᵀ、Aᵀ、Cᵀ 的 leading dimension 依次为 N、K、N。实验使用矩形矩阵与边界 tile，并用 CPU 双精度积累核对每个结果。两组特制的二进制分数使本实验乘积与部分和在 FP32 下可精确表示，故能逐项比较。一般随机 FP32 数据应为累加误差设置容差。",
        ],
        table: {
          headings: ["缓冲区", "行主序解释", "cuBLAS 列主序视图"],
          rows: [
            ["db", "K×N", "N×K，ld=N"],
            ["da", "M×K", "K×M，ld=K"],
            ["dc", "M×N", "N×M，ld=N"],
          ],
        },
      },
      {
        title: "用哪些形状验证结论",
        depth: "L3",
        paragraphs: [
          "采用约定工作量 2MNK 计算有效 GFLOP/s，并单列实际精度、是否启用 TF32 和 padding。这里用 cuBLAS 的 PEDANTIC 模式限定精度，库端初始化在计时外。若研究实际训练，还要测生产允许的混合精度与库算法，并对齐容差，单独报告这组基线。",
          "将输出行数 M 当作某个专家的 token 数，保持 K、N 不变并扫描小 M。一个只装入几行数据的 tile 仍会占一个 block，填充工作与 launch 开销的占比都可能升高。比较多个独立 GEMM 与 Grouped GEMM 时记录每个 M 的分布、专家顺序、重排时间和总 FLOP，再检验假设。",
        ],
      },
    ],
    mentor:
      "给一个 row≥M 但 col<N 的线程沿代码走一遍。它可能没有输出可写，却仍要为同块其他线程搬 B 的有效元素。",
    exercise: {
      question:
        "M=15、N=17、K=19，T=16 时输出有几个 block，每个 block 的 K 循环执行几轮？",
      answer:
        "输出网格为 ceil(17/16)×ceil(15/16)=2×1，共两块。K 需要两轮，第二轮仅三个真实 K 元素。最右块只有一列输出有效，两块仍须各自完成全部线程的填零与同步。",
    },
    references: [
      {
        title: "CUDA 12.4.1 Best Practices · Shared Memory in Matrix Multiplication",
        url: best + "#shared-memory-in-matrix-multiplication-c-ab",
      },
      {
        title: "cuBLAS 12.4.1 · 数据布局与 SGEMM",
        url: toolkit + "/cublas/index.html#cublas-t-gemm",
      },
      {
        title: "cuBLAS 12.4.1 · Math Mode",
        url: toolkit + "/cublas/index.html#cublasmath-t",
      },
    ],
    lab: {
      file: "gemm.cu",
      environment: gpuEnvironment + " 链接 Toolkit 中的 cuBLAS。",
      command:
        "nvcc -O3 -std=c++17 -arch=native -lineinfo gemm.cu -lcublas -o gemm\n./gemm\ncompute-sanitizer --tool memcheck ./gemm",
      check:
        "比较逐输出点积、两块共享内存与 cuBLAS 三种实现。用整块对齐与三维均有余数的矩形输入，CPU double 为逐元素参考，输出预置 NaN。",
      benchmark:
        "每种方式先预热，七次 CUDA event 采样取中位数，含本次矩阵乘，分配与主机传输在区间外。这组小矩阵用于学习边界行为，可扩展形状检验吞吐。",
      status:
        "TITAN Xp、nvcc 11.1.105、sm_61 已编译运行。两种矩形、三条计算路径的全部输出均与 CPU FP64 参考相等。这里采用可精确表示的小幅二进制分数，常规随机 FP32 输入需另定误差容限。",
    },
    papers: ["megablocks"],
    simulator: "gemm",
    quality: checkedQuality,
  },
];
