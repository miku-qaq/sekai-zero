import {
  cell,
  knob,
  seq,
  type Frame,
  type Simulation,
} from "./infra-simulation-model.ts";

const collectives: [string, string] = [
  "NCCL · 集合通信的输入和输出布局",
  "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/usage/collectives.html",
];
const missing = "—";
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const rounded = (value: number) => Number(value.toFixed(6));
const vector = (values: number[]) => "[" + values.map(rounded).join(", ") + "]";

const tree: Simulation = {
  title: "沿树归约，再沿原边广播",
  prompt: "把 rank 数翻倍，观察消息总数和关键路径轮数如何变化。",
  assumptions:
    "rank 数为 2 的幂。以 rank 0 为根，按距离翻倍的二项树收拢，再逆序广播。每条边携带完整等长 int32 张量，表内只写第一个元素。此处使用单树演示，NCCL 还可使用双树等实现。",
  source: [
    "NVIDIA · Tree AllReduce",
    "https://developer.nvidia.com/blog/massively-scale-deep-learning-training-nccl-2-4/",
  ],
  knobs: [
    knob("ranks", "rank 数 P", [2, 4, 8], 4),
    knob("words", "每条消息元素数", [1, 4, 16], 4),
  ],
  frames: ({ ranks, words }) => {
    const values: (number | null)[] = seq(ranks).map((r) => r + 1);
    const depth = Math.log2(ranks);
    let messages = 0;
    return seq(2 * depth + 1).map((step) => {
      const ascending = step <= depth;
      const stride = ascending ? 2 ** (step - 1) : 2 ** (2 * depth - step);
      const incoming: (number | null)[] = seq(ranks).map(() => null);
      const edges: string[] = [];
      if (step > 0) {
        for (let parent = 0; parent < ranks; parent += 2 * stride) {
          const child = parent + stride;
          const from = ascending ? child : parent;
          const to = ascending ? parent : child;
          if (ascending) {
            values[parent] = Number(values[parent]) + Number(values[child]);
            values[child] = null;
          } else {
            values[child] = values[parent];
          }
          incoming[to] = from;
          edges.push(from + " → " + to);
          messages++;
        }
      }
      return {
        title: step
          ? (ascending ? "归约" : "广播") +
            " · 第 " +
            (ascending ? step : step - depth) +
            " 轮"
          : "各 rank 持有初值",
        explanation: step
          ? "本轮边为 " +
            edges.join("，") +
            "。空格表示该 rank 已交出本轮所需的部分和。"
          : "rank r 的各个元素取值 r+1。随时可以用整数和核对根的结果。",
        formula: "关键路径 = 2 log₂P 轮；全组发送 = 2(P−1) 条完整消息",
        diagrams: [
          {
            title: "归约与广播后的有效缓冲区",
            columns: ["当前值", "本轮发送者"],
            rows: values.map((v, r) => ({
              label: "rank " + r,
              cells: [cell(v ?? missing, incoming[r] !== null), incoming[r] ?? missing],
            })),
          },
        ],
        metrics: [
          ["累计消息数", messages],
          ["累计发送字节", messages * words * 4],
          ["已完成轮数", step],
        ],
      };
    });
  },
};

const pairwiseDescriptions = {
  "all-gather": [
    "All-Gather",
    "每个源 rank 提供一个独立块。目的端按源 rank 排列收到的块。",
    "x[s] = 10(s+1)；out[d,s] = x[s]",
  ],
  "reduce-scatter": [
    "Reduce-Scatter",
    "每个源有 P 个块。目的 rank d 把各源专属于 d 的块逐元素求和，最终只持有自己的一个和。",
    "x[s,d] = 10(s+1)+d；out[d] = Σₛ x[s,d]",
  ],
  "all-to-all": [
    "All-to-All",
    "每个源有 P 个不同的块，各目的端按源编号排列发给自己的块。",
    "x[s,d] = 10(s+1)+d；out[d,s] = x[s,d]",
  ],
};

