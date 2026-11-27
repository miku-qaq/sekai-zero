import { cell, knob, seq } from "./infra-simulation-model.ts";
import type { Frame, Simulation } from "./infra-simulation-model.ts";

const ring: Simulation = {
  title: "在环上追踪一个分块",
  prompt: "观察 rank 0 的分块 0。它在哪一步完成求和，又从哪里流向其他 rank？",
  assumptions:
    "单向环，rank r 向 (r+1) mod P 发送，每轮所有 rank 同时传一个分块。用每块第一个 int32 表示数值，整块的传输字节数可调。忽略协议头、拓扑竞争与流水化。",
  source: [
    "NCCL · Collective Operations",
    "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/usage/collectives.html",
  ],
  knobs: [
    knob("ranks", "环上的 rank 数 P", [2, 3, 4], 4),
    knob("length", "每块 int32 元素", [1, 4, 16], 4),
  ],
  frames: ({ ranks, length }) => {
    const mod = (x: number) => ((x % ranks) + ranks) % ranks;
    let data = seq(ranks).map((r) => seq(ranks).map((k) => 10 * (r + 1) + k));
    const frames: Frame[] = [];
    for (let step = 0; step <= 2 * (ranks - 1); step++) {
      const scatter = step <= ranks - 1;
      const round = scatter ? step : step - ranks + 1;
      const receive = (r: number) => mod(r - round - (scatter ? 1 : 0));
      if (step) {
        const previous = data;
        data = previous.map((row, r) =>
          row.map((value, k) => {
            if (k !== receive(r)) return value;
            const incoming = previous[mod(r - 1)][k];
            return scatter ? value + incoming : incoming;
          }),
        );
      }
      frames.push({
        title:
          step === 0
            ? "每个 rank 持有自己的输入"
            : (scatter ? "Reduce-Scatter" : "All-Gather") + " · 第 " + round + " 轮",
        explanation:
          step === 0
            ? "列是张量的分块编号，行是 rank。最终每一列都应等于该列初值之和。"
            : "rank 0 从 rank " +
              (ranks - 1) +
              " 接收分块 " +
              receive(0) +
              (scatter
                ? " 并累加到对应分块。该阶段结束时对角线上每块都已求和。"
                : "，用该块的完整和替换本地旧值。"),
        formula:
          "每 rank 累计发送 = " +
          step +
          " 轮 × " +
          length +
          " 元素 × 4 B = " +
          4 * length * step +
          " B",
        diagrams: [
          {
            title: "各 rank 缓冲区 · 格内为每块首元素",
            columns: seq(ranks).map((k) => "块 " + k),
            rows: data.map((row, r) => ({
              label: "rank " + r,
              cells: row.map((v, k) => cell(v, step > 0 && k === receive(r))),
            })),
          },
        ],
        metrics: [
          ["每 rank 张量大小", ranks * length * 4 + " B"],
          ["每 rank 本轮发送", step ? length * 4 + " B" : "0 B"],
          ["累计通信轮数", step],
        ],
      });
    }
    return frames;
  },
};

const parallelism: Simulation = {
  title: "沿着一次数据并行更新追踪梯度",
  prompt: "比较反向传播后与梯度平均后各副本的值。能否根据各 rank 的 y 预测更新后的 w？",
  assumptions:
    "等大小单样本本地批次，标量模型 ŷ = w，损失 ½(w − y)²。所有副本从 w = 1 开始，使用同步平均梯度与普通 SGD，无动量。表中将通信和反向拆开展示。",
  source: [
    "PyTorch · DistributedDataParallel",
    "https://docs.pytorch.org/docs/stable/generated/torch.nn.parallel.DistributedDataParallel.html",
  ],
  knobs: [
    knob("ranks", "数据并行副本", [2, 3, 4], 2),
    knob("lr", "学习率 η", [0.1, 0.5, 1], 0.5),
  ],
  frames: ({ ranks, lr }) => {
    const targets = seq(ranks).map((i) => i + 2);
    const grads = targets.map((y) => 1 - y);
    const mean = grads.reduce((a, b) => a + b, 0) / ranks;
    const updated = Number((1 - lr * mean).toFixed(3));
    return [
      "复制参数并分发样本",
      "各副本执行前向",
      "各副本执行反向",
      "平均梯度",
      "各副本执行相同的 SGD 更新",
    ].map((title, s) => ({
      title,
      explanation: [
        "每个 rank 持有一份完整参数 w，输入标签按 rank 分开。",
        "这一步所有预测都等于 1，但标签不同，所以本地损失不同。",
        "各 rank 对自己的样本求导，得到 gᵣ = w − yᵣ。直接用本地梯度更新会使副本分离。",
        "在所有 rank 间对本地梯度求和、再除以副本数。在此等大小批次中，结果等于全局平均损失的梯度。",
        "相同的初值、学习率和平均梯度使参数副本在更新后继续一致。",
      ][s],
      formula:
        s < 3
          ? "Lᵣ = ½(w − yᵣ)²；gᵣ = w − yᵣ"
          : s === 3
            ? "ḡ = (" + grads.join(" + ") + ") / " + ranks + " = " + mean
            : "w ← 1 − " + lr + " × (" + mean + ") = " + updated,
      diagrams: [
        {
          title: "每个副本持有的数据",
          columns: ["标签 y", "参数 w", "本步损失", "梯度缓存"],
          rows: targets.map((y, i) => ({
            label: "rank " + i,
            cells: [
              y,
              cell(s === 4 ? updated : 1, s === 4),
              s >= 1 ? (1 - y) ** 2 / 2 : "—",
              cell(s < 2 ? "—" : s === 2 ? grads[i] : mean, s === 2 || s === 3),
            ],
          })),
        },
      ],
      metrics: [
        ["全局批大小", ranks],
        ["本地批大小", 1],
        ["更新次数", s === 4 ? 1 : 0],
      ],
    }));
  },
};

