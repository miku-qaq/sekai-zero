import type { Project } from "./types.ts";
import { gpuGuide, best, cublasSource, cutlass } from "./gpu-shared.ts";

export const operatorProject: Project = {
  id: "operators",
  title: "从空文件编写 CUDA 算子库",
  goal: "用同一套输入、独立 CPU 参考和设备端检查，逐步实现逐元素、归约、扫描、分组矩阵乘和训练算子。最终交付一个带源码、可复算样本和 PyTorch 接口的小型项目。",
  setup:
    "下载完整项目并进入 operators 目录。CPU 路径需要 C++17 和 Python 3 标准库。GPU 路径需要适配设备的 CUDA Toolkit、驱动及 cuBLAS。下列 sm_61 命令对应本次 TITAN Xp 与 CUDA 11.1；在其他 GPU 上选择工具链支持的实际架构。所有命令均在项目目录执行，生成物保存在当前目录。",
  stages: [
    {
      title: "建立独立数学参考",
      rationale:
        "先决定怎样判断结果错了。将矩形、空 K、极端分数和常数行放在 CPU 上，即使机器没有 CUDA，也能走通第一层验证。",
      files: ["reference.hpp", "reference_test.cpp"],
      steps: [
        "实现 multiply 的两个输出循环以及一个 K 归约，先用纸算出 2×3 乘 3×2 的四项。",
        "给逐行 softmax、中心化 LayerNorm 与 RMSNorm 使用各自的参考公式。因果注意力参考先显式列出当前行的所有分数，再做归一化。",
        "运行主机检查。把乘法中的 B 访问式暂时改成错误的行距，观察矩形案例如何揭示布局错误，再还原。",
      ],
      command: "c++ -std=c++17 -O2 reference_test.cpp -o reference\n./reference",
      expect: "输出 PASS cpu reference，矩形结果为 [7,11,16,23]，K=0 时得到六个零。",
      debug:
        "若方阵通过而矩形失败，分别写出 A[r*K+q]、B[q*N+c] 和 C[r*N+c]。对照的是 FP32 存储、double 参考累加和返回值的有限性。",
      extension: "为 1×K 与 K×1 增加一组负数输入，检查它能否退化成点积。",
    },
    {
      title: "实现能检查错误与尾部的第一个 kernel",
      rationale:
        "分清主机所有者、设备指针、元素数和字节数，在只有一个输出坐标的情况下先练齐整个工程流程。",
      files: ["device.cuh", "hello-add.cu"],
      steps: [
        "从空文件实现 add，写下 threadIdx、blockIdx 与全局 i 的关系。",
        "在 main 创建 35 个输入，对照 device.cuh 的 RAII 分配与析构，补齐两次上传、一次启动、一次下载。",
        "运行后将命令行的 N 依次设为 1、32、33。用受支持的 Compute Sanitizer 检查尾部，再讨论下一次如何复用已分配的 Buffer。",
      ],
      command:
        "nvcc -O2 -std=c++17 -arch=sm_61 hello-add.cu -o hello-add\n./hello-add\n./hello-add 1\n./hello-add 32\n./hello-add 33",
      expect: "默认 N=35 的最后一项为 36；其余三次最后一项依次为 2、33、34。",
      debug:
        "编译阶段找不到 nvcc 应检查 Toolkit；no kernel image 需核对目标架构；启动组合错误在 cudaGetLastError 检查，异步执行错误可在同步或复制边界出现。",
      extension:
        "给元素操作换成 2*a+b，再更新主机参考，检查复制方向与索引仍然独立正确。",
    },
    {
      title: "把多线程更新变成可验证的集体计算",
      rationale:
        "先把同一行的贡献合并，再保留每个前缀，最后按数据值分发计数。通过三种有不同输出的操作辨别同步的作用。",
      files: [
        "patterns.cu",
        "ops.cuh",
        "check.cu",
        "device.cuh",
        "gemm.cuh",
        "reference.hpp",
      ],
      steps: [
        "对照 row_sum 的树形规约，手工推进线程 0…3 的部分和。",
        "在 patterns.cu 实现块内 inclusive scan、块和 scan、offset 修正，然后实现两个层级的直方图桶。",
        "运行 1、127、128、129、259 的输入。再运行行算子检查，比较 Softmax、LayerNorm、RMSNorm 与独立 CPU 公式。",
      ],
      command:
        "nvcc -O3 -std=c++17 -arch=sm_61 patterns.cu -o patterns\n./patterns\nnvcc -O3 -std=c++17 -lineinfo -arch=sm_61 check.cu -lcublas -o check\n./check rows",
      expect:
        "五个 scan/histogram 案例通过；259 项的最后前缀为 780。行归约、三种变换与因果注意力匹配独立参考。",
      debug:
        "若长度超过 128 才错，检查后续块用了前一块的累计和；若每次结果不稳定，检查共享数组的读写轮次与屏障。",
      extension:
        "保持同一组输入，改成所有值均进一个桶，测量全局原子和先做块内聚合两种实现。",
    },
    {
      title: "为同一 GEMM 编写六条 CUDA 路径",
      rationale:
        "让相同的输入输出和测试约束住每次变化，从一个线程的点积逐步增加数据复用和流水化。",
      files: ["gemm.cuh", "reference.hpp", "check.cu", "device.cuh", "ops.cuh"],
      steps: [
        "完成 strided 基线，再交换 x 和 y 的归属得到 contiguous。用 shared 版本在 K 轴上分块，保护输入和尾块。",
        "将一个线程的输出扩成 2×2，在满足 16 B 对齐和合法列范围时尝试 float4，最后预取另一块到双缓冲。",
        "使用 check.cu 的 cuBLAS 对照检查尺寸 19×21×23、整块 64³ 和六个教学 kernel 的 K=0 情况。",
      ],
      command:
        "nvcc -O3 -std=c++17 -lineinfo -arch=sm_61 check.cu -lcublas -o check\n./check gemm",
      expect: "三个形状分别报告 6、7、7 个通过版本，零 K 时不调用 cuBLAS。",
      debug:
        "奇数列出现错误时检查 float4 的指针对齐和剩余列数；仅在第二个 K tile 出错时检查两块共享缓冲的交换；对 cuBLAS 错误优先核对转置映射和领先维。",
      extension:
        "保持 block 的形状与搬运分工不动，只比较每线程累加器数量，观察能否重现 register 版本的增时。",
    },
    {
      title: "实测、反证并对照矩阵硬件",
      rationale:
        "一个源文件里同时存在朴素、向量化和流水化版本，允许使用完全相同的输入复算取舍。Tensor Core 改变了数值和硬件合同，单独验证。",
      files: [
        "check.cu",
        "observations.json",
        "replay.py",
        "wmma.cu",
        "device.cuh",
        "reference.hpp",
      ],
      steps: [
        "先用标准库 replay.py 核实原始记录所对应的源码，再以中位数复算有效吞吐。运行 ./check bench 产生自己的九轮交错样本。",
        "分别检查 grid 形状、寄存器、共享内存和 SASS 中宽加载。用 nsys 加 ncu 探查新设备，保留无 profiler 的基线。",
        "在支持 Tensor Core 的设备用匹配的 -arch 编译 WMMA。完整 warp 发出单个 16³ tile，按同一组可准确表示的 FP16 输入检查所有结果。",
      ],
      command:
        "python3 replay.py\n./check bench > my-gemm.log\ncuobjdump --dump-resource-usage ./check | c++filt\ncuobjdump --dump-sass ./check | c++filt > gemm.sass\n# 以下以支持 sm_70 的设备和工具链为例\nnvcc -O3 -std=c++17 -arch=sm_70 wmma.cu -o wmma\n./wmma",
      expect:
        "已有记录中 shared 约 0.03495 ms，register 约 0.03898 ms；新设备上数值可不同。WMMA 对支持的设备检查 256 项，TITAN Xp 不执行该算术路径。",
      debug:
        "编译出来的 sm_70 程序不能证明 Tensor Core 已实跑。观察吞吐异常时，先把 event 总时间除以 10，再用 2MNK 计算有效 FLOP；核对 cuBLAS 数学模式。",
      extension:
        "让 K 缩短到只有一个 16 列 tile，验证双缓冲是否仍有可隐藏的下一块加载。",
    },
    {
      title: "加入专家分组、因果注意力和可重放的流",
      rationale: "把连续矩阵、变长行、数值归一化和异步完成条件放回同一项训练图。",
      files: [
        "ops.cuh",
        "check.cu",
        "timeline.cu",
        "device.cuh",
        "gemm.cuh",
        "reference.hpp",
      ],
      steps: [
        "从 [3,0,1] 生成前缀边界，给三个专家分别应用各自的 [K,N] 权重，再将完整输出与 CPU 分片 GEMM 对照。",
        "检查 attention 如何在每个查询行使用合法的 K/V 并缩放原分子与质量。",
        "在独立示例里捕获两个加一 kernel，以事件连接 H2D、计算和 D2H，保证两条非阻塞流重放时的输入仍然有效。",
      ],
      command:
        "./check grouped\n./check rows\nnvcc -O3 -std=c++17 -arch=sm_61 timeline.cu -o timeline\n./timeline",
      expect: "空专家不会生成多余的行；三次图重放逐元素得到对应输入加 2。",
      debug:
        "专家偏移需要以行计量；用 token 数代替 top-k 分配行数会破坏返回位置。若流示例偶发错，检查事件等待与主机缓冲的改写时机。",
      extension:
        "对 [16,16,0,0] 与 [31,1,0,0] 计算所需 16 行 tile，再测同一总量下的分组延迟。",
    },
    {
      title: "让 PyTorch 在自己的 stream 上调用算子",
      rationale: "一个可运行的 CUDA kernel 还需要明确框架边界，才能安全接入张量程序。",
      files: ["extension.cu", "extension_test.py", "gemm.cuh"],
      steps: [
        "准备有 CUDA 支持的 PyTorch、与之兼容的 Toolkit、主机编译器及 Ninja。先用 torch.cuda.is_available() 和 nvcc --version 检查。",
        "读取 extension.cu 的 dtype、shape、连续性、同设备和索引约束；在输入设备的当前流上分配输出、发起计算。",
        "运行扩展测试，在非默认流中比较自定义前向与 torch.mm。修改为非连续或需要梯度的输入，确认目前的前向接口清楚拒绝。",
      ],
      command: "python3 extension_test.py",
      expect:
        "满足环境和合同后应输出 PASS torch forward-only extension，并对四种形状逐项比较。当前公开硬件记录未覆盖该扩展。",
      debug:
        "若编译失败，先对齐编译器和 torch.version.cuda。若默认流通过、用户流偶发失败，检查设置输入设备及 getCurrentCUDAStream 的位置。",
      extension:
        "增加 autograd 包装并用 double 参考或有限差分验证 dA、dB；实作前先约定不同 dtype 和非连续梯度的处理。",
    },
  ],
  files: [
    "README.md",
    "device.cuh",
    "hello-add.cu",
    "reference.hpp",
    "reference_test.cpp",
    "gemm.cuh",
    "ops.cuh",
    "patterns.cu",
    "timeline.cu",
    "check.cu",
    "wmma.cu",
    "extension.cu",
    "extension_test.py",
    "observations.json",
    "replay.py",
  ],
  verification:
    "主机 C++17 数学参考与离线摘要重算已运行。TITAN Xp、CUDA 11.1.105 上实际编译并核验了向量加、归约、扫描、直方图、六种教学 GEMM、cuBLAS、Softmax、LayerNorm、RMSNorm、因果注意力、分组 GEMM 及 CUDA Graph 重放。WMMA 已编译为 sm_70；设备执行仍需具备 Tensor Core 的目标。框架扩展示例尚未在兼容的 CUDA PyTorch 环境执行。",
  sources: [gpuGuide, best, cublasSource, cutlass],
};