function pairwise(kind: keyof typeof pairwiseDescriptions): Simulation {
  const [name, behavior, formula] = pairwiseDescriptions[kind];
  return {
    title: name + " 的每个块落在哪里？",
    prompt: "依次定位 rank 0 的本地块以及来自最后一个 rank 的块，再核对输出。",
    assumptions:
      behavior +
      " 用逐对直达的循环排程讲解等长 int32 数据，每个方向每轮发送一块；第 0 轮本地复制。表格记录每块首元素。实际通信库会按拓扑选算法。",
    source: collectives,
    knobs: [
      knob("ranks", "rank 数 P", [2, 3, 4], 4),
      knob("words", "每块元素数", [1, 4, 16], 4),
    ],
    frames: ({ ranks, words }) =>
      seq(ranks + 1).map((step) => {
        const contributions = seq(ranks).map((dst) =>
          seq(ranks).map((src) => {
            const round = (dst - src + ranks) % ranks;
            const value = 10 * (src + 1) + (kind === "all-gather" ? 0 : dst);
            return cell(round < step ? value : missing, round === step - 1);
          }),
        );
        const isSum = kind === "reduce-scatter";
        return {
          title:
            step === 0
              ? "清空接收布局"
              : step === 1
                ? "接收本地块"
                : "远端交换 · 第 " + (step - 1) + " 轮",
          explanation:
            (step > 1
              ? "本轮源 s 向 (s+" +
                (step - 1) +
                ") mod P 发送；rank 0 收到 rank " +
                (ranks - step + 1) +
                " 的块。"
              : behavior) +
            (isSum ? " 为方便逐项核对，表中保留了贡献明细；实际实现可边收边加。" : ""),
          formula,
          diagrams: [
            {
              title: isSum ? "按源展开的加数及目的端累加器" : "按源展开的接收缓冲区",
              columns: [
                ...seq(ranks).map((r) => "源 " + r),
                ...(isSum ? ["累加和"] : []),
              ],
              rows: contributions.map((cells, d) => ({
                label: "目的 " + d,
                cells: [
                  ...cells,
                  ...(isSum
                    ? [sum(cells.map((c) => (typeof c.text === "number" ? c.text : 0)))]
                    : []),
                ],
              })),
            },
          ],
          metrics: [
            ["每 rank 已收块数（含本地）", step],
            ["每 rank 远端发送字节", Math.max(0, step - 1) * words * 4],
          ],
        };
      }),
  };
}

const hierarchy: Simulation = {
  title: "两台机器间的分层归约与分块重叠",
  prompt: "找出首个完成的块。改变跨机交换时长，比较串行与分块流水的最后完成时刻。",
  assumptions:
    "节点 A 有 rank 0、1，节点 B 有 rank 2、3。各节点先沿本地链路把块归约到组长，两组长双向互发部分和并各自相加，再向本地另一个 rank 广播。机内汇入和广播占用独立的相反方向，跨机链路全双工。忽略启动、路由和拷贝争用；每块固定一个 int32。",
  source: [
    "NVIDIA · UCC 分层 AllReduce 的 RAB 算法",
    "https://docs.nvidia.com/multi-node-nvlink-systems/multi-node-tuning-guide/ucx.html",
  ],
  knobs: [
    knob("chunks", "每 rank 的块数", [1, 2, 4], 2),
    knob("remote", "跨机阶段耗时", [1, 2, 4], 2, "槽"),
    knob("overlap", "流水（0 关 / 1 开）", [0, 1], 1),
  ],
  frames: ({ chunks, remote, overlap }) => {
    const schedule = seq(chunks).map((c) => {
      const begin = overlap ? c : c * (remote + 2);
      const exchange = overlap ? 1 + c * remote : begin + 1;
      return {
        begin,
        exchange,
        broadcast: exchange + remote,
        end: exchange + remote + 1,
      };
    });
    const end = schedule[chunks - 1].end;
    return seq(end + 1).map((t) => {
      const delivered = schedule.filter((s) => t >= s.broadcast).length;
      const complete = schedule.filter((s) => t >= s.end).length;
      return {
        title: "时间槽边界 t = " + t,
        explanation:
          "各格按刚完成的阶段显示结果。两组初值分别是 (1+c, 2+c) 和 (3+c, 4+c)，c 为块号。组长交换结束后都能求得完整和，广播完成才可释放这一块。",
        formula: "串行耗时 = C(1+R+1)；理想流水耗时 = 1+R+1+(C−1)max(1,R,1)",
        diagrams: [
          {
            title: "每一块当前的阶段和数据",
            columns: [
              "阶段",
              "A 机内和",
              "B 机内和",
              "两组长的全局和",
              "四个 rank 的全局和",
            ],
            rows: schedule.map((s, c) => {
              const phase =
                t < s.begin
                  ? "等待"
                  : t < s.begin + 1
                    ? "本地归约"
                    : t < s.exchange
                      ? "等待跨机"
                      : t < s.broadcast
                        ? "跨机交换"
                        : t < s.end
                          ? "本地广播"
                          : "完成";
              return {
                label: "块 " + c,
                cells: [
                  phase,
                  t >= s.begin + 1 ? 3 + 2 * c : missing,
                  t >= s.begin + 1 ? 7 + 2 * c : missing,
                  t >= s.broadcast ? 10 + 4 * c : missing,
                  t >= s.end ? 10 + 4 * c : missing,
                ],
              };
            }),
          },
        ],
        metrics: [
          ["全部完成时刻", end],
          ["已完成块", complete],
          ["已完成的双向跨机载荷（B）", delivered * 8],
        ],
      };
    });
  },
};

