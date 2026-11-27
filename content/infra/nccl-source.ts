import type { Lesson } from "./types.ts";

const nccl =
  "https://github.com/NVIDIA/nccl/blob/178b6b759074597777ce13438efb0e0ba625e429/";
const tests =
  "https://github.com/NVIDIA/nccl-tests/blob/1292b25553bd0384f2faa2965f9d82b99797a348/";

export const ncclSource: Lesson[] = [
  {
    id: "nccl-source",
    module: "10",
    title: "跟读 NCCL 的一次 Ring All-Reduce",
    english: "From ncclAllReduce to the Ring/Simple Kernel",
    summary:
      "沿一次 FP32 求和找到主机任务、算法选择和设备端分块，再用 17 个元素验算为什么环上各边的有效字节数可以不同。",
    level: "科研",
    minutes: 55,
    prerequisites: ["collectives", "streams"],
    goals: [
      "从 API 参数找到设备函数选择所需的算法与协议",
      "逐步数出一个 ring channel 对不齐整尾块的发送与接收字节",
      "从 nccl-tests 的时间换算 algbw 与 busbw",
    ],
    sections: [
      {
        depth: "L1",
        title: "在函数入口给 count 标上单位",
        paragraphs: [
          "本课固定 NVIDIA/nccl 的 v2.22.3-1，提交 178b6b75。设四个 rank 在同一 communicator 以相同顺序调用 ncclAllReduce，采用 ncclFloat32、ncclSum，每个 rank 的 count 为 17。预期结果是 17 个逐元素跨 rank 求和的数，每个 rank 最终都能读取完整结果。",
          "在 src/collectives.cc 第 95 行找到入口。第 107 行把 count × ncclTypeSize(datatype) 交给 NVTX，例中为 68 字节。第 110–113 行将输入输出指针、元素个数、类型、运算、communicator 和 CUDA stream 装入 ncclInfo，再调用 ncclEnqueueCheck。这个 68 描述本地逻辑张量，通信量仍需知道所选算法。",
          "到 src/enqueue.cc 第 2050 行，顺着参数检查读到第 2070 行 taskAppend 和第 2075 行内部 group 结束。外部 group 可以聚合多个调用。正常提交返回后，使用同一流上的完成事件或其他正确的同步边界，才能记录设备工作完成的时间。",
        ],
      },
      {
        depth: "L2",
        title: "在执行计划里确认算法和协议",
        paragraphs: [
          "算法决定数据沿环、树等结构如何移动；协议决定选定算法使用怎样的传输原语。enqueue.cc 第 1543–1574 行遍历候选组合并询问 ncclTopoGetAlgoTime。graph/tuning.cc 第 417–442 行取出该 collective 和组合对应的带宽、延迟，处理禁用、回退与特定修正后给出估时。",
          "enqueue.cc 第 1677–1685 行允许 tuner 插件改动候选表，随后调用 topoGetAlgoInfo。第 1589–1615 行选择有效项并处理回退。规划阶段第 452–453 行把 collective、运算、类型、算法和协议共同编码为 devFuncId；第 753 行把这个编号带入设备工作批。",
          "以下只跟读最终选中 RING、SIMPLE 的 All-Reduce。src/device/all_reduce.h 第 224–228 行的 RunWorkColl 特化构造 ProtoSimple 后调用 runRing。比较实机时，先保存调优日志和实际加载的 NCCL 版本，按消息大小确认最终选择。",
        ],
      },
      {
        depth: "L2",
        title: "给五种设备原语填入发送和接收栏",
        paragraphs: [
          "runRing 第 14–27 行取当前 channel 的 ring.index、前后邻居以及自己的数据区间。ring.index 是该环中的位置，实际邻居由拓扑决定。第 29 行的循环每次处理这个 channel 的一段数据。以下先看一个完整循环，令 p 为 rank 数。",
          "第一步先发一个本地块；中间 p−2 步将收到的部分和加上本地输入再往前传。第 61 行在负责的块上完成最后一次归约，写入输出，同时开始向下一跳传播完成值。随后 p−2 步收到完整数据就写入并继续转发；最后一项只接收并写入。",
          "于是从源码看到的五类调用合计 2p−1 次，其中发送方向和接收方向各有 2(p−1) 份块传输。中间几步在一次原语中同时收和发。原语内部还可以按 slice 组织数据，代码行数无法直接折算成网络包数。",
        ],
        table: {
          headings: ["all_reduce.h", "每个循环内次数", "传出的数据"],
          rows: [
            ["L44 · send", "1", "本地输入块"],
            ["L52 · recvReduceSend", "p−2", "已累加的部分和"],
            ["L61 · directRecvReduceCopySend", "1", "已归约并写回的完整块"],
            ["L69 · directRecvCopySend", "p−2", "收到的完整块"],
            ["L78 · directRecv", "1", "最后只接收并写回"],
          ],
        },
      },
      {
        depth: "L3",
        title: "尾块不等长时，测量口径还成立吗",
        paragraphs: [
          "在 CPU 练习里只留一个 channel，取完整 chunkCount=8 个 FP32 元素，p=4，输入 17 个元素。最后一段不足 32 个元素。第 33 行将 ceil(17/4)=5 再对齐到 16/sizeof(float)=4 的倍数，得到尾段 chunkCount=8。四块的有效元素数依次为 [8,8,1,0]。原语内部将负的 nelem 截为零。",
          "环位置 0 的发送块依次是 3、2、1、0、3、2，对应 0+1+8+8+0+1=18 个 FP32，合计 72 B。全组发送 408 B，平均每 rank 102 B。带宽归一化使用的因子给出这个平均值。对于这种不齐整的有效载荷，各环边的字节数允许不同。",
          "nccl-tests v2.13.8 在 src/all_reduce.cu 第 35–40 行按每 rank 消息大小和耗时计算 algbw，再乘 All-Reduce 归一化因子得到 busbw。把它和真实物理端口计数器比较时，要另计多 channel 的拓扑映射、协议开销与其他流量。",
        ],
        formula:
          "S = count × sizeof(T)；algbw = S / (t秒 × 10⁹)；busbw = algbw × 2(p−1)/p　[GB/s]",
      },
      {
        depth: "L3",
        title: "用四卡实测检查选择结果",
        paragraphs: [
          "硬件实验使用四张可见 CUDA GPU，在 nccl-tests v2.13.8 目录执行。CUDA_HOME 指向已装 Toolkit，NCCL_HOME 指向 v2.22.3-1 的 build 目录，内含 include 和 lib。先运行默认选择，再在相同设备、数据类型、warmup 和重复次数下限定 Ring/Simple。两次分别保存标准输出和 NCCL 日志，归档完整提交号、驱动版本、GPU 型号及 nvidia-smi topo -m。",
          "比较同一 size、同一 in-place 或 out-of-place 栏，并检查 #wrong。该版本 enqueue.cc 第 1613 行由 rank 0 写出消息字节、算法编号和协议编号，逐个大小核对这条 TUNING 日志。默认组要同时检查作业环境和 nccl.conf 有没有已设的算法或协议限制。记录中位数与多轮波动；实际运行耗时才可以进入性能结论。下列四卡命令尚待在目标机器执行。",
        ],
        code: {
          language: "shell",
          source: `make -j4 MPI=0 CUDA_HOME="$CUDA_HOME" NCCL_HOME="$NCCL_HOME"
logdir=$(mktemp -d)
export LD_LIBRARY_PATH="$NCCL_HOME/lib\${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export NCCL_DEBUG=INFO NCCL_DEBUG_SUBSYS=INIT,TUNING
env -u NCCL_ALGO -u NCCL_PROTO NCCL_DEBUG_FILE="$logdir/default.%h.%p.log" \\
  ./build/all_reduce_perf -b 1M -e 16M -f 2 -d float -o sum -g 4 -w 5 -n 20 -c 1 > "$logdir/default.txt"
NCCL_ALGO=Ring NCCL_PROTO=Simple NCCL_DEBUG_FILE="$logdir/ring-simple.%h.%p.log" \\
  ./build/all_reduce_perf -b 1M -e 16M -f 2 -d float -o sum -g 4 -w 5 -n 20 -c 1 > "$logdir/ring-simple.txt"
printf '实验输出保存于 %s\\n' "$logdir"`,
        },
      },
    ],
    mentor:
      "盯住第 61 行。一次函数调用对同一块既完成归约，又发送最终结果。只数函数调用或只数 API 的 count，各会漏掉什么？",
    exercise: {
      question:
        "四个 rank 各有 32 个 FP32，单 channel，每块 8 个元素。如果输入时间 10 μs，平均每 rank 发送多少字节？algbw 和 busbw 是多少？",
      answer:
        "四块等长，每 rank 共发送 6×8×4=192 B。逻辑消息为 128 B，algbw=0.0128 GB/s，busbw=0.0192 GB/s。10 μs 是题设，两个带宽值只演示单位换算。",
    },
    references: [
      {
        title: "NCCL v2.22.3-1 · All-Reduce API 与 NVTX",
        url: nccl + "src/collectives.cc#L95-L114",
      },
      { title: "提交检查与任务追加", url: nccl + "src/enqueue.cc#L2050-L2075" },
      { title: "算法协议估时与选择", url: nccl + "src/graph/tuning.cc#L417-L442" },
      { title: "tuner 插件与最终选择", url: nccl + "src/enqueue.cc#L1665-L1686" },
      {
        title: "记录实际选择的 rank 0 TUNING 日志",
        url: nccl + "src/enqueue.cc#L1600-L1615",
      },
      {
        title: "将 NCCL 日志保存到按主机和进程编号区分的文件",
        url: nccl + "src/debug.cc#L116-L144",
      },
      { title: "工作计划的设备函数编号", url: nccl + "src/enqueue.cc#L452-L453" },
      { title: "Ring/Simple 特化", url: nccl + "src/device/all_reduce.h#L223-L228" },
      {
        title: "runRing、尾块与五种原语",
        url: nccl + "src/device/all_reduce.h#L13-L78",
      },
      {
        title: "Simple 原语处理空载荷",
        url: nccl + "src/device/prims_simple.h#L171-L182",
      },
      {
        title: "nccl-tests v2.13.8 · AllReduceGetBw",
        url: tests + "src/all_reduce.cu#L35-L45",
      },
    ],
    lab: {
      file: "nccl-source.py",
      environment: "Python 3.9+，标准库，CPU。四卡 nccl-tests 的环境与命令另见正文。",
      command:
        "python3 nccl-source.py --ranks 4 --elements 17 --chunk-elements 8\npython3 nccl-source.py --ranks 4 --elements 32 --chunk-elements 8 --time-us 10",
      check:
        "脚本逐边核对本环位置的发送量与下一位置的接收量，再核对全组有效字节守恒。17 个元素时应得到发送 [72,100,132,104] B；32 个元素时每个位置均为 192 B。",
      benchmark:
        "传入 --time-us 可以将已有测量按 nccl-tests 公式换算。脚本输出的发送量由给定 channel 和 chunk 假设推导。四卡真实链路计数与耗时待采集。",
      status: "CPU 载荷守恒、非整尾块与单位换算已运行。NCCL GPU 调用及多卡性能待实测。",
    },
    updated: "2026-11-27",
    version: "1.1",
    quality: { reviewed: true, sources: true, code: true, benchmark: false },
  },
];
