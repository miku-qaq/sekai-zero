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
      title: "在自己的文件里从点积优化到分块 GEMM",
      rationale:
        "先证明每个线程写到了正确的位置，再依次改变访存方向、跨线程复用、每线程输出数。四个阶段都编译进同一个判题程序，可以只测试和计时刚写完的阶段。",
      files: [
        "gemm-workshop.py",
        "workshop-check.cu",
        "workshop-answer.cuh",
        "workshop-results.json",
        "device.cuh",
        "gemm.cuh",
      ],
      steps: [
        "解压并在工程根目录执行 start，打开生成的 my-gemm/student.py。对于 A[2,3]、B[3,2]，求 C[1,0] 的 q=2 项会读取 A 的下标 5、B 的下标 4，写回 C 的下标 2。用这个例子补 offsets，再补 owner。运行 cpu 判题，观察 N=32 时同一 warp 写 C 触及的 16 与 4 个 32 B 区段。",
        "进入 my-gemm。student.cuh 中 TODO 1 对应 CPU 的 owner，TODO 2 是一个输出的累加。先完成 strided，再改 x 方向的线程负责相邻列。每改动一次就重新编译；目标文件只用 CUDA Runtime。先执行 strided 的独立检查和计时，写好第二版后再把 contiguous 加入同一次对照。",
        "TODO 3 中每个 16×16 块分批载入两片共享内存，用两个屏障划分写入、消费和下一次覆盖。TODO 4 中 8×8 个线程仍需填满两片 16×16 的输入，所以一个线程在每片搬四个位置，最后写相邻的 2×2 个 C。逐阶段先让全部矩形通过，才运行 bench 检验速度。要单独查看一份可运行答案，可从工程根目录用 start answer --solution 保留一份并排对照。",
        "在工程根目录运行 python3 gemm-workshop.py replay 可从两种 K 对应的 72 个原始样本复算四个实现，逐个比较中位数与范围。最后打开 gemm.cuh，与自己写的 register 核比较装入位置，继续阅读向量加载、双缓冲与 cuBLAS 对照。下一阶段的七路径原始记录对应 check.cu。",
      ],
      command:
        "python3 gemm-workshop.py start my-gemm\n# 填 my-gemm/student.py，两个函数对照正文\npython3 gemm-workshop.py cpu my-gemm\ncd my-gemm\n# 每次修改 student.cuh 后重跑下面的 nvcc 命令，按自己的 GPU 调整架构\nnvcc -O3 -std=c++17 -lineinfo -arch=sm_61 workshop-check.cu -o gemm-grade\n./gemm-grade strided\n./gemm-grade bench 256 256 256 strided\n./gemm-grade contiguous\n./gemm-grade bench 256 256 256 strided contiguous\n./gemm-grade shared\n./gemm-grade register\n./gemm-grade bench 256 256 256",
      expect:
        "空白的工作区第一次会提示填写函数。完成 CPU 两个函数后，四组带符号参考值全部匹配。GPU 每个阶段检查七种形状；输出行给出 M、N、K、写入元素数及 128 个守卫位置。bench 只为选择的、已通过对照的版本打印逐轮 SAMPLE 和最终 MEDIAN。",
      debug:
        "owner 报错时看第一个不匹配的块号与线程号；C 是 nan 时先查漏写。K=0 的每一项应写成零。整块通过而矩形错误时，把 M、N、K 的边界分别写在左块、右块与输出旁。守卫改变说明写到了 C 的两端以外，若错误越过守卫则需用 Compute Sanitizer 定位。",
      extension:
        "先预测 256×256 输出在 K 从 256 缩短到 16 后哪种复用仍存在，再单独执行 bench 256 256 16。保留两个配置全部原始样本，比较相同时钟与输入合同下的中位数，记录一项会推翻解释的观察。",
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
    "gemm-workshop.py",
    "workshop-check.cu",
    "workshop-answer.cuh",
    "workshop-results.json",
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
    "GEMM 自写工作坊已从新建目录在 CPU 跑通下标与乘积对照，在 TITAN Xp 上通过四版各七种形状、两端守卫与两组 K 的成组计时。错 B 下标、漏掉 K 尾部、越界写和整数累加四个有意制造的设备错误均触发判题失败。主机 C++17 数学参考与离线摘要重算已运行。TITAN Xp、CUDA 11.1.105 上实际编译并核验了向量加、归约、扫描、直方图、六种教学 GEMM、cuBLAS、Softmax、LayerNorm、RMSNorm、因果注意力、分组 GEMM 及 CUDA Graph 重放。WMMA 已编译为 sm_70；设备执行仍需具备 Tensor Core 的目标。框架扩展示例尚未在兼容的 CUDA PyTorch 环境执行。",
  sources: [gpuGuide, best, cublasSource, cutlass],
};
