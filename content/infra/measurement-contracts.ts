import type { Lesson } from "./types.ts";

export const measurementContracts: Lesson = {
  id: "measurement-contracts",
  module: "14",
  title: "读实验报告时，怎样核实分母和内存账本？",
  english: "Auditing latency metrics and optimizer state accounting",
  level: "进阶",
  minutes: 25,
  prerequisites: ["prefill-decode", "optimizer-state"],
  summary:
    "两项可以亲自推翻过度概括的实验：用同一份日志算出两种平均延迟，再把 PyTorch AdamW 的状态按字节列出来。",
  goals: [
    "区分按请求与按间隔加权的统计量",
    "从框架实际持有的张量判断优化器状态、主权重与梯度如何归账",
  ],
  sections: [
    {
      depth: "L1",
      title: "先问报表中的一行代表什么",
      paragraphs: [
        "请求 A 的两个输出在第 10、30 ms 到达，请求 B 的五个输出在第 15、17、19、21、23 ms 到达。先假设每个事件正好带一个 token，末事件就是该请求的最后一个 token。A 只有一个 20 ms 的间隔，B 有四个 2 ms 的间隔。",
        "如果每个请求各投一票，先算两条请求的 TPOT 再平均，结果为 (20+2)/2=11 ms。如果把所有相邻事件的间隔放在一张表里，每个间隔各投一票，均值为 (20+2+2+2+2)/5=5.6 ms。两个结果来自完全相同的日志。",
      ],
    },
    {
      depth: "L2",
      title: "流式事件可以一口气包含好几个 token",
      paragraphs: [
        "vLLM benchmark 的 ITL 观察客户端连续输出事件之间的间隔，其 TPOT 按请求的输出 token 数归一化。投机解码或输出缓冲可能把多个 token 放在一个事件里。这样的原始时间戳无法还原包内每个 token 的单独到达时刻。",
        "若一条请求只有一个输出 token，除去首词后没有间隔。要注明工具如何处理这种请求、尾事件是否含文本、E2E 的终点在哪里，再比较百分位。把每条请求的 P99 取平均，与汇总所有原始观测后再取 P99，有不同含义。",
      ],
    },
    {
      depth: "L2",
      title: "逐字节点名，看看 AdamW 到底留了什么",
      paragraphs: [
        "新建一个有 8 个 FP32 标量的参数，使用普通 PyTorch AdamW，关闭 AMSGrad。在首次 step 之前读取优化器状态，此例为空；做一步更新后，exp_avg 与 exp_avg_sq 各有 8 个 FP32，即两份各 32 B。另有一个 step 标量。仅按两份矩计算是 8 B/参数，脚本也会打印额外标量占用的字节。",
        "若一种混合精度实现另外维护一份 FP32 主权重，可给每个参数另加 4 B；归到优化器相关常驻量后，两份矩和主权重合计 12 B/参数。参数本体、梯度、分片、峰值临时缓冲和 allocator 预留必须各自注明。看到一个 12 B 的汇总值，应先查实现是否真的有那份主权重。",
      ],
      formula: "tensor_bytes = numel × element_size",
    },
    {
      depth: "L3",
      title: "把结果写成另一人可以复核的实验记录",
      paragraphs: [
        "延迟侧保留请求 ID、有效 token 数和原始时间戳，写清聚合顺序。内存侧保留软件版本、dtype、张量名称、形状和存储身份，避免给共享存储重复记账；需要峰值时再测运行时指标。脚本数的是特定状态张量的逻辑大小，不包含 Python 容器开销。",
        "把第一条请求的输出长度继续增加，但保证每个新间隔仍是 20 ms。预测哪一个均值会变，再改代码复算。这比背诵缩写更能判断两份线上报告能否放到一起比较。",
      ],
    },
  ],
  mentor:
    "若两个可信的数据源给出不同结果，先重写成同一张原始明细表。很多争议发生在汇总的最后一步。",
  exercise: {
    question:
      "在上面的 A 后再加一个 20 ms 间隔。两个请求的 TPOT 均值和所有 ITL 的均值变成多少？",
    answer:
      "各请求 TPOT 仍为 20、2 ms，按请求均值仍是 11 ms。合并六个间隔后得到 (20+20+4×2)/6＝8 ms。",
  },
  references: [
    {
      title: "vLLM · Benchmark CLI，理解客户端延迟指标",
      url: "https://docs.vllm.ai/en/stable/benchmarking/cli/",
    },
    {
      title: "PyTorch 2.9 · AdamW 与 AMSGrad 参数",
      url: "https://docs.pytorch.org/docs/2.9/generated/torch.optim.AdamW.html",
    },
    {
      title: "PyTorch v2.9.0 · Adam 状态张量初始化",
      url: "https://raw.githubusercontent.com/pytorch/pytorch/0fabc3ba44823f257e70ce397d989c8de5e362c1/torch/optim/adam.py",
    },
  ],
  lab: {
    file: "measurement-contracts.py",
    environment: "Python 3.10+，PyTorch 2.9 CPU",
    command: "python3 measurement-contracts.py",
    check: "同一日志得到 11 与 5.6 ms。两份 FP32 矩共 64 B，另外报告 step 标量。",
    benchmark: "毫秒数是构造的事件时间戳。张量大小来自真实 CPU AdamW 状态。",
    status: "已运行原始事件汇总与状态检查",
  },
  updated: "2026-11-28",
  version: "1.0",
  quality: { reviewed: true, sources: true, code: true, benchmark: false },
};