const tensorParallel: Simulation = {
  title: "把 MLP 的两个矩阵沿着同一隐藏轴切开",
  prompt: "按隐藏特征切成 1、2 或 4 片。观察 ReLU 在哪里执行、哪些部分和必须相加。",
  assumptions:
    "一个 token，输入 [x,1]，隐藏宽度 4，输出宽度 2。W₁ 的两行是 [1,−1,2,1]、[0,2,−2,−3]，W₂ 的四行是 [1,2]、[−1,2]、[3,−1]、[2,1]。第一层按列切，第二层按行切，输入和最终输出在 TP 组内复制。激活采用 ReLU。",
  source: ["Megatron-LM · 层内张量并行", "https://arxiv.org/abs/1909.08053"],
  knobs: [
    knob("tp", "TP 组大小", [1, 2, 4], 2),
    knob("x", "输入的第一维", [-1, 1, 3], 1),
  ],
  frames: ({ tp, x }) => {
    const first = [x, 2 - x, 2 * x - 2, x - 3];
    const weights = [
      [1, 2],
      [-1, 2],
      [3, -1],
      [2, 1],
    ];
    const shards = seq(tp).map((rank) => {
      const ids = seq(4 / tp).map((i) => (rank * 4) / tp + i);
      const z = ids.map((j) => first[j]);
      const a = z.map((v) => Math.max(0, v));
      return {
        ids,
        z,
        a,
        partial: seq(2).map((k) => sum(ids.map((j, i) => a[i] * weights[j][k]))),
      };
    });
    const output = seq(2).map((k) => sum(shards.map((s) => s.partial[k])));
    return [
      "划分隐藏特征",
      "计算 W₁ 的列分片",
      "就地执行 ReLU",
      "计算 W₂ 的行分片",
      "对输出部分和求和",
    ].map((title, step) => ({
      title,
      explanation: [
        "每个 rank 得到同一输入，只持有自己负责的隐藏特征对应的参数。",
        "每个 rank 算出自己的隐藏通道子向量。",
        "逐元素非线性只用本地值。",
        "各分片都贡献一个两维向量，单独一片只覆盖隐藏轴的一部分。",
        "各 rank 得到相同输出，TP=1 时本地和已经完整。",
      ][step],
      formula: "aⱼ = ReLU(x·W₁[0,j] + W₁[1,j])； yₖ = Σᵣ Σⱼ∈Jᵣ aⱼ W₂[j,k]",
      diagrams: [
        {
          title: "按 rank 列出前向中间量",
          columns: ["隐藏维编号", "投影 z", "激活 a", "局部输出", "完整输出"],
          rows: shards.map((s, r) => ({
            label: "rank " + r,
            cells: [
              vector(s.ids),
              step >= 1 ? vector(s.z) : missing,
              step >= 2 ? vector(s.a) : missing,
              step >= 3 ? vector(s.partial) : missing,
              step >= 4 ? vector(output) : missing,
            ],
          })),
        },
      ],
      metrics: [
        ["每 rank 隐藏宽度", 4 / tp],
        ["跨 rank 归约的逻辑元素数", step === 4 && tp > 1 ? 2 : 0],
      ],
    }));
  },
};