const moe: Simulation = {
  title: "路由偏斜如何改变专家负载？",
  prompt:
    "提高 E0 的偏置，再减小专家容量。观察被拒绝的分派与跨 rank 流量是否同时增加。",
  assumptions:
    "8 个 token，按顺序到达，编号 0–3 来自 rank 0，其余来自 rank 1。E0、E1 在 rank 0，E2、E3 在 rank 1。固定 logits，分数并列时取较小专家编号。容量按分派计，超额分派跳过；只计接受的 token→expert 路径。",
  source: [
    "Switch Transformers · 条件计算与专家容量",
    "https://arxiv.org/abs/2101.03961",
  ],
  knobs: [
    knob("top", "每个 token 选择 top-k", [1, 2], 1),
    knob("bias", "E0 的 logit 偏置", [0, 2, 6], 0),
    knob("capacity", "每位专家的容量", [1, 2, 4, 8], 2, "分派"),
  ],
  frames: ({ top, bias, capacity }) => {
    const loads = [0, 0, 0, 0];
    const traffic = [
      [0, 0],
      [0, 0],
    ];
    let dropped = 0;
    const output: Frame[] = [];
    for (let s = 0; s <= 8; s++) {
      const token = Math.max(0, s - 1);
      const origin = Math.floor(token / 4);
      const scores = seq(4).map(
        (e) => 4 - ((e - (token % 4) + 4) % 4) + (e === 0 ? bias : 0),
      );
      const chosen = seq(4)
        .sort((a, b) => scores[b] - scores[a] || a - b)
        .slice(0, top);
      const decisions = seq(4).map(() => "—");
      if (s > 0) {
        chosen.forEach((e) => {
          if (loads[e] === capacity) {
            dropped++;
            decisions[e] = "容量已满";
          } else {
            loads[e]++;
            traffic[origin][Math.floor(e / 2)]++;
            decisions[e] = "接收";
          }
        });
      }
      output.push({
        title: s ? "分派 token " + token + " · 来源 rank " + origin : "专家队列为空",
        explanation: s
          ? "先按分数选出 " +
            top +
            " 位专家，再分别检查容量。表格对角线记录本地分派，非对角线记录需要跨 rank 搬运的分派。"
          : "初始表格展示 token 0 的候选分数。单步执行后可以看到专家是否接收，以及对应的队列和路由计数。",
        formula:
          "累计候选 = " +
          s +
          " × " +
          top +
          " = " +
          s * top +
          "；接受 = 候选 − 被拒 = " +
          (s * top - dropped),
        diagrams: [
          {
            title: "专家选择与队列",
            columns: ["E0", "E1", "E2", "E3"],
            rows: [
              { label: "当前 logits", cells: scores },
              {
                label: "本步决策",
                cells: decisions.map((v, i) => cell(v, s > 0 && chosen.includes(i))),
              },
              { label: "已用 / 容量", cells: loads.map((v) => v + " / " + capacity) },
            ],
          },
          {
            title: "累计分派数 · 从来源到目标",
            columns: ["目标 rank 0", "目标 rank 1"],
            rows: traffic.map((row, i) => ({
              label: "来源 rank " + i,
              cells: [...row],
            })),
          },
        ],
        metrics: [
          ["接受分派", s * top - dropped],
          ["被拒分派", dropped],
          ["跨 rank 分派", traffic[0][1] + traffic[1][0]],
        ],
      });
    }
    return output;
  },
};

export const distributedSimulations = { ring, parallelism, moe };
