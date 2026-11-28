export interface SourceRoute {
  id: string;
  name: string;
  chapterKey: string;
  trail?: string;
  change: string;
  check: string;
}

export const sourceRoutes: SourceRoute[] = [
  {
    id: "pytorch",
    name: "PyTorch",
    chapterKey: "pytorch/reducer",
    trail: "ddp-reducer",
    change:
      "在固定提交 reducer.cpp 的桶就绪处和实际发起通信处各增加一条调试记录，包含 rank、当前桶序号和发起游标。使用两进程相同模型，先跑预热迭代，再保存一次同步反向的记录。",
    check:
      "按各 rank 的调用顺序重建发起序列。用阅读本中的三个标量手算期望梯度 [5,7,9]，确认提前就绪的 B1 在既定分桶和梯度到达顺序下等待 B0。日志会改变时序，性能采样另做。",
  },
  {
    id: "nccl",
    name: "NCCL",
    chapterKey: "network/nccl-execution",
    trail: "nccl-ring",
    change:
      "先在 Project B 的 ring.py 工作副本按阶段、轮次、分块编号和元素个数记录每次发送。让两端各有八个 FP32 数，数据分别全为 1 和 10，然后把两条记录对齐到固定 NCCL 的首发、归约和最终接收位置。",
    check:
      "两端都得到八个 11。每端每阶段向邻端发四个数，两阶段共发 32 B。把输入改成五个数时同时记录补齐；用实际发送块长检查字节计数。",
  },
  {
    id: "cutlass",
    name: "CUTLASS 与 CuTe",
    chapterKey: "cuda/gemm-pipeline",
    trail: "cutlass-mainloop",
    change:
      "在 Project A 的双缓冲 GEMM 工作副本画出 K tile 的读槽与下一次写槽。先只改主机测试，把 K 依次设为 15、16、17，再按固定 CUTLASS 的 prologue、mainloop、epilogue 标出对应阶段。",
    check:
      "逐项对照 CPU 参考。前两组只需一个 16 列 tile，第三组要读第二个，并屏蔽其 15 个无效位置。把每个部分结果都加一次 βC 的错误公式套入随附的源码算例，会得到 92，正确值是 82。",
  },
  {
    id: "megatron",
    name: "Megatron-Core",
    chapterKey: "megatron/groups",
    trail: "megatron-dispatch",
    change:
      "使用 Project C 的 input-device.patch 修改固定提交中变长 All-to-All 的输出分配，让它跟随输入张量设备。对补丁执行 git apply --check，按工程中的 check_patch.py 运行两个进程的前向与反向。",
    check:
      "首个 rank 收到 [1,4]，反向归还 [10,20,30]；另一个 rank 收到 [2,3]，反向归还 [40]。如果只测本地快路，无法覆盖这条分配语句。",
  },
  {
    id: "deepspeed",
    name: "DeepSpeed",
    chapterKey: "training/zero-source",
    change:
      "在 Project B 取得 zero-fetch.patch，对章节给出的固定提交增加一次只读观测。将日志放在协调器算出 fetch_numel 之后，记录 module、forward 和 unavailable_shard_elements。",
    check:
      "先验证改动能应用且语法检查通过。具备 ZeRO-3 运行环境时再对照参数状态与日志；该数字以本地分片元素计数，只有把 dtype 和设备数也写清才能换算传输量。",
  },
  {
    id: "tutel",
    name: "Tutel",
    chapterKey: "moe/tutel",
    change:
      "在固定版本 extract_critical 的工作副本给路由加一个调试开关，导出选择的专家、每个分配的槽号与最终容量。固定相同 gates，比较打开和关闭记录时的前反向结果。",
    check:
      "按正文两 token 的例子逐项对齐槽号。手工把可用容量压到 1 后，同一个专家的第二个槽越界；默认容量为 2 的例子仍应保留两槽。调试外的训练需关掉日志。",
  },
  {
    id: "megablocks",
    name: "MegaBlocks",
    chapterKey: "moe/megablocks",
    change:
      "在固定版本的 sparse 路径给 block 拓扑构造加观测点，记录原始专家行数、padded_bins 与实际非零块数。让同一专家分别收到 127、128、129 行，保持隐藏维和块宽不变。",
    check:
      "按 128 行块计算，该专家分别需 1、1、2 个行块。核对列方向的块数以后再换算完整块数；另跑 grouped 路径，用相同专家权重和行序比较输出。",
  },
];
