import { modelBridge } from "./model-bridge.ts";
import type { Book } from "./types.ts";

const pointer = {
  title: "C++ 标准草案 · 指针的取值与对象",
  url: "https://eel.is/c++draft/basic.compound",
};
const life = {
  title: "C++ 标准草案 · 对象寿命",
  url: "https://eel.is/c++draft/basic.life",
};
const gcc = {
  title: "GCC · 源文件、编译阶段与输出文件",
  url: "https://gcc.gnu.org/onlinedocs/gcc/Overall-Options.html",
};
const storage = {
  title: "下载本书的 C++17 实验 systems-lab.cpp",
  url: "/infra-textbook/systems-lab.cpp",
};
const tensor = {
  title: "PyTorch · 张量视图与连续性",
  url: "https://docs.pytorch.org/docs/stable/tensor_view.html",
};

export const systemsBook: Book = {
  id: "systems",
  title: "C/C++ 与计算机系统基础",
  domain: "计算机系统",
  project: "operators",
  intro:
    "同一组数字会经过源文件、进程、主机内存和设备。先在一份两行三列的矩阵上区分值、位置与寿命，再把它交给另一个函数。后面写 cudaMalloc、读张量 stride 和调试跨设备地址时，会反复用到这三件事。",
  outcome:
    "能从空目录编译一个程序，亲手计算一个元素的地址，解释借用指针何时失效，并用正例、尾部与越界反例确认程序的行为。",
  parts: [
    {
      title: "从源文件进入进程",
      chapters: [
        {
          id: "first-program",
          title: "把一个表达式变成正在运行的程序",
          lead: "先让机器把 20 和 22 相加。要把屏幕上的一行文字变成 CPU 执行的指令，中间会产生可以保存和检查的文件。这个过程也是以后理解 CUDA 主机与设备分别编译的起点。",
          concepts: ["值与类型", "编译", "链接", "进程", "返回码"],
          lessons: ["environment", "cuda-fatbinary"],
          sources: [gcc],
          links: [storage],
          sections: [
            {
              title: "建立只做一件事的程序",
              paragraphs: [
                "新建目录，将下面这段程序保存为 sum.cpp。main 是这个独立程序的入口。int 指定变量存有整数，表达式 a+b 先读取两个值，结果交给输出流。换行结束一条输出记录，return 的值交给启动它的环境。",
                "在该目录打开终端运行 c++ -std=c++17 -O0 -g sum.cpp -o sum，然后运行 ./sum。第一条生成新文件 sum；第二条请求操作系统启动进程。Windows 的 MSVC 开发者终端可用 cl /EHsc /std:c++17 sum.cpp，然后运行 .\\sum.exe。",
              ],
              code: {
                language: "cpp",
                source:
                  '#include <iostream>\nint main() {\n    int a = 20, b = 22;\n    std::cout << a + b << "\\n";\n    return 0;\n}',
              },
            },
            {
              title: "拆开构建过程，定位是哪一步失败",
              paragraphs: [
                "头文件提供可见的声明。编译器把翻译单元变成目标文件，其中还可能保留未解决的符号；链接器把目标与库组织成可执行文件。加载后，代码、可写数据和本次调用的活动状态才能一起工作。若只编译不链接，磁盘上已有机器码也还没有形成这个程序的完整入口。",
                "把常量 22 改成 23，仅重新运行旧 sum 仍会看到 42。保存、重新编译、再执行，观察 43。把一次运行的确切二进制、输入与输出绑在一起，能防止以后拿另一份 CUDA kernel 的基准解释自己的改动。",
              ],
              table: {
                headings: ["终端命令", "产生的对象", "怎样检查"],
                rows: [
                  [
                    "c++ -std=c++17 -c sum.cpp -o sum.o",
                    "可重定位目标文件",
                    "存在 sum.o",
                  ],
                  ["c++ sum.o -o sum", "链接后的程序", "存在 sum"],
                  ["./sum", "一个进程的本次运行", "标准输出 42，退出码 0"],
                ],
              },
            },
            {
              title: "重复同一个操作时，怎样选中下一个数",
              paragraphs: [
                "在 sum.cpp 的副本中保存下方程序。三个 int 按顺序组成数组 a。a[0] 取第一个值 2，a[2] 取最后一个值 5。数组长度是 3，最后一个合法下标是 2。之后给 GPU 的多个线程分配工作，也要先约定每个人负责哪个下标。",
                "for 括号中的三部分各做一件事。int i=0 只执行一次，每次进入循环体前检查 i<3，执行完一次后 ++i 把下标增加 1。i 依次是 0、1、2，total 依次是 2、5、10。i 等于 3 时退出。把 3 写成 4 会读取数组边界外的地址，运行一次碰巧有输出也不能据此判对。",
                "add 把一次加法单独命名。调用 add(total,a[i]) 时会把两个整数值交给形参 left、right，return 把结果值送回调用处。下一章将让函数改变调用者的变量，届时要把变量的位置传进去。",
              ],
              code: {
                language: "cpp",
                source:
                  "#include <iostream>\nint add(int left, int right) { return left + right; }\nint main() {\n    int a[] = {2, 3, 5};\n    int total = 0;\n    for (int i = 0; i < 3; ++i) {\n        total = add(total, a[i]);\n    }\n    std::cout << total << '\\n';\n    return 0;\n}",
              },
            },
          ],
          summary:
            "源码、可执行文件和运行中的进程有不同寿命。调试首先要确认你启动的是刚构建的那个文件。下一章给程序加入有地址的对象。",
          exercise: {
            question:
              "sum.cpp 改为 43 后只执行 c++ -c sum.cpp，为什么 ./sum 可能仍输出 42？",
            answer:
              "更新的是目标文件。原来的可执行文件尚未重新链接，启动的仍是旧内容。",
          },
          task: "先故意把 main 拼错再链接，记录错误出现在哪条命令。修好后让一条命令检查输出为 42，再改一个操作数确认检查会失败。",
        },
        {
          id: "address-and-owner",
          title: "一个整数、保存地址的变量与接收地址的函数",
          lead: "一行求和只需要值。现在让一个函数替调用者选中一个元素，调用者随后修改它。复制一个值、复制一个地址和更改保存地址的变量会产生三种不同结果。",
          concepts: ["对象", "指针", "解引用", "二级指针", "RAII", "虚拟地址"],
          lessons: ["pointers", "cuda-memory"],
          sources: [pointer, life],
          links: [storage, { title: "推演指针的读写", url: "/infra/labs/pointers/" }],
          sections: [
            {
              title: "给每个箭头写上被修改的对象",
              paragraphs: [
                "设 int x=20；int* p=&x。x 是存放整数的对象，p 也是对象，它保存的值可以指向 x。&x 取得 x 的地址，*p 在指针有效时指代 x。所以 *p=22 会改 x；p=nullptr 只改 p，自此它不再指向 x。指针占几个字节取决于目标平台，不决定它所指元素的大小。",
                "若函数收 int* q，q 起初复制 p 的地址值。写 *q 可以改变 x；给 q 自己赋新地址不会改调用者的 p。为了让函数改 p，需要把 p 的地址交给函数。C++ 也可以用引用表达同类接口；先弄懂二级指针，下一册的内存分配接口就有了含义。",
              ],
              code: {
                language: "cpp",
                source:
                  "void point_to(int** out, int* target) { *out = target; }\nint x=20, y=22;\nint* p=&x;\npoint_to(&p, &y);\n*p=23; // x=20, y=23",
              },
            },
            {
              title: "地址有效还需要一个存活的对象",
              paragraphs: [
                "假设 x、y 的示意地址是 100、104，p 自身在 200。函数接到 out=200 与 target=104，写入的是位置 200；随后 *p=23 写入 104。数字只用来画图，真实进程的虚拟地址由执行环境决定。虚拟地址是进程使用的名字，硬件和操作系统的映射决定可访问的页与权限。",
                "从函数返回一个指向它的普通局部变量的指针，会留下失效的借用。用 std::vector 管理一片元素时，拥有者负责释放内存；向量扩容重新分配也会使指向旧存储的指针失效。实际实验先分配好存储，再构造视图，且在使用视图期间保持拥有者存活、容量不变。",
              ],
              table: {
                headings: ["操作", "p 的值", "x", "y"],
                rows: [
                  ["p=&x", "100", "20", "22"],
                  ["point_to(&p,&y)", "104", "20", "22"],
                  ["*p=23", "104", "20", "23"],
                ],
              },
            },
          ],
          summary:
            "参数传值复制的是参数的值。让函数更新调用者手上的地址，需要建立到那个地址变量的访问路径；再用它访问元素，还要检查寿命与边界。",
          exercise: {
            question: "若 point_to 的函数体改为 out=&target，返回后写 *p=23 会改变谁？",
            answer:
              "out 是一个局部参数。执行 out=&target 只改变 out 自己保存的地址，没有向调用者的指针变量写入新值。调用者的 p 仍指向 x，所以 x 变成 23。",
          },
          task: "在 sum.cpp 里加入上面的函数，分别打印 x、y 和 (p==&y)。将正确与错误的函数体各编译一次，比较输出。",
        },
      ],
    },
    {
      title: "从存储走到张量",
      chapters: [
        {
          id: "layout",
          title: "数组、矩阵与张量视图共用一份存储",
          lead: "指针把我们带到第一个元素。矩阵还要回答第几行、第几列。给一段存储增加形状、起点和每个方向的步长，就能沿多个坐标系读取同一批数。",
          concepts: ["行主序", "列主序", "stride", "偏移", "别名", "dtype"],
          lessons: ["tensors", "cpu-locality", "embedding-tie"],
          sources: [tensor, pointer],
          links: [storage],
          sections: [
            {
              title: "在八个格子里找第六个有效数据",
              paragraphs: [
                "实验的存储是 [90,10,20,30,40,50,60,91]，首尾是用于自检的哨兵。视图 A 的起点在存储下标 1，形状 [2,3]，步长 [3,1]，单位都是元素。逻辑 A[1,2] 的下标为 1+1×3+2×1=6，值是 60。这里元素为 int32_t，在本实验的 8 位字节平台，下标 6 比整个存储首地址高 24 字节。",
                "转置 B 的形状变成 [3,2]，行列步长互换为 [1,3]。B[2,1] 仍选中 6，若通过该视图加 7，A[1,2] 也会读到 67。复制数据后再转置则可能得到独立存储。写算子调用约定时要说清是否允许输入与输出别名。",
              ],
              formula: "storage_index = offset + row × row_stride + col × col_stride",
              table: {
                headings: ["视图", "逐行访问的存储下标", "形状"],
                rows: [
                  ["A", "1,2,3 | 4,5,6", "2×3"],
                  ["B=Aᵀ", "1,4 | 2,5 | 3,6", "3×2"],
                ],
              },
            },
            {
              title: "同一个下标公式怎样进入矩阵乘",
              paragraphs: [
                "矩阵乘的一个输出 C[i,j] 是 A 的第 i 行与 W 的第 j 列逐项相乘再求和。例如 A 行 [1,2,3] 和权重列 [4,5,6] 产生 32。沿求和维 k 前进一步，两个输入各自使用其物理布局的步长，逻辑上是行还是列不足以单独决定地址。",
                "若输入是 B 这样非连续的视图，把指针和 shape 交给一个默认行主序的 kernel，形状检查仍可通过，但得到错误值。可让调用者建立 contiguous 副本，或在接口中传入 stride 并按约定寻址。前者花费搬运和额外空间，后者可能改变访存效率。",
              ],
            },
          ],
          summary:
            "从元素坐标得到存储下标，再乘元素宽度得到字节偏移。要让 GPU 读对地址，先明确接口接受的布局。",
          exercise: {
            question:
              "同一存储上，B[0,1] 的元素下标是多少？若误按连续 [3,2] 读取，会取到什么？",
            answer:
              "正确下标是 1+0×1+1×3=4，值 40。误用连续步长 [2,1] 得下标 2，值 20。",
          },
          task: "下载 systems-lab.cpp 并按文件首行编译。运行后应看到 offset_elements=6、offset_bytes=24、alias=67 和 transposed_sum=217。把 B 的列步长错改为 1，让断言或退出码暴露错误。",
        },
        {
          id: "locality-and-tests",
          title: "缓存、边界与一个可靠的 CPU 参考",
          lead: "能够算对每个地址，还不能说明这段实现快，甚至不能说明它对所有合法形状都正确。这一章分别检查数据怎么走、哪些输入可以通过，以及将来拿什么判断 GPU 版本是否可信。",
          concepts: ["缓存行", "工作集", "页", "TLB", "编译优化", "参考实现", "哨兵"],
          lessons: [
            "cpu-locality",
            "environment",
            "measurement-contracts",
            "grid-stride-add",
          ],
          sources: [
            {
              title: "CS:APP 课程实验 · 列出 Cache Lab 的学习任务",
              url: "https://csapp.cs.cmu.edu/3e/labs.html",
            },
            life,
          ],
          links: [
            storage,
            { title: "用缓存替换模型对照访问序列", url: "/infra/labs/lru-cache/" },
          ],
          sections: [
            {
              title: "一行是否命中，取决于先前还留下什么",
              paragraphs: [
                "先建一个明确的教学缓存。每行容纳两个 int32，存储首地址对齐，缓存只能容纳一行，开始时为空。行号是元素下标除以 2 后向下取整。读取 0,1,2,3 时的行号为 0,0,1,1，有两次未命中；读取 0,2,1,3 时是 0,1,0,1，四次都未命中。两次遍历的元素相同，顺序改变了重用距离。",
                "真实 CPU 还有多级缓存、预取、组相联、写策略与多个在途请求。页与缓存行解决的层次不同：地址翻译可用 TLB 缓存虚拟页到物理页的翻译结果；命中翻译仍可能需要去取数据。这个四元素例子只预测所定义模型的命中次数。",
              ],
            },
            {
              title: "分开检查逻辑边界与底层分配边界",
              paragraphs: [
                "A[0,3] 的扁平下标落在向量里，却超出本行。仅对底层向量调用 at() 可能读到下一行，将语义错误掩盖起来。实验先检查行列再求偏移；合法输入还检查首尾哨兵、转置别名和总和。生产接口面对不受限大小时也要防止形状与字节数乘法溢出。",
                "在终端运行 ./systems-lab --bounds，预期捕获逻辑下标异常。用 -g 和 -O0 另编一个调试版，在 View::at 设置断点，查看 r、c、offset、row_stride。性能比较使用同样输入与正确性基准另建优化版本。把正确性、调试配置和性能配置分别保存，迁到 CUDA 后沿用同一习惯。",
              ],
            },
          ],
          summary:
            "参考版提供可逐项检查的输出；缓存模型解释顺序差异。两者共同为学习 GPU 的并行读写提供起点。",
          exercise: {
            question: "为什么 A[0,3] 在两个哨兵都没有改变时仍应被拒绝？",
            answer:
              "哨兵只能捕获部分越界写。这里 flat 下标碰巧落入同一底层存储的下一行，读与写都可能悄然选错逻辑对象。",
          },
          task: "先手算上述两条访问序列。再给 View::at 写一条用例，验证 B 的合法边界 (2,1) 成功，(3,0) 被拒绝。保留程序退出码作为后续工程实验的验收条件。",
        },
      ],
    },
    { title: "从矩阵到训练样本", chapters: modelBridge },
  ],
};