const checkpoint: Simulation = {
  title: "按段重算激活，再逐层反传",
  prompt:
    "同一条六层链用不同间隔保存检查点，比较前向末尾的驻留量、反向峰值和最终输入梯度。",
  assumptions:
    "标量确定性链 yᵢ=tanh(yᵢ₋₁+i/10)，y₀=0.25，损失为 y₆。分段边界含输入和输出。反向每段只重算缺失的输出一次，再逆序释放。计数是在各操作结束时仍存活的激活，不含算子内部临时值、梯度及分配器。",
  source: [
    "Chen 等 · Training Deep Nets with Sublinear Memory Cost",
    "https://arxiv.org/abs/1604.06174",
  ],
  knobs: [knob("interval", "保存检查点的层间隔", [1, 2, 3, 6], 2)],
  frames: ({ interval }) => {
    const values = new Map<number, number>([[0, 0.25]]);
    const frames: Frame[] = [];
    let replay = 0,
      peak = 1,
      gradient = 1,
      gradientLayer = 6;
    function record(
      title: string,
      explanation: string,
      layer: number,
      backward: boolean,
    ) {
      peak = Math.max(peak, values.size);
      frames.push({
        title,
        explanation,
        formula: "gᵢ₋₁ = gᵢ (1−yᵢ²)；g₆=1",
        diagrams: [
          {
            title: "各层输出的驻留情况",
            columns: seq(7).map((i) => "y" + i),
            rows: [
              {
                label: "激活值",
                cells: seq(7).map((i) =>
                  cell(values.has(i) ? rounded(values.get(i)!) : missing, i === layer),
                ),
              },
              {
                label: "存储策略",
                cells: seq(7).map((i) => (i % interval === 0 ? "边界" : "段内")),
              },
            ],
          },
        ],
        metrics: [
          ["当前驻留值", values.size],
          ["迄今峰值", peak],
          ["累计重算层数", replay],
          ["梯度所处层", backward ? gradientLayer : missing],
          ["该层梯度", backward ? rounded(gradient) : missing],
        ],
      });
    }
    record("保存输入", "先保留 y₀，前向从这里开始。", 0, false);
    for (let i = 1; i <= 6; i++) {
      values.set(i, Math.tanh(values.get(i - 1)! + i / 10));
      if ((i - 1) % interval !== 0) values.delete(i - 1);
      record(
        "前向 · 第 " + i + " 层",
        "生成这一层输出。上一层已经完成最后一次前向读取，属于段内的旧激活可以释放。",
        i,
        false,
      );
    }
    for (let end = 6; end > 0; end -= interval) {
      const start = end - interval;
      for (let i = start + 1; i < end; i++) {
        values.set(i, Math.tanh(values.get(i - 1)! + i / 10));
        replay++;
        record(
          "从边界重算 · 第 " + i + " 层",
          "以本段左端已保存的激活起步，在执行本段反向前恢复其缺失值。",
          i,
          true,
        );
      }
      for (let i = end; i > start; i--) {
        const output = values.get(i)!;
        gradient *= 1 - output * output;
        gradientLayer = i - 1;
        values.delete(i);
        record(
          "反向 · 第 " + i + " 层",
          "用本层输出计算输入梯度，随后释放本层输出；表格是释放后的状态。",
          i,
          true,
        );
      }
    }
    return frames;
  },
};

