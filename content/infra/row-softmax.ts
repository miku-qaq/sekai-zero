import type { Lesson } from "./types.ts";

export const rowSoftmax: Lesson = {
  id: "row-softmax",
  module: "04",
  title: "一行 softmax 如何交给一个 CUDA block？",
  english: "Stable Row Softmax with Two Block Reductions",
  level: "进阶",
  minutes: 40,
  prerequisites: ["reduce", "block-barriers"],
  summary:
    "从每行一个线程的稳定实现出发，为同一行并行求最大值与指数和，用不足一个 block、刚好一块和超过一块的输入逐项验算。",
  goals: [
    "推导减去行最大值的稳定公式",
    "给空闲线程选择正确的规约单位元",
    "验证分块结果并按访问次数分析速度边界",
  ],
  sections: [
    {
      depth: "L1",
      title: "五个分数，怎样变成加起来等于一的概率",
      paragraphs: [
        "设一行分数是 [0, ln 2, 0, ln 2, 0]。各取指数后是 [1,2,1,2,1]，总和为 7，概率依次为 [1/7,2/7,1/7,2/7,1/7]。若把这行每项同时加 1000，数学上分子与分母都有相同因子，输出不变，但 FP32 直接计算 exp(1000) 会溢出。对一行接近 −10000 的数直接求指数，还可能让整个分母下溢为零。",
        "先减去这行最大值 m。所有指数的输入都不大于零，而且至少有一个指数等于 1，因而只要行非空、分数有限，本例的分母就大于等于 1。手算例中 m=ln 2，新权重为 [0.5,1,0.5,1,0.5]，总和 3.5，归一化后得到同一组概率。",
      ],
      formula: "m = maxⱼ xⱼ，s = Σⱼ exp(xⱼ−m)，yᵢ = exp(xᵢ−m)/s",
    },
    {
      depth: "L2",
      title: "先让一个线程独立算完一行",
      paragraphs: [
        "把输入看成按行连续存储的 R×W 矩阵，第 r 行起点是 input+r×W。附件的 serial_rows 为每行启动一个负责线程，第一遍扫描找最大值，第二遍计算稳定指数的总和，第三遍写出每列概率。两次计算 exp 的好处是免去保存整行中间权重。不同的行互不共享分母。",
        "该基线让我们先核对数学接口。若只有三行，每行有两千列，只有三个线程执行长循环。改成一个 block 负责一行，128 个线程分别从列 t 开始，再访问 t+128、t+256 等位置。对于行主序输入，同一轮内相邻线程读取相邻列，较宽的行也能分多轮完整覆盖。",
      ],
    },
    {
      depth: "L2",
      title: "两次规约之间要等谁",
      paragraphs: [
        "为便于画图，暂用四个线程处理五列。第 0 号读列 0、4，其他线程各读一列。先用树形 max 得到 ln 2，再用这个共同的最大值计算每个线程的局部指数和。四个和为 [1,1,0.5,1]，树的第一层将 0 与 2、1 与 3 合并，第二层得到 3.5。每个线程现在就能写回自己那些列的概率。",
        "当行宽只有三列而 block 有 128 个线程时，多余线程没有读取合法元素。它们在 max 阶段贡献 −∞，在 sum 阶段贡献 0，仍按相同次序经过 __syncthreads()。两次规约共用一块共享内存，因此还要保证所有线程先读走第一次规约的结果，再让任何线程覆写共享槽。附件的 block_tree 在读取 shared[0] 后有这一道块级屏障。",
      ],
      table: {
        headings: ["四线程示例", "t=0", "t=1", "t=2", "t=3"],
        rows: [
          ["负责的列", "0、4", "1", "2", "3"],
          ["局部最大值", "0", "ln 2", "0", "ln 2"],
          ["知道行最大值后的局部指数和", "1", "1", "0.5", "1"],
        ],
      },
    },
    {
      depth: "L3",
      title: "先验证行边界，再谈加速",
      paragraphs: [
        "脚本包含行宽 1、3、127、128、129、257，并把全负大数、巨大正数和常量放到不同的行。两份空形状由主机直接返回。所有非空输出必须有限、非负、每行概率和接近 1，并逐元素对照独立的 FP64 串行参考。测试数据只含有限分数；遇到掩码、全屏蔽行或无穷值的注意力接口，需要另外定义行为。",
        "两个 CUDA 版本都从输入逻辑读取三遍，结果写一遍。仅按 FP32 有效元素计，W 列一行请求 16W 字节，这忽略了缓存命中、共享内存事务和输出写回策略。block 版本增加了树形同步，极窄行未必划算。下一种可测的设计是在片上容量允许时保留一整行，减少重复读取，再观察寄存器与驻留块数是否受影响。",
        "要证明优化有效，在同一 GPU 固定 dtype 和总元素数，分别改变行数与行宽。先做数值校验，再预热并用 CUDA events 测各个 kernel 的设备时间，与内存分配和主机收发分开。附带程序只做正确性检查，没有给出任何 GPU 吞吐或加速比。",
      ],
    },
  ],
  mentor:
    "把一种失败输入留给每个可能的错误。全负大数揭示不稳定的指数计算，宽度 129 揭示漏算尾部，几行不同的分布则揭示把最大值或分母误当成了全矩阵共享。",
  exercise: {
    question:
      "128 线程处理一行 129 个元素。若全部分数都是 −10000，谁负责最后一个元素？max 和 sum 的结果应是多少？",
    answer:
      "线程 0 负责列 0 与 128。行最大值为 −10000，每个有效列的稳定指数都是 1，局部指数和中线程 0 为 2，其余为 1，总和为 129，每列输出 1/129。若错误地写成每个线程只读一项，就会漏掉最后一列。",
  },
  references: [
    {
      title: "NVIDIA CUDA 12.6.3 编程指南 · Shared Memory 与同步函数",
      url: "https://docs.nvidia.com/cuda/archive/12.6.3/cuda-c-programming-guide/index.html",
    },
    {
      title: "Triton 官方 Fused Softmax 教程 · 行规约与存储流量",
      url: "https://triton-lang.org/main/getting-started/tutorials/02-fused-softmax.html",
    },
    {
      title: "Milakov 与 Gimelshein · 稳定 softmax 与在线归一化",
      url: "https://arxiv.org/abs/1805.02867",
    },
  ],
  lab: {
    file: "row-softmax.cu",
    environment:
      "CPU 路径需要 C++17；设备路径需要支持 C++17 的 nvcc、CUDA Runtime、驱动与兼容的 NVIDIA GPU。在下载目录执行相应的两行命令。",
    command:
      "c++ -O2 -std=c++17 -x c++ -DROW_SOFTMAX_CPU_ONLY row-softmax.cu -o row-softmax-cpu\n./row-softmax-cpu\n\n# NVIDIA GPU 与 CUDA Toolkit 环境\nnvcc -O2 -std=c++17 row-softmax.cu -o row-softmax-gpu\n./row-softmax-gpu",
    check:
      "CPU 可执行文件应输出 PASS row-softmax CPU，核对 FP64 参考、FP32 分块模型和五列手算解。GPU 可执行文件会实际启动两个 kernel，检查每次启动和同步结果，将设备输出拷回逐元素比较，成功时打印 PASS row-softmax CUDA。",
    benchmark:
      "macOS 上以 clang++ 核对 CPU 参考。另在 NVIDIA TITAN Xp 上用 nvcc 11.1.105（sm_61、-O2、C++17）实际执行两个 CUDA kernel，逐元素通过对照。此实验未采集性能样本。",
    status: "CPU 参考与 TITAN Xp 上两个 CUDA kernel 的正确性均已验证",
  },
  updated: "2026-11-28",
  version: "1.1",
  quality: { reviewed: true, sources: true, code: true, benchmark: false },
};
