# 从空文件写 CUDA 算子

在本目录使用 C++17 编译器、Python 3。设备路径还需要支持对应 GPU 的 nvcc、驱动和 cuBLAS。下列 sm_61 为实测工具链 CUDA 11.1 的编译目标，请按实际设备与 Toolkit 调整。先读一个阶段涉及的文件，写出预期输出，再比较数值。

1. 用 `c++ -O2 -std=c++17 reference_test.cpp -o reference && ./reference` 建立 CPU 参考。对 2×3 与 3×2 的矩阵乘逐项算出 7、11、16、23。
2. 阅读 device.cuh 的所有权与错误检查，从空文件写 hello-add.cu。用 `nvcc -O2 -std=c++17 -arch=sm_61 hello-add.cu -o hello && ./hello` 核对 35 项向量加。通过命令行依次运行 `./hello 1`、`./hello 32` 和 `./hello 33`，最后一项应为 2、33、34。
3. 用 `nvcc -O3 -std=c++17 -arch=sm_61 patterns.cu -o patterns && ./patterns` 检查跨块前缀和与八桶直方图。二级前缀和实现限定最多 128² 个元素，测试含两个尾部。
4. 用 `nvcc -O3 -std=c++17 -lineinfo -arch=sm_61 check.cu -lcublas -o check` 构建主程序。`./check rows` 验证逐元素、归约、稳定行算子和单头因果注意力；`./check gemm` 比较朴素、连续访存、shared tile、寄存器、四元素加载、双缓冲和 cuBLAS；`./check grouped` 验证打包行数 [3,0,1]。不带参数运行全部正确性检查。
5. 用 `python3 replay.py` 从 observations.json 和源文件重新验算原始记录；用 `./check bench > my-gemm.log` 保存自己的 9 轮计时。每轮内次序轮转，每个样本涵盖同一方法的 10 次启动。计时区间排除分配与主机复制。用 `cuobjdump --dump-resource-usage ./check | c++filt` 检查寄存器和静态共享内存，用 `cuobjdump --dump-sass ./check | c++filt > gemm.sass` 核对 micro_tile 的 LDG.E.128 指令。归档数的是不同静态指令位置。若要分析不同 K，先复制该次配置并给新记录保留形状与工具链。
6. 用 `nvcc -O3 -std=c++17 -arch=sm_61 timeline.cu -o timeline && ./timeline` 检查双流、设备事件、锁页主机存储与计算图三次重放。该样例检查顺序和输出，不计时。
7. 在具有 Tensor Core 的对应设备上用 `nvcc -O3 -std=c++17 -arch=sm_70 wmma.cu -o wmma && ./wmma` 检验 16³ tile，按设备替换目标。该例在本站只编译过 sm_70。
8. 具备 CUDA PyTorch 及 Ninja 的环境执行 `python3 extension_test.py`。扩展使用传入张量的设备和 PyTorch 当前流，只测试连续 FP32 的前向。本站的 CUDA 实测节点没有该 PyTorch 环境，此条留作独立验证。

检查错误时，先核对数学合同、单位、形状与索引，再查发射返回码，在同步完成点检查执行错误。在支持的机器上可以执行 `compute-sanitizer --tool memcheck ./check gemm`，另行做数据竞争和同步检查。记录 stdout、软件版本、设备与实际执行的源文件摘要后，再解释速度差别。

## 从空白答案写自己的 GEMM

在工程根目录运行下面两行。第一条创建一个新目录，保留你写过的同名目录。第二条首次会指出待实现的函数。CPU 阶段只需要 Python 3.7 或以上版本。

```sh
python3 gemm-workshop.py start my-gemm
python3 gemm-workshop.py cpu my-gemm
```

打开 `my-gemm/student.py`。约定参数顺序为 M（输出行数）、N（输出列数）、K（一个点积的长度）。矩阵行主序紧密排列，index 以元素为单位。

1. 写 `offsets(row,col,q,n,k)`。对 A[2,3]、B[3,2]，计算 C[1,0] 的最后一项时，三处下标依次为 5、4、2。行号前的乘数是矩阵自己一行的长度。
2. 写 `owner(bx,by,tx,ty,tile,contiguous)`。当 `bx=1, by=2, tile=4, tx=3, ty=0` 时，从第 8 行第 4 列出发，跨步分工落在 (11,4)，连续分工落在 (8,7)。边界判断留给调用者，这样也能检查尾块的坐标。
3. 重跑第二条命令。CPU 判题会逐项检查 4 组输入的地址、输出与写入覆盖，包括 K=0 和 19×21×23。对单次写指令、32 B 对齐的 C、N=32，第一组 32 个线程写 C 的字节偏移前四项为 [0,128,256,384] 或 [0,4,8,12]，分别触及 16 或 4 个 32 B 区段。这个模型只统计所选写指令的地址。