const ringAttention: Simulation = {
  title: "让 KV 块绕环，在线合并 Softmax",
  prompt:
    "每个 rank 跟踪一个查询。打开因果遮罩，找出完全被屏蔽的远端块，再检查所有访问结束后的归一化结果。",
  assumptions:
    "单头、标量、无 dropout。每个 rank r 持有位置 2r 与 2r+1 的两个 KV，只展示本地位置 2r+1 的查询 q=(r+1)/2。位置 j 的 k=j−2、v=(j mod 3)−1。每轮从前驱接块，先处理本地块，共 P 轮。统一的 logit 偏置用于检验稳定性，未模拟通信耗时。",
  source: [
    "Liu 等 · Ring Attention with Blockwise Transformers",
    "https://arxiv.org/abs/2310.01889",
  ],
  knobs: [
    knob("ranks", "上下文并行度", [2, 4], 2),
    knob("causal", "因果遮罩（0 关 / 1 开）", [0, 1], 1),
    knob("bias", "所有 logit 的公共偏置", [0, 1000], 0),
  ],
  frames: ({ ranks, causal, bias }) => {
    const states = seq(ranks).map(() => ({
      max: -Infinity,
      denom: 0,
      numer: 0,
      seen: 0,
    }));
    return seq(ranks + 1).map((step) => {
      const rows = states.map((state, r) => {
        const owner = (r - step + 1 + ranks) % ranks;
        const query = (r + 1) / 2;
        const positions = step
          ? [2 * owner, 2 * owner + 1].filter((j) => !causal || j <= 2 * r + 1)
          : [];
        if (positions.length) {
          const scores = positions.map((j) => query * (j - 2) + bias);
          const nextMax = Math.max(state.max, ...scores);
          const oldScale = Math.exp(state.max - nextMax);
          const weights = scores.map((score) => Math.exp(score - nextMax));
          state.denom = oldScale * state.denom + sum(weights);
          state.numer =
            oldScale * state.numer +
            sum(positions.map((j, i) => weights[i] * ((j % 3) - 1)));
          state.max = nextMax;
          state.seen += positions.length;
        }
        return {
          label: "rank " + r,
          cells: [
            step ? owner : missing,
            positions.length,
            state.seen,
            Number.isFinite(state.max) ? rounded(state.max) : "−∞",
            rounded(state.denom),
            rounded(state.numer),
            state.denom ? rounded(state.numer / state.denom) : missing,
          ],
        };
      });
      return {
        title:
          step === 0
            ? "建立每个查询的空累加器"
            : step === 1
              ? "处理本地 KV 块"
              : "接收并处理远端 KV · 第 " + (step - 1) + " 跳",
        explanation:
          "加入当前块前，先用新的最大分数把旧分母与旧加权和重新缩放，再累加当前有效位置的贡献。整块被遮住时保持所有旧统计量。",
        formula:
          "m′=max(m,max s)； l′=exp(m−m′)l+Σexp(s−m′)； u′=exp(m−m′)u+Σexp(s−m′)v； O=u′/l′",
        diagrams: [
          {
            title: "各查询的在线归一化统计量",
            columns: [
              "KV 源 rank",
              "本块有效位置",
              "累计位置",
              "最大分数 m",
              "分母 l",
              "加权和 u",
              "输出 O",
            ],
            rows,
          },
        ],
        metrics: [
          ["每 rank 已访问块数", step],
          ["每 rank 远端收块数", Math.max(0, step - 1)],
        ],
      };
    });
  },
};

const fsdp: Simulation = {
  title: "FSDP 的参数展开、再分片与更新",
  prompt: "观察同一层前向和反向之间的参数视图，以及 SGD 时每个 rank 负责的梯度区间。",
  assumptions:
    "一个四参数线性层，初始 w=[1,2,−1,0]。每 rank 一个样本，xᵣⱼ=1[r≡j mod P]+j/4，局部损失 ½(xᵣ·w)²，目标取样本平均。采用 FULL_SHARD 和无动量 SGD，省略 prefetch、通信临时区和混合精度。表中为逻辑参数视图。",
  source: ["PyTorch 2.9 · FULL_SHARD", "https://docs.pytorch.org/docs/2.9/fsdp.html"],
  knobs: [
    knob("ranks", "分片组大小", [2, 4], 2),
    knob("lr", "SGD 学习率", [0.125, 0.25, 0.5], 0.25),
  ],
  frames: ({ ranks, lr }) => {
    const weights = [1, 2, -1, 0],
      width = 4 / ranks;
    const inputs = seq(ranks).map((r) =>
      seq(4).map((j) => Number(j % ranks === r) + j / 4),
    );
    const predictions = inputs.map((x) => sum(x.map((v, j) => v * weights[j])));
    const local = inputs.map((x, r) => x.map((v) => predictions[r] * v));
    const mean = seq(4).map((j) => sum(local.map((row) => row[j])) / ranks);
    const next = weights.map((w, j) => w - lr * mean[j]);
    return [
      "初始仅持有本地参数片",
      "前向 All-Gather",
      "计算前向并重新分片",
      "反向前再次 All-Gather",
      "求出各样本的完整局部梯度",
      "Reduce-Scatter 得到均值梯度片",
      "本地 SGD 更新",
    ].map((title, step) => {
      const full = step === 1 || step === 3 || step === 4;
      return {
        title,
        explanation: [
          "每个 rank 只负责连续的一段参数。",
          "从所有分片还原本层权重，以便消费本地样本。",
          "留下本地预测值供反向使用，释放展开的参数视图。",
          "FULL_SHARD 在反向前重新展开参数。若继续向输入传播，dX 会用到这些权重；本例表格跟踪的是参数梯度。",
          "从本 rank 的损失得到四个梯度贡献。",
          "在各样本间求和、按 P 归一化，把每个参数的均值送给其所有者。",
          "每个所有者使用同一学习率更新自己的参数。拼接最后四个值即可与单进程对照。",
        ][step],
        formula: "gⱼ = (Σᵣ (xᵣ·w)xᵣⱼ)/P； w′ⱼ=wⱼ−ηgⱼ",
        diagrams: [
          {
            title: "每个 rank 的实际数值与所有权",
            columns: ["负责的 j", "参数视图", "本地输入", "预测", "本地或分片梯度"],
            rows: inputs.map((x, r) => {
              const start = r * width,
                end = start + width;
              return {
                label: "rank " + r,
                cells: [
                  vector(seq(width).map((i) => start + i)),
                  vector(
                    full ? weights : (step === 6 ? next : weights).slice(start, end),
                  ),
                  vector(x),
                  step >= 2 ? rounded(predictions[r]) : missing,
                  step < 4
                    ? missing
                    : vector(step === 4 ? local[r] : mean.slice(start, end)),
                ],
              };
            }),
          },
        ],
        metrics: [
          ["每 rank 可见参数数", full ? 4 : width],
          ["累计参数 All-Gather 次数", Number(step >= 1) + Number(step >= 3)],
          ["已执行 Reduce-Scatter", Number(step >= 5)],
        ],
      };
    });
  },
};

