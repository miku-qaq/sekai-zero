import type { Lesson } from "./types.ts";
const ascend =
  "https://github.com/Ascend/pytorch/blob/688c8d27e819dd0bb4b435afda09e3ed62fad7ca/";
export const accelerators: Lesson[] = [
  {
    id: "backend-check",
    module: "13",
    title: "同一个 All-Reduce，如何在两类加速器上验收",
    english: "Checking NCCL and HCCL Backends",
    level: "进阶",
    minutes: 45,
    version: "1.0",
    updated: "2026-11-27",
    prerequisites: ["environment", "collectives"],
    goals: ["将进程编号映射到实际可见设备", "先核对求和与载荷，再比较同口径的时间"],
    summary:
      "保留一个 PyTorch 入口，用 CPU 对照明确集合语义，再在获准使用的环境中检查 NVIDIA NCCL 或昇腾 HCCL。",
    sections: [
      {
        depth: "L1",
        title: "先把两份输入都写出来",
        paragraphs: [
          "两个进程分别持有 16,384 个 FP32 元素，rank 0 的元素全为 1，rank 1 全为 2。SUM All-Reduce 的唯一正确结果是两个进程都得到一整行 3。每 rank 逻辑输入为 65,536 字节。它是后端接收的张量大小；物理互联上到底传了多少还取决于算法。",
          "先用本机双进程 Gloo 检查元素个数、求和种类、rank 参与顺序和 CPU 参考值。再把相同工作交给目标设备。这使你可以将模型语义错误和某个设备后端的环境问题分别定位。",
        ],
      },
      {
        depth: "L2",
        title: "从 torchrun 的环境变量到设备进程组",
        paragraphs: [
          "从 LOCAL_RANK 获得本机进程编号，按作业分配的可见设备顺序选卡。多机时，RANK 在整个作业中唯一，LOCAL_RANK 只在当前节点有意义。两次启动使用相同的每节点进程数时，设备编号仍要和容器的可见映射一起记录。",
          "NVIDIA 路径先将进程绑定到 cuda 设备，再以 nccl 为后端初始化进程组，并在选定设备创建输入张量。具体 communicator 可按后端策略延迟到首次通信才创建。昇腾路径引入 torch_npu，由适配层把 HCCL 注册为 NPU 设备的分布式后端；PyTorch 层调用相同的 SUM All-Reduce。示例固定参考 v2.9.0-7.3.0 源码，README 中列有 CANN 8.5.0、PyTorch 2.9.0 和适配扩展 2.9.0 的组合。实际集群还须按卡型、驱动与 Python 版本核对配套表。",
        ],
        table: {
          headings: ["本次作业", "设备", "后端", "正确性参考"],
          rows: [
            ["本机双进程", "cpu", "gloo", "逐元素等于 3"],
            ["NVIDIA 双卡", "cuda:LOCAL_RANK", "nccl", "同一张量和"],
            ["昇腾双卡", "npu:LOCAL_RANK", "hccl", "同一张量和"],
          ],
        },
      },
      {
        depth: "L2",
        title: "不要让计时器提前停下来",
        paragraphs: [
          "每轮先用 rank+1 重新填充张量，避免重复累加到上一轮输出。所有进程对齐到 barrier 并等待本地设备完成前置工作，然后读取主机时钟。提交 all_reduce 后再次等待设备完成。逐元素回读检查和用于收集跨 rank 最大耗时的 MAX 操作都位于该计时段外。",
          "示例丢弃预热轮，汇总后续七次每轮最慢 rank 的主机耗时。进程内计时仍含框架调度和提交开销；只有将边界标清，才可与设备 event 或算子时间线进行对照。",
        ],
        formula: "一次逻辑输入的带宽口径 = 每 rank 输入字节 / 本轮最大 rank 耗时",
      },
      {
        depth: "L3",
        title: "跨平台的比较要能解释反例",
        paragraphs: [
          "若 HCCL 和 NCCL 跑通同一求和，可以确认这一消息形状和数据类型的语义。要判断训练瓶颈，还要扫描消息大小，区分节点内与跨节点，记录可见设备拓扑、进程到卡映射、数据类型、后端版本和预热状态。小消息主机耗时可能主要反映延迟，大消息更容易暴露带宽约束。",
          "一个设备的 kernel 发射、缓存层级、显存计数器与另一设备的同名指标未必有同一含义。先固定可比较的边界，例如每步有效 token 数、完整步时、最大 rank 耗时、允许显存预算；设备专属计数器用于解释结果。",
        ],
      },
    ],
    mentor:
      "先把期望输出、可见设备列表与 rank 映射写在同一页。只有这三者都对，继续追踪后端性能才有意义。",
    exercise: {
      question:
        "单个 rank 的一行 3 足以说明两张卡均成功吗？同样的 64 KiB 能否直接当作总线流量？",
      answer:
        "要检查每个参与 rank 都返回成功且所有元素等于 3，否则可能漏掉另一个 rank 的异常。64 KiB 是每 rank 输入；协议开销、集合算法及拓扑会影响链路流量。",
    },
    lab: {
      file: "backend-check.py",
      environment:
        "CPU 对照使用 PyTorch 2.9.0 与 Gloo；HCCL 需受支持的双昇腾设备、驱动及配套 CANN/torch_npu。NCCL 需双 NVIDIA GPU、CUDA 与 NCCL 版 PyTorch。",
      command:
        "torchrun --nnodes=1 --nproc-per-node=2 --rdzv-backend=c10d --rdzv-endpoint=127.0.0.1:0 --local-addr=127.0.0.1 backend-check.py --backend gloo\n# 在已配套的双 NPU 作业中运行\ntorchrun --standalone --nproc-per-node=2 backend-check.py --backend hccl\n# 在已配套的双 NVIDIA GPU 作业中运行\ntorchrun --standalone --nproc-per-node=2 backend-check.py --backend nccl",
      check:
        "两进程均校验全部元素。rank 0 应报告 ranks=2、elements=16384、input_bytes_per_rank=65536。",
      benchmark:
        "同一进程组预热一轮，再取七次连续测量中各轮最大 rank 耗时的中位数，单位 ms。若要判断跨作业波动，应重新启动多次作业并保留各次结果。将输出复制到主机以及逐元素核对都在计时结束后进行。",
      status:
        "本机已运行 PyTorch 2.9.0 双进程 Gloo 并通过数值检查。HCCL 和 NCCL 路径待真机。",
    },
    references: [
      { title: "TorchNPU · 固定版本兼容表", url: ascend + "README.md#L155" },
      {
        title: "TorchNPU · HCCL 后端注册",
        url: ascend + "torch_npu/__init__.py#L256-L257",
      },
      {
        title: "TorchNPU · 设备同步与绑定",
        url: ascend + "torch_npu/npu/utils.py#L62-L99",
      },
      {
        title: "PyTorch 2.9 · Distributed backends",
        url: "https://docs.pytorch.org/docs/2.9/distributed.html",
      },
    ],
    quality: { reviewed: true, sources: true, code: false, benchmark: false },
  },
];