在 CUDA 机器上进入同一目录。每次修改 `student.cuh` 都要重新编译，可在四个阶段各自停下并检查。这里的 sm_61 对应教学实测设备，按自己的设备和工具链选择目标。

```sh
cd my-gemm
nvcc -O3 -std=c++17 -lineinfo -arch=sm_61 workshop-check.cu -o gemm-grade
./gemm-grade strided
./gemm-grade bench 256 256 256 strided
```

| 修改位置          | 自己要实现什么                                                                                                                    | 首先执行                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| TODO 1、2         | 实现 `owner` 的跨步分工，按 q 遍历 K，将结果写回一次。                                                                            | `./gemm-grade strided`                                                                |
| TODO 1 的另一分支 | 把线程 x 维改为负责列，将两种分工放在相同计时窗口下比较。                                                                         | `./gemm-grade contiguous`，再运行 `./gemm-grade bench 256 256 256 strided contiguous` |
| TODO 3            | 让 256 个线程各装入 A、B 的一个共享槽。每轮先写好两块，等齐后做点积，再等所有读者用完才覆盖。同一个块的所有线程都进入这两个屏障。 | `./gemm-grade shared`                                                                 |
| TODO 4            | 64 个线程仍装满各 256 个槽。按四个 8×8 象限搬输入，每个线程积累相邻 2×2 的四项并分别判断边界写回。                                | `./gemm-grade register`                                                               |

空答案返回非零退出码。写对的每个阶段报告 7 个 `PASS`，包括全整块、M/N 不整除、K 尾块和 K=0。检查器让 A 的元素取带符号的四分之一倍数，B 取二分之一倍数，并用双精度 CPU 点积核对每一项。乘积和部分和都是可精确表示的八分之一倍数，所以这里可以逐项精确相等；改用任意 FP32 输入时，还需要设定绝对与相对误差容限。输出预填 NaN，两端各插入 64 个守卫，漏写和部分越界会显示不同的诊断。守卫覆盖的是这两个窄区间；在设备与工具链支持时，还可以运行 `compute-sanitizer --tool memcheck ./gemm-grade shared` 检查实际访问，使用 `racecheck` 检查共享内存冲突、`synccheck` 检查部分同步错误。仅凭通过数值测试无法判断内核是否真的使用了共享内存，提交解答时也请指出实际装入和复用的位置。

四版通过后运行两组实验，预测有多少个 K tile 之后才看结果。

```sh
./gemm-grade bench 256 256 256 > long-k.log
./gemm-grade bench 256 256 16 > short-k.log
```

每个日志先检查所选实现，再按轮次轮换测量顺序。每种实现有 4 次预热、9 个样本，每个样本是同一 CUDA stream 上 10 次启动的 event 总时间除以 10。分配、复制和 CPU 参考都在计时区间外。`SAMPLE` 行保留原始时长，`MEDIAN` 行将 2MNK 除以中位时长换成 GFLOP/s。四个学习者内核的成绩属于自己的文件。已有的七路径 cuBLAS 对照与 SASS 原始资料属于根目录 `check.cu` 与 `gemm.cuh`。

根目录的 `python3 gemm-workshop.py replay` 会核对参考答案、判题程序和设备缓冲头文件的 SHA-256，再从 `workshop-results.json` 的 72 个原始 CUDA event 样本重算下面的小实验。输出矩阵均为 256×256，延迟是每次 kernel 的毫秒数。第一行在 K 方向有 16 个完整 tile，第二行只有一个。

| K   | strided  | contiguous | shared   | register |
| --- | -------- | ---------- | -------- | -------- |
| 256 | 0.339155 | 0.078541   | 0.035222 | 0.031562 |
| 16  | 0.040611 | 0.009910   | 0.004554 | 0.004819 |

先在纸上预测 K 缩短后哪一版还能领先，再核对最后两列。两种形状的中位数排序翻转，K=16 时 shared 与 register 的 9 个样本范围还有重叠。每种形状只采集了一次轮转序列，且改变 K 也改变工作量；要解释原因，可重复分组采样、读取两版实际资源用量，再调整每线程输出数做对照。本记录属于 TITAN Xp、CUDA 11.1.105 上的工作坊参考答案。

要查看可独立编译的解答，返回工程根目录，执行 `python3 gemm-workshop.py start answer --solution`。把两个版本并排比较，一次只找出第一处结果分歧；原有工作目录保持可继续写的状态。