const mesh: Simulation = {
  title: "从一个物理 rank 找到它的三个并行组",
  prompt: "将最慢变化的逻辑轴从 PP 换为 TP，对照同一个 rank 的通信组与节点边界。",
  assumptions:
    "两节点各四卡，物理 rank 连续编号。DP、TP、PP 均为 2。布局 0 使用 rank=4·pp+2·dp+tp，布局 1 使用 rank=4·tp+2·dp+pp。每个轴组固定其余两维，展示的是逻辑成员关系。",
  source: [
    "PyTorch · DeviceMesh",
    "https://docs.pytorch.org/tutorials/recipes/distributed_device_mesh.html",
  ],
  knobs: [
    knob("rank", "选中的物理 rank", seq(8), 0),
    knob("layout", "布局（0 为 PP 跨机，1 为 TP 跨机）", [0, 1], 0),
  ],
  frames: ({ rank, layout }) => {
    const coordinates = seq(8).map((r) => ({
      node: Math.floor(r / 4),
      dp: Math.floor(r / 2) % 2,
      tp: layout ? Math.floor(r / 4) : r % 2,
      pp: layout ? r % 2 : Math.floor(r / 4),
    }));
    const axes = ["dp", "tp", "pp"] as const;
    return seq(4).map((step) => {
      const axis = axes[step - 1];
      const group = seq(8).filter((r) =>
        step === 0
          ? r === rank
          : axes.every((a) => a === axis || coordinates[r][a] === coordinates[rank][a]),
      );
      return {
        title: step ? "沿 " + axis.toUpperCase() + " 轴找组员" : "定位物理设备",
        explanation: step
          ? "保持另外两维不动，逐行找出只在本轴不同的设备。节点编号告诉你，这次逻辑通信是否穿过机间链路。"
          : "先在八张卡的坐标中找到选中的 rank。每台节点包含连续四个 rank。",
        formula: layout ? "rank = 4·tp + 2·dp + pp" : "rank = 4·pp + 2·dp + tp",
        diagrams: [
          {
            title: "逻辑坐标、物理节点与组成员",
            columns: ["节点", "DP", "TP", "PP", "当前组"],
            rows: coordinates.map((c, r) => ({
              label: "rank " + r,
              cells: [
                c.node,
                c.dp,
                c.tp,
                c.pp,
                cell(group.includes(r) ? "成员" : missing, group.includes(r)),
              ],
            })),
          },
        ],
        metrics: [
          ["选中 rank", rank],
          ["当前组人数", group.length],
          ["涉及物理节点数", new Set(group.map((r) => coordinates[r].node)).size],
        ],
      };
    });
  },
};

