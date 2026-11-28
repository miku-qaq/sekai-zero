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
