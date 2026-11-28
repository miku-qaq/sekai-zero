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
        "先确定在哪台机器上写、编译和运行",
        [
          "以下命令在一台已经能使用 NVIDIA GPU 的 Linux 机器上执行。用 Mac 连接服务器时，先在 Mac 的终端登录分配给你的服务器，再输入下面几行。第一行列出物理卡序号、名称和计算能力；第二行显示本机 PATH 中的 CUDA 编译器版本，第三行列出该编译器支持的机器码目标。GPU 算力 6.1 对应 sm_61，8.6 对应 sm_86。在多卡作业中，程序沿用当前可见的默认设备。算力取自作业实际分配的那张 GPU。nvidia-smi 页首的 CUDA Version 描述驱动支持的 CUDA 版本，编译器的实际版本读 nvcc --version。",
          "示例机器的输出是 NVIDIA TITAN Xp、6.1，nvcc 属于 CUDA 11.1，目标列表中有 sm_61。如果 nvidia-smi 找不到 GPU，先确认自己已进入 GPU 节点、容器能看见已分配的设备。若能看到卡但提示 nvcc: command not found，在使用环境模块的集群运行 module avail cuda，从返回列表中选一个模块。例如确有 cuda/12.6 时，运行 module load cuda/12.6，再运行 nvcc --version。已安装 Toolkit 的其他主机应检查其 bin 目录是否在 PATH 中。若编译器列出的目标不含该卡，需要选择支持这张卡的 Toolkit。",
          "最后两行建立工作目录并进入其中。在目录里用编辑器新建 first-add.cu，把后面连续三段 C++ 代码依次写进同一个文件，即可亲手走完本章。也可以下载章末的同名完整文件进行比对。若目前只有 Mac 或 CPU 环境，可先做下一节纸笔练习和本章的坐标实验，待有 NVIDIA 设备时再验证编译与运行。",
        ],
        {
          code: {
            language: "Linux 终端",
            source:
              "nvidia-smi --query-gpu=index,name,compute_cap --format=csv,noheader\nnvcc --version\nnvcc --list-gpu-code\nmkdir -p ~/cuda-first\ncd ~/cuda-first",
          },
        },
      ),
      s(
        "从 CPU 循环拿走循环变量，谁告诉每个线程要算什么",
        [
          "普通循环从 i=0 开始，取 a[i] 和 b[i] 的值相加，写回 c[i]，然后让 i 增加 1。对本章的小输入，a[i] 等于 i，b 每一项都等于 2。选 35 项是为了让长度跨过一个 32 线程块。预期首项为 2，末项为 36。每次迭代写入不同地址，所以 GPU 可以把一次迭代交给一个线程。",
          "启动时主机要指定 grid 中的 block 数和每块的线程数。同一个 block 中的 threadIdx.x 从 0 开始，换块后又从 0 开始。若只用 threadIdx.x 做下标，第二块会重写第一块的开头。把本块前面已有的线程数 blockIdx.x×blockDim.x 加上去，就得到唯一的 i。下表沿最后一个有效线程再向前走一步。",
        ],
        {
          table: {
            headings: [
              "blockIdx.x",
              "threadIdx.x",
              "算出的 i",
              "本线程在这次启动中做什么",
            ],
            rows: [
              ["0", "31", "0×32+31=31", "写 c[31]=33"],
              ["1", "0", "1×32+0=32", "写 c[32]=34"],
              ["1", "2", "1×32+2=34", "写 c[34]=36"],
              ["1", "3", "1×32+3=35", "35<35 为假，跳过两次读与一次写"],
            ],
          },
        },
      ),
      s(
        "文件第一段：写给一个线程的函数",
        [
          "下面三段依次粘贴即可编译。头文件声明 Runtime 接口以及打印和退出函数。check 在主机检查一次 CUDA 调用，成功就返回，失败就打印出错的步骤与驱动给出的原因，然后退出。",
          "add 前的 __global__ 告诉编译器要生成一段可由主机启动的设备代码。三个指针是传给线程的地址值，const 表示前两个输入在这里仅读取。函数里没有 for 循环：每个线程执行自己的这一份代码，各自算 i，然后由 i<n 决定是否读写。这里不需要等待其他线程，因为每个被写入的 c[i] 恰有一个拥有者。",
        ],
        {
          code: {
            language: "CUDA C++ · first-add.cu（1/3）",
            source:
              '#include <cuda_runtime.h>\n#include <cstdio>\n#include <cstdlib>\n\nvoid check(cudaError_t status, const char* step) {\n    if (status != cudaSuccess) {\n        std::fprintf(stderr, "%s: %s\\n", step, cudaGetErrorString(status));\n        std::exit(EXIT_FAILURE);\n    }\n}\n\n__global__ void add(const float* a, const float* b, float* c, int n) {\n    int i = blockIdx.x * blockDim.x + threadIdx.x;\n    if (i < n) c[i] = a[i] + b[i];\n}',
          },
        },
      ),
      s(
        "文件第二段：主机准备数据，并把每一个字节交给正确的一侧",
        [
          "main 运行在 CPU。a、b、c 是三个普通主机数组。da、db、dc 则是主机保存的三个指针变量，初值为空。cudaMalloc 的输出参数 &da 指向变量 da 自身；分配成功时 Runtime 会把设备地址写进去。比如 da 保存一段设备存储的地址，但 &da 标记的是主机上那一格用来装地址的地方。下一章会用地址表拆开这一层。",
          "在这个 n>0 的程序里，整数除法丢弃余数。35 项先保留一项，再把其余 34 项按 32 个一块取整，1+(35−1)/32=2，正好是向上取整。每份 FP32 数组长 35×4=140 字节。cudaMemcpy 把目的地址写在前、源地址写在后，上传方向是 HostToDevice。输出先清零；因为本例所有正确结果均大于零，漏算的下标会留下可识别的错误。",
        ],
        {
          code: {
            language: "CUDA C++ · first-add.cu（2/3）",
            source:
              'int main() {\n    constexpr int n = 35;\n    constexpr int threads = 32;\n    const int blocks = 1 + (n - 1) / threads;\n    float a[n], b[n], c[n];\n    for (int i = 0; i < n; ++i) {\n        a[i] = i;\n        b[i] = 2;\n    }\n\n    float *da = nullptr, *db = nullptr, *dc = nullptr;\n    const size_t bytes = n * sizeof(float);\n    check(cudaMalloc(&da, bytes), "allocate a");\n    check(cudaMalloc(&db, bytes), "allocate b");\n    check(cudaMalloc(&dc, bytes), "allocate c");\n    check(cudaMemcpy(da, a, bytes, cudaMemcpyHostToDevice), "upload a");\n    check(cudaMemcpy(db, b, bytes, cudaMemcpyHostToDevice), "upload b");\n    check(cudaMemset(dc, 0, bytes), "clear c");',
          },
        },
      ),
      s(
        "文件第三段：启动、等待、下载，最后用 CPU 判定对错",
        [
          "add<<<blocks, threads>>>(...) 中，三对尖括号配置工作规模，随后的圆括号传入三条设备地址与元素个数。此处 GPU 得到 2 块、每块 32 个线程。执行哪一块在先由硬件决定，算法只依赖每个 i 的唯一性。",
          "主机从启动语句返回时，设备可能还在执行。先检查 cudaGetLastError，再用 cudaDeviceSynchronize 等待此次工作结束并检查执行错误，这样报错会带上 launch 或 execute。之后 cudaMemcpy 把 dc 的字节写回主机数组 c，四个动作的终点各不相同。显式同步便于第一次调试。后续同流、阻塞式回拷本身也有完成边界，分析性能时再考虑减少多余等待。",
          "下载结束后，CPU 手里的 c 独立于设备分配，所以这里可以先释放设备空间，再逐项用主机输入重算答案。只看最后一个数可能漏掉前面某个坏值；程序首个不符就报告 i、实际值与预期值。这组小整数加法能被 FP32 精确表示。到了 GEMM，累加顺序与舍入会要求重新设计误差判断。",
        ],
        {
          code: {
            language: "CUDA C++ · first-add.cu（3/3）",
            source:
              '    add<<<blocks, threads>>>(da, db, dc, n);\n    check(cudaGetLastError(), "launch");\n    check(cudaDeviceSynchronize(), "execute");\n    check(cudaMemcpy(c, dc, bytes, cudaMemcpyDeviceToHost), "download c");\n    check(cudaFree(dc), "free c");\n    check(cudaFree(db), "free b");\n    check(cudaFree(da), "free a");\n\n    for (int i = 0; i < n; ++i) {\n        const float expected = a[i] + b[i];\n        if (c[i] != expected) {\n            std::fprintf(stderr, "FAIL i=%d got=%g expected=%g\\n", i, c[i], expected);\n            return EXIT_FAILURE;\n        }\n    }\n    std::printf("PASS n=%d blocks=%d threads=%d c[0]=%g c[%d]=%g\\n",\n                n, blocks, threads, c[0], n - 1, c[n - 1]);\n}',
          },
        },
      ),
      s(
        "编译一次，确认自己运行的正是刚才写下的程序",
        [
          "在 first-add.cu 所在目录执行以下命令。示例的 sm_61 取自第一节，替换成你刚核实的架构。-O2 选择优化级别，-std=c++17 指定 C++ 语言模式，-o 指定产生的可执行文件。&& 只在编译成功时启动新程序，避免编译失败后误跑旧文件。默认输入的完整输出见第二行注释。",
          "如果遇到 Unsupported gpu architecture，先核对目标与 nvcc 的列表；no kernel image is available 则检查运行时选中的 GPU 是否能执行编译出的机器码。allocate a 报错从设备可见性、驱动和可用内存查起。launch 后跟 invalid configuration argument 时先查块数与每块线程数。若程序报告 FAIL，先把下标代回索引式、复制方向和长度，不要从调度器寻找原因。",
        ],
        {
          code: {
            language: "Linux 终端",
            source:
              "nvcc -O2 -std=c++17 -arch=sm_61 first-add.cu -o first-add && ./first-add\n# PASS n=35 blocks=2 threads=32 c[0]=2 c[34]=36",
          },
        },
      ),
      s(
        "故意漏掉一个元素，再换一个自己能验算的算子",
        [
          "保留 first-add.cu，把它复制为 tail-test.cu。在副本中将 n 改成 33，先按原式编译，确认 2 块覆盖全部输入。再把 blocks 那行改为 const int blocks = n / threads;，重新编译运行。33/32 只有 1 块，编号 0…31 都正确，c[32] 保留清零值。程序会报告 FAIL i=32 got=0 expected=34。如果此时将 n 改为 1，块数变成零，程序会在 launch 报错。恢复向上取整，分别以 n=1、32、33 重新编译，应得到 1、1、2 块与末项 2、33、34。",
          "最后在另一份副本里把 kernel 的任务改成 c[i]=2*a[i]+b[i]，先保留原 CPU 参考，会看到 i=1 时新结果 4 与旧期望 3 不符。独立推导第 34 项应为 70，再更新主机参考表达式并重跑。现在可以打开工程版 hello-add.cu，可以看到它把同样的分配和释放收进 Buffer，允许通过 ./hello-add 33 改变输入大小。查不明白某行时，将它对应到这里的原始 Runtime 操作。",
        ],
        {
          code: {
            language: "Linux 终端 · 编辑副本后重新构建",
            source:
              "cp first-add.cu tail-test.cu\n# 在编辑器保存上述一项改动，再执行下一行。\nnvcc -O2 -std=c++17 -arch=sm_61 tail-test.cu -o tail-test && ./tail-test",
          },
        },
      ),
    ],
    summary:
      "一个可检验的程序包含主机输入、设备分配、索引映射、启动、完成边界和可复算输出。",
    exercise: {
      question: "N=65 且每块 32 线程，总共有多少线程启动，哪些实际写入？",
      answer:
        "向上取整得到 3 块，启动 96 个线程。前 65 个写输出，最后一块只有 threadIdx.x=0 写下标 64。",
    },
    task: "从空文件写成 first-add.cu，运行 35、1、32、33 四个长度。提交三样东西：N=33 的最后两项是谁写的、错误块数留下的首个坏下标、修正后每个长度的通过输出。再对照可接收命令行长度的工程版解释它封装了哪些步骤。",
    lessons: ["cuda-model", "grid-stride-add", "environment", "cuda-fatbinary"],
    sources: [
      gpuGuide,
      compiler,
      runtime,
      source(
        "NVIDIA · nvidia-smi 的 GPU 查询",
        "https://docs.nvidia.com/deploy/nvidia-smi/index.html",
      ),
    ],
    links: [
      source(
        "下载不依赖项目头文件的完整首课 · first-add.cu",
        "/infra-textbook/first-add.cu",
      ),
      source(
        "只有 CPU 时先运行 35 项的分工模型",
        "/infra/books/gpu/parallel-work/#section-2",
      ),
      file("hello-add.cu"),
      file("device.cuh"),
      simulation("cuda-model", "检查尾块中的活动线程"),
    ],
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
          "沿用首章的 check 检查返回值；下面用 void* 明示 C 接口的意图。分配成功后 raw 得到设备地址；把它转换成 float* 决定后面指针算术的元素长度。cudaMalloc 不会自动填入 a、b 的数值。程序仍要复制输入、完成计算、选择正确复制方向并且只释放一次。",
        ],
        {
          code: {
            language: "cpp",
            source:
              'void* raw = nullptr;\ncheck(cudaMalloc(&raw, 35 * sizeof(float)), "allocate");\nfloat* d_data = static_cast<float*>(raw);\ncheck(cudaMemcpy(d_data, host.data(), 35 * sizeof(float),\n                    cudaMemcpyHostToDevice), "upload");\n// 让设备的工作完成后归还这段分配。\ncheck(cudaFree(d_data), "free");',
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
      s(
        "把一维 add 改成第一个二维 kernel",
        [
          "先只做直接转置。元素总量仍是 15 个 float，占 60 字节。GPU 仍接到首地址和形状；它不会凭指针类型自动得知一行有几列。我们约定 x 沿列、y 沿行，因此源的线性下标为 row×cols+col，写入转置目的地时逻辑行变成 col，目的地每行有 rows 个数。",
          "主机用 dim3 block(4,2) 指定每块横向四个线程、纵向两个线程。grid 的 x 是 cols/4 向上取整，y 是 rows/2 向上取整。这里 dim3 的两个分量是数量，blockIdx 的两个分量才是从零起的坐标。若使用方阵，两套行距的值相同，手误很容易被掩盖，因此第一次要用 3×5。下载 first-transpose.cu 可看到完整 main 与逐项检查。",
        ],
        {
          code: {
            language: "CUDA C++ · first-transpose.cu 中的完整 kernel",
            source:
              "__global__ void transpose(const float* input, float* output, int rows, int cols) {\n    int col = blockIdx.x * blockDim.x + threadIdx.x;\n    int row = blockIdx.y * blockDim.y + threadIdx.y;\n    if (row < rows && col < cols)\n        output[col * rows + row] = input[row * cols + col];\n}",
          },
        },
      ),
      s(
        "在 3×5 的两条短边分别寻找最后一个合法线程",
        [
          "一共启动 2×2 块，每块 4×2 线程，总计 32 个线程。如只检查 row×cols+col<15，row=0、col=5 会得到 5，错误地通过判断、混入下一行。每个维度都应独立对照自己的边界。",
          "在同一 GPU 工作目录执行 nvcc -O2 -std=c++17 -arch=sm_61 first-transpose.cu -o first-transpose && ./first-transpose，目标架构沿用首章。五行输出依次为 [0,10,20]、[1,11,21]、[2,12,22]、[3,13,23]、[4,14,24]，最后一行为 PASS 3x5 -> 5x3 grid=(2,2) block=(4,2)。把写地址暂改为 row*cols+col，两边仍在合法内存内，程序会指出 B[0,1] 实得 1、应为 10。这个错误只能靠数学参考查出。",
        ],
        {
          table: {
            headings: ["block (x,y)", "thread (x,y)", "源坐标 (row,col)", "它的工作"],
            rows: [
              ["(0,1)", "(1,0)", "(2,1)", "源偏移 11 的 21 写入目的偏移 5"],
              ["(1,1)", "(0,0)", "(2,4)", "源偏移 14 的 24 写入目的偏移 14"],
              ["(1,0)", "(1,0)", "(0,5)", "col 越界，不读写"],
              ["(0,1)", "(1,1)", "(3,1)", "row 越界，不读写"],
            ],
          },
        },
      ),
      s("共享内存把一次跨步写拆成两次局部操作", [
        "令各 lane 把一个方块连续读入 shared tile。全块同步之后，交换块坐标与块内行列，从 tile 的另一方向取值，使目的矩阵的写也沿紧邻的地址。矩形矩阵的最后一块可能只有几列，读和写应分别以其所属坐标检查界限。",
        "若 tile 行距恰为 32 个 FP32，按列读取可能让不同字集中在同一 shared bank。把数组声明成 tile[32][33] 时，分配稍大，逻辑 tile 仍然是 32×32。这个改动解决的是共享读取阶段，同步和全局地址的边界判断仍要保留。",
      ]),
      s(
        "在一块 2×2 的共享数组里，谁给谁留了一个数",
        [
          "复制 first-transpose.cu 为 tile-test.cu。用下面这个函数替换直接转置的整个 kernel，同时把 main 中的块尺寸改成 dim3 block(2, 2)，保留原来两维向上取整的 grid 公式、输入与 CPU 判题。__shared__ 数组在每个 block 内各有一份，块内四个线程共享。程序用局部坐标 (tx,ty) 说明谁先写它、谁稍后读它。",
          "在左上完整块，输入两行为 [0,1]、[10,11]。线程 (0,1) 把 10 写入 tile[1][0]。屏障后线程 (1,0) 从 tile[1][0] 取到 10，写入 B 的第 0 行第 1 列。这个值跨越了两个线程，直接转置里读取和写出同一个值的是同一个线程。若拿掉屏障，一个消费者就可能先于生产者读到未准备好的位置。右下角的块也让全部线程到达屏障；每个线程在输入范围外时写入零，输出范围外时跳过最终存储。",
          "以相同 flags 编译 tile-test.cu 并运行，五行数值应保持相同，启动配置改为 grid=(3,2) block=(2,2)。这个极小例只检查交接和边界。后续 GEMM 也会由一批线程填满 tile，再由其他线程读取不同坐标；它要沿 K 反复覆盖同一块共享数组，所以下一次写入之前还要再会合一次。",
        ],
        {
          code: {
            language: "CUDA C++ · tile-test.cu 的替换函数，块尺寸必须为 2×2",
            source:
              "__global__ void transpose(const float* input, float* output, int rows, int cols) {\n    __shared__ float tile[2][2];\n    int tx = threadIdx.x, ty = threadIdx.y;\n    int row = 2 * blockIdx.y + ty, col = 2 * blockIdx.x + tx;\n    tile[ty][tx] = (row < rows && col < cols) ? input[row * cols + col] : 0.f;\n    __syncthreads();\n\n    int outRow = 2 * blockIdx.x + ty, outCol = 2 * blockIdx.y + tx;\n    if (outRow < cols && outCol < rows)\n        output[outRow * rows + outCol] = tile[tx][ty];\n}",
          },
        },
      ),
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
    task: "独立在纸上画 3×5 的输入和 5×3 的输出，再完成两个版本。提交 B[1,2] 的源与目的下标、负责读写的线程，以及修改块尺寸后的输出。最后打开配套矩形转置实验，对照大 tile 怎样让每个线程处理多行。",
    lessons: ["shared-transpose", "memory-access", "grid-stride-add", "cuda-memory"],
    sources: [best, gpuGuide],
    links: [
      source(
        "下载 3×5 二维入门程序 · first-transpose.cu",
        "/infra-textbook/first-transpose.cu",
      ),
      source("下载带计时和行距对照的大矩形转置实验", "/infra-labs/memory-access.cu"),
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
