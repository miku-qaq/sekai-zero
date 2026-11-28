// Each stop uses an existing chapter as its reading page. The hand-in checks
// describe a concrete result students can recover from the public exercises.
export const cudaWalkPath = "/infra/textbook/cuda-gemm/";
export const cudaWalkTitle = "从第一个 kernel 到自己优化 GEMM";
export const cudaStops = [
  {
    key: "gpu/parallel-work",
    action:
      "把求和循环拆成互不重叠的输出位置。分清 CPU 提交一次工作、GPU 上许多线程分别执行同一份代码。",
    check: "给 35 个结果编号，说明哪些结果可以同时写、哪些数据必须先准备好。",
  },
  {
    key: "gpu/sm-and-warps",
    action:
      "把 35 个元素分给每块 16 个线程。画出最后一块的线程坐标，再标出每个线程应访问的全局下标。",
    check:
      "最后一块从 32 开始，只有下标 32、33、34 可以写入。block 的逻辑编号不规定它落在哪个 SM。",
    link: { title: "在模型里展开最后一个块", url: "/infra/labs/cuda-model/" },
  },
  {
    key: "cuda/first-launch",
    action:
      "在有 NVIDIA GPU 的机器上，从空目录编译独立的 first-add.cu。阅读 main 里的每一次分配、复制、发射、回读与释放。",
    check:
      "默认每块 32 个线程，35 个输出的最后一项是 36。修改输入长度后，再检查最后一个有效位置。",
    link: {
      title: "下载首个 kernel · first-add.cu",
      url: "/infra-textbook/first-add.cu",
    },
  },
  {
    key: "cuda/address-spaces",
    action:
      "画出主机变量、设备地址和设备上的数据，分别指出 cudaMalloc 更新哪里，cudaMemcpy 复制什么。",
    check:
      "不看程序，解释实参为什么是设备指针变量的地址，以及复制长度为什么要乘 sizeof(float)。",
  },
  {
    key: "cuda/layout-and-exchange",
    action:
      "从向量换成矩形。写出行主序下标，区分 x 方向走一列和走一行，再用 3×5 转置观察两个方向的尾块。",
    check: "同一组元素完成转置后，输入下标 r×5+c 的值应落在输出下标 c×3+r。",
    link: {
      title: "下载矩形转置 · first-transpose.cu",
      url: "/infra-textbook/first-transpose.cu",
    },
  },
  {
    key: "cuda/gemm-reference",
    action:
      "用纸算出两行三列乘三行两列。接着给一个线程一个输出，先写跨行的版本，再让相邻线程负责相邻列。",
    check:
      "换到非方阵，先对上 CPU 的每个输出，再比较两种映射。没有 CUDA 设备也能运行工程里的地址练习。",
    link: { title: "进入 GEMM 编程练习", url: "/infra/projects/operators/#stage-4" },
  },
  {
    key: "cuda/gemm-reuse",
    action:
      "把每个输出重复读 A、B 的代码改成全块合作装载。在两个 K 面板之间保留私有累加器，再处理边缘线程。",
    check:
      "能指出本线程搬给谁、它又读了谁的槽。用带尾块的矩形验证你自己写的 shared 版本。",
    link: {
      title: "逐线程检查共享面板",
      url: "/infra/books/cuda/gemm-reuse/#thread-lab",
    },
  },
  {
    key: "performance/timing-contract",
    action:
      "在同一设备上用事件圈住同一条流的工作。先完成正确性检查与预热，再记录基线和改动版的多轮样本。",
    check:
      "为一组输入交付形状、精度、设备、计时范围、中位数和原始样本。把含复制的端到端耗时另记。",
  },
  {
    key: "cuda/gemm-pipeline",
    action:
      "先试一线程多个输出，再决定是否值得增加向量加载或双缓冲。写下你预期减少的指令或数据请求，以及可能增加的寄存器或共享内存。",
    check:
      "保持形状与输出合同不变，能用一条证据保留或撤回你的改动。更换 GPU 时重新计时。",
  },
  {
    key: "performance/gemm-evidence",
    action: "从同卡七种 GEMM 的原始记录复算一次差值，并换一组形状挑战自己的结论。",
    check:
      "提交一个算对的 kernel、一张可以复算的比较表，以及对一次变快或变慢的解释和还要测的量。",
    link: {
      title: "查看工程源码与原始样本",
      url: "/infra/projects/operators/#materials",
    },
  },
];
