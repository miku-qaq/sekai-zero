export const predictions = [
  {
    topic: "性能分析",
    lesson: "trace-critical-path",
    question:
      "迭代先前向 3 ms，然后反向 6 ms 与通信 5 ms 并行，最后更新 2 ms。只把通信缩到 3 ms，整步会用多久？",
    options: ["9 ms", "11 ms", "14 ms"],
    answer: 1,
    explanation:
      "更新必须等两条支路都结束。反向仍在第 9 ms 结束，因此整步还是 3 + max(6,3) + 2 = 11 ms。",
  },
  {
    topic: "推理流水",
    lesson: "inference-pipeline",
    question:
      "两段推理分别需要 3 ms 和 5 ms。四份互相独立的工作同时就绪，传输耗时忽略，最后一份何时完成？",
    options: ["8 ms", "20 ms", "23 ms"],
    answer: 2,
    explanation:
      "第一份在 8 ms 完成，随后每隔 5 ms 完成一份。四份的总耗时为 8 + 3×5 = 23 ms。",
  },
  {
    topic: "分词",
    lesson: "tokenizer-bpe",
    question:
      "从单字母出发，只允许依次合并 (a,b) 和 (ab,a)。输入 ababa，最后会得到几个 token？",
    options: ["2 个", "3 个", "5 个"],
    answer: 0,
    explanation:
      "第一轮把两个 ab 合并，得到 [ab,ab,a]；第二轮将最后两个符号合并，得到 [ab,aba]。",
  },
  {
    topic: "采样",
    lesson: "sampling-policy",
    question:
      "三个候选词概率为 0.5、0.3、0.2。取 top-p=0.75，采到第二个词的概率是多少？",
    options: ["0.3", "0.375", "0.4"],
    answer: 1,
    explanation:
      "前两项累计 0.8，达到阈值。保留它们后重新归一化，第二项概率变成 0.3 / 0.8 = 0.375。",
  },
  {
    topic: "集合通信",
    lesson: "collective-cost",
    question:
      "四个 rank 用均匀 Ring All-Reduce，各有 16 KiB 输入。一个 rank 在两个阶段总共发送多少净载荷？",
    options: ["16 KiB", "24 KiB", "32 KiB"],
    answer: 1,
    explanation:
      "Reduce-Scatter 和 All-Gather 各走三步，每步发送 16/4 = 4 KiB，一共发送 6×4 = 24 KiB。",
  },
  {
    topic: "模型训练",
    lesson: "lm-training-step",
    question:
      "[0,1,2] 和 [0,1,0] 各是一条独立序列。用每个位置预测下一词，这批有几个有效目标？",
    options: ["2 个", "4 个", "6 个"],
    answer: 1,
    explanation:
      "每条序列贡献两个相邻词对。句尾没有给定下一词，两条序列也不能跨边界拼出第五个目标。",
  },
];