const estimator: Simulation = {
  title: "从一个训练步估算 MFU 与逻辑显存",
  prompt:
    "增大本地 batch 或 DP 度，分别观察每 rank 的激活字节数、全局 token 数与模型 FLOPs。",
  assumptions:
    "教学设备的每卡稠密 BF16 峰值取 100 TFLOP/s。普通 DP、10⁹ 个参与矩阵乘的参数、序列长 512，每次更新一个微批。采用 6N FLOP/token 的近似，省略 attention 分数矩阵与非矩阵乘运算。BF16 权重和梯度各 2 B/参数，FP32 主权重及 Adam 两个矩各 4 B/参数。假设每个本地样本需保存 16 MiB 激活。状态按教学生命周期分配，排除缓存分配器、通信与临时工作区。",
  source: ["PaLM · 附录 B 的 MFU 口径", "https://arxiv.org/html/2204.02311"],
  knobs: [
    knob("dp", "数据并行卡数", [1, 2, 4], 2),
    knob("batch", "每 rank 的样本数", [1, 2, 4], 2),
    knob("milliseconds", "给定的整步耗时", [250, 500, 1000], 500, "ms"),
  ],
  frames: ({ dp, batch, milliseconds }) => {
    const tokens = dp * batch * 512,
      flops = tokens * 6e9;
    const mfu = flops / (milliseconds / 1000) / (dp * 100e12);
    let peak = 0;
    return [
      "权重与优化器状态就绪",
      "前向结束，保留激活",
      "反向开始，分配整层梯度缓冲",
      "反向结束，释放激活",
      "完成优化器更新，核算整步",
    ].map((title, step) => {
      const act = step === 1 || step === 2 ? batch * 16 * 2 ** 20 : 0;
      const grad = step === 2 || step === 3 ? 2e9 : 0;
      const bytes = [2e9, 4e9, 8e9, act, grad];
      const total = sum(bytes);
      peak = Math.max(peak, total);
      return {
        title,
        explanation:
          step === 4
            ? "用给定整步耗时核算有效吞吐。MFU 以模型所需 FLOP 作分子。更换精度或加入注意力项时，应重算实际模型与所用设备的同口径峰值。"
            : "表中只列这一步仍存活的逻辑张量。将各项字节数相加，再与此前步骤比较得到迄今峰值。",
        formula:
          "tokens = DP·B·512； 模型 FLOP ≈ 6N·tokens； MFU ≈ FLOP / (t·DP·100×10¹²)",
        diagrams: [
          {
            title: "每 rank 的逻辑存储构成",
            columns: ["权重 B", "主权重 B", "Adam 矩 B", "激活 B", "梯度 B"],
            rows: [{ label: "字节数", cells: bytes }],
          },
        ],
        metrics: [
          ["每 rank 当前字节", total],
          ["每 rank 迄今峰值字节", peak],
          ["全局有效 token", tokens],
          ["模型 FLOP", step === 4 ? flops : missing],
          ["估算 MFU (%)", step === 4 ? rounded(100 * mfu) : missing],
        ],
      };
    });
  },
};

export const networkSimulations: Record<string, Simulation> = {
  "tree-allreduce": tree,
  "all-gather": pairwise("all-gather"),
  "reduce-scatter": pairwise("reduce-scatter"),
  "all-to-all": pairwise("all-to-all"),
  "hierarchical-overlap": hierarchy,
  "tensor-parallel": tensorParallel,
  "activation-checkpoint": checkpoint,
  "ring-attention": ringAttention,
  "fsdp-step": fsdp,
  "device-mesh": mesh,
  "mfu-memory": estimator,
};

export const networkLessons: Record<string, string> = {
  "tree-allreduce": "collectives",
  "all-gather": "collectives",
  "reduce-scatter": "collectives",
  "all-to-all": "collectives",
  "hierarchical-overlap": "communication-tail",
  "tensor-parallel": "parallel-strategies",
  "activation-checkpoint": "parallel-strategies",
  "ring-attention": "sequence-context",
  "fsdp-step": "zero-fsdp",
  "device-mesh": "parallel-folding",
  "mfu-memory": "roofline",
};
