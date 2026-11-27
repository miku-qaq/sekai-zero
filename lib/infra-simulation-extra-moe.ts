import {
  cell,
  knob,
  seq,
  type Frame,
  type Simulation,
} from "./infra-simulation-model.ts";

const fasterSource: [string, string] = [
  "FasterMoE · 专家 shadowing 与并发调度",
  "https://ppopp22.sigplan.org/details/PPoPP-2022-main-conference/20/FasterMoE-Modeling-and-Optimizing-Training-of-Large-Scale-Dynamic-Pre-Trained-Models",
];
const switchSource: [string, string] = [
  "Switch Transformers · 式 (4) 至 (6)",
  "https://jmlr.org/papers/v23/21-0998.html",
];
const total = (values: number[]) => values.reduce((a, b) => a + b, 0);
const round = (value: number) => Number(value.toFixed(6));

const placement: Simulation = {
  title: "专家复制与迁移何时收回搬运成本？",
  prompt:
    "改变 B 侧的热点持续时间。数到第几次更新，复制或迁移的累计跨卡发送量才少于原放置？",
  assumptions:
    "单专家初在 A，A 每步 64 个本地 token，B 的 token 数可调。一次远端路由包含前向去回与反向去回，每条均为 1024 个 BF16 元素。权重与梯度等大为 W，优化器常驻状态为 6W。教学复制策略保留 A 的优化器，每步 B→A 送梯度、A→B 送新权重；迁移一次搬走权重和优化器。统计两卡发送字节的总和，忽略元数据、计算负载、重叠与热点结束后的回迁。",
  source: fasterSource,
  knobs: [
    knob("remote", "B 每步 token 数", [64, 256, 512, 1024], 512),
    knob("weight", "权重 W", [1, 2, 4], 1, "MiB"),
    knob("steps", "热点持续更新数", [2, 4, 8, 16], 8),
  ],
  frames: ({ remote, weight, steps }) => {
    const remoteMiB = remote / 128;
    const localMiB = 64 / 128;
    // Return the first integer update with strictly smaller aggregate traffic.
    const firstWin = (initial: number, steady: number) =>
      steady >= remoteMiB ? "无" : Math.floor(initial / (remoteMiB - steady)) + 1;
    return [0, 1, steps].map((t): Frame => ({
      title: t === 0 ? "先建立新的所有权" : t === 1 ? "完成第一次更新" : "热点窗口结束",
      explanation: [
        "原放置没有搬运。复制首先把一份 W 发给 B。迁移把权重与优化器共 7W 发给 B，然后释放 A 的持久状态。",
        "原放置只为 B 的 token 付远端激活开销。复制由 A 汇总局部和远端梯度后更新，并将新权重发送给 B。迁移后 A 的 token 改为远端。",
        "比较累计字节，再检查副本是否满足显存限制。若为两块卡添了新的计算争用，字节优势与整步加速可能分离。",
      ][t === 0 ? 0 : t === 1 ? 1 : 2],
      formula:
        "每个远端 token 的训练有效载荷 = 4 × 1024 × 2 B = 8 KiB；总量 = 一次性成本 + 更新数 × 每步成本",
      diagrams: [
        {
          title: "累计模型流量 · 单位 MiB",
          columns: ["初始", "每步", "累计", "B 常驻状态"],
          rows: [
            { label: "保留 A", cells: [0, remoteMiB, round(t * remoteMiB), 0] },
            {
              label: "复制到 B",
              cells: [weight, 2 * weight, round(weight + t * 2 * weight), weight],
            },
            {
              label: "迁移至 B",
              cells: [
                7 * weight,
                localMiB,
                round(7 * weight + t * localMiB),
                7 * weight,
              ],
            },
          ],
        },
      ],
      metrics: [
        ["已更新步数", t],
        ["复制首次严格省字节", firstWin(weight, 2 * weight)],
        ["迁移首次严格省字节", firstWin(7 * weight, localMiB)],
      ],
    }));
  },
};

const sparse: Simulation = {
  title: "从专家路由生成块稀疏行索引",
  prompt:
    "哪些隐层激活块有有效元素？把每个块行的非零列写成 BCSR 的 row_ptr 和 col_idx。",
  assumptions:
    "Top-1 的 8 个输入已按专家重排。逻辑中间矩阵宽度为 4D，每个 token 只写所属专家的 D 个特征。各专家的行段和列段分别补齐到 B，非零块用 B×B 密集数组存储。只模拟索引与存储槽，真实 MegaBlocks 内核、索引格式与性能需单独检查。",
  source: [
    "MegaBlocks · Block-sparse computation",
    "https://proceedings.mlsys.org/paper_files/paper/2023/hash/5a54f79333768effe7e8927bcccffe40-Abstract-mlsys2023.html",
  ],
  knobs: [
    knob("block", "方块边长 B", [2, 4], 2),
    knob("width", "每个专家宽度 D", [2, 3, 4, 6], 3),
    knob("skew", "E1 移到 E0 的 token", [0, 1, 2, 3], 1),
  ],
  frames: ({ block, width, skew }) => {
    const counts = [3 + skew, 3 - skew, 2, 0];
    const columnBlocks = Math.ceil(width / block);
    const rowOwners = counts.flatMap(
      (n, e) => Array(Math.ceil(n / block)).fill(e) as number[],
    );
    const pointers = [0],
      indices: number[] = [];
    return seq(rowOwners.length + 1).map((row): Frame => {
      if (row) {
        const owner = rowOwners[row - 1];
        for (let j = 0; j < columnBlocks; j++) indices.push(owner * columnBlocks + j);
        pointers.push(indices.length);
      }
      const valid = counts.reduce(
        (sum, count, e) =>
          sum +
          width *
            Math.min(
              count,
              block * rowOwners.slice(0, row).filter((owner) => owner === e).length,
            ),
        0,
      );
      const allocated = indices.length * block * block;
      return {
        title: row ? "写入块行 " + (row - 1) + " 的列索引" : "先给每个专家分配列段",
        explanation: row
          ? "本行只连接 E" +
            rowOwners[row - 1] +
            " 的特征列。把这些块的列编号依次追加到 col_idx，再将累计块数写入 row_ptr 的下一项。"
          : "行指针由 0 开始。某专家没有接收 token 时没有块行，它的列段仍有稳定编号。",
        formula:
          "row_ptr[r+1] − row_ptr[r] = 第 r 个块行内的非零块数；有效元素总数 = 8D",
        diagrams: [
          {
            title: "各块行的非零列区间",
            columns: ["归属", "col_idx 区间", "实际块列号"],
            rows: rowOwners.map((e, i) => ({
              label: "块行 " + i,
              cells: [
                "E" + e,
                i < row ? pointers[i] + "…" + pointers[i + 1] + "（右开）" : "—",
                cell(
                  i < row
                    ? indices.slice(pointers[i], pointers[i + 1]).join(", ")
                    : "—",
                  i === row - 1,
                ),
              ],
            })),
          },
        ],
        metrics: [
          ["有效元素", valid],
          ["非零块", indices.length],
          ["已分配元素槽", allocated],
          ["块内填充", allocated - valid],
        ],
      };
    });
  },
};

const combine: Simulation = {
  title: "Top-k 的专家行怎样回到原 token？",
  prompt:
    "选一个发送前的路由副本。沿打包位置找到专家输出，再用原始行号和 gate 恢复 token 输出。",
  assumptions:
    "4 个 token 的输入标量依次为 1、2、3、4，两个 rank 各有两个 token，E0/E1 在 rank 0，E2/E3 在 rank 1。选择确定、无丢弃，Top-2 的两份权重和为 1。专家 e 的输出是 (e+1)x。表用全局行号展示所有权，不计通信头与填充。",
  source: [
    "Megatron-Core · token dispatcher 的置换与恢复",
    "https://github.com/NVIDIA/Megatron-LM/blob/c550cf6c41c31cd3ec72e05c25ea0c979f2b6631/megatron/core/transformer/moe/token_dispatcher.py",
  ],
  knobs: [
    knob("top", "每 token 专家数", [1, 2], 2),
    knob("shift", "首选专家编号偏移", [0, 1, 2, 3], 1),
    knob("gate", "Top-2 首选权重", [0.5, 0.75, 0.875], 0.75),
  ],
  frames: ({ top, shift, gate }) => {
    const routes = seq(4).flatMap((token) =>
      seq(top).map((choice) => {
        const expert = (token + shift + 2 * choice) % 4;
        return {
          token,
          expert,
          ordinal: token * top + choice,
          weight: top === 1 ? 1 : choice === 0 ? gate : 1 - gate,
        };
      }),
    );
    const packed = [...routes].sort(
      (a, b) => a.expert - b.expert || a.ordinal - b.ordinal,
    );
    const inverse = Array<number>(routes.length);
    packed.forEach((r, i) => {
      inverse[r.ordinal] = i;
    });
    const expertValues = packed.map((r) => (r.expert + 1) * (r.token + 1));
    const sums = seq(4).map(() => 0);
    routes.forEach((r) => {
      sums[r.token] += r.weight * expertValues[inverse[r.ordinal]];
    });
    const remote = routes.filter(
      (r) => Math.floor(r.token / 2) !== Math.floor(r.expert / 2),
    ).length;
    return ["展开路由副本", "按专家顺序打包", "执行本地专家", "逆置换并加权归并"].map(
      (title, stage): Frame => {
        const order = stage === 1 || stage === 2 ? packed : routes;
        return {
          title,
          explanation: [
            "每个 token 生成 k 个带原始序号的路由副本。Top-1 的权重固定为 1。",
            "交换和本地重排后，表按目标专家排列。记录每个原始序号在打包结果中出现的位置。",
            "每个专家只处理发给自己的 x。使用不同的专家函数，可以发现回程错位。",
            "对原始路由序号 r，先读取 packed[inverse[r]] 的输出，再乘其 gate 并 scatter-add 到原 token 行。",
          ][stage],
          formula: "y[t] = Σⱼ gate[t,j] × expert_output[inverse[t·k+j]]",
          diagrams: [
            {
              title: "路由记录",
              columns: ["原序号", "打包位置", "目标", "gate", "专家值"],
              rows: order.map((r) => ({
                label: "T" + r.token,
                cells: [
                  r.ordinal,
                  stage ? inverse[r.ordinal] : "—",
                  "E" + r.expert,
                  r.weight,
                  stage >= 2 ? expertValues[inverse[r.ordinal]] : "—",
                ],
              })),
            },
            {
              title: "恢复后的张量",
              columns: ["T0", "T1", "T2", "T3"],
              rows: [
                { label: "输出 y", cells: stage === 3 ? sums : seq(4).map(() => "—") },
              ],
            },
          ],
          metrics: [
            ["原始 token", 4],
            ["路由副本", routes.length],
            ["去程远端副本", remote],
            ["回程远端副本", remote],
          ],
        };
      },
    );
  },
};

const aux: Simulation = {
  title: "相同的 Top-1 计数，会有相同的均衡损失吗？",
  prompt:
    "对比均匀的路由与偏向 E0 的路由，再保持硬路由不变调整 gate 置信度。哪一项随之改变？",
  assumptions:
    "四个专家、八个 token、Top-1，全部接收。在每种路由中，入选专家的 softmax 概率固定为 p，其他三位各为 (1−p)/3。采用 Switch 的硬分派比例 f 与全概率均值 P，α 是均衡损失系数；本例未优化参数。",
  source: switchSource,
  knobs: [
    knob("hot", "从其他专家改派至 E0", [0, 2, 4, 6], 4, "份"),
    knob("confidence", "入选专家概率 p", [0.4, 0.7, 0.9], 0.7),
    knob("alpha", "系数 α", [0.01, 0.1, 1], 0.01),
  ],
  frames: ({ hot, confidence, alpha }) => {
    const balanced = seq(8).map((i) => i % 4);
    let redirects = 0;
    const skew = balanced.map((e) => {
      if (e !== 0 && redirects < hot) {
        redirects++;
        return 0;
      }
      return e;
    });
    return [1, 4, 8].map((count): Frame => {
      const stats = [balanced, skew].map((pattern) => {
        const selected = pattern.slice(0, count);
        const counts = seq(4).map(
          (e) => selected.filter((owner) => owner === e).length,
        );
        const f = counts.map((n) => n / count);
        const p = f.map(
          (freq) => freq * confidence + ((1 - freq) * (1 - confidence)) / 3,
        );
        const loss = 4 * total(f.map((value, e) => value * p[e]));
        return { counts, f, p, loss };
      });
      const diagrams = stats.map((s, i) => ({
        title: (i ? "偏斜路由" : "轮换路由") + " · 前 " + count + " 个 token",
        columns: ["E0", "E1", "E2", "E3"],
        rows: [
          { label: "入选次数", cells: s.counts },
          { label: "f 硬分派比例", cells: s.f.map(round) },
          { label: "P 概率均值", cells: s.p.map(round) },
        ],
      }));
      return {
        title: "统计前 " + count + " 个 token",
        explanation:
          "f 只看 argmax 的命中次数，P 使用每个 token 的四个软概率。改变 p 可以维持硬路由，同时改变非均匀路由的辅助项。实际反向对可微的概率路径传梯度，单个批次的指标不能直接预测长期训练质量。",
        formula: "fₑ = 命中数ₑ / T；Pₑ = Σₜ p(t,e) / T；Laux = α · 4 · Σₑ fₑPₑ",
        diagrams,
        metrics: [
          ["参与统计的 token", count],
          ["轮换 Laux", round(alpha * stats[0].loss)],
          ["偏斜 Laux", round(alpha * stats[1].loss)],
        ],
      };
    });
  },
};

type Job = { label: string; expert: number; start: number; end: number };

// One bidirectional link and one compute engine, both non-preemptive.
// Dispatches have link priority. The same expert order is used on both engines.
function schedule(counts: number[], speed: number, policy: number) {
  const order = seq(counts.length);
  const transfer = counts.map((n) => Math.ceil(n / 4));
  const compute = counts.map((n) => Math.ceil(n / speed));
  if (policy === 2) order.sort((a, b) => counts[b] - counts[a] || a - b);
  const link: Job[] = [];
  const engine: Job[] = [];
  let linkEnd = 0,
    computeEnd = 0;
  const dispatchEnd = Array<number>(counts.length);
  const computeEnds = Array<number>(counts.length);
  for (const e of order) {
    const end = linkEnd + transfer[e];
    link.push({ label: "发 E" + e, expert: e, start: linkEnd, end });
    linkEnd = end;
    dispatchEnd[e] = end;
  }
  if (policy === 0) computeEnd = linkEnd;
  for (const e of order) {
    const start = Math.max(computeEnd, dispatchEnd[e]);
    computeEnd = start + compute[e];
    engine.push({ label: "算 E" + e, expert: e, start, end: computeEnd });
    computeEnds[e] = computeEnd;
  }
  if (policy === 0) linkEnd = computeEnd;
  for (const e of order) {
    const start = Math.max(linkEnd, computeEnds[e]);
    linkEnd = start + transfer[e];
    link.push({ label: "还 E" + e, expert: e, start, end: linkEnd });
  }
  return { link, engine, end: linkEnd };
}

const overlap: Simulation = {
  title: "专家之间怎样流水重叠通信与计算？",
  prompt:
    "把 E2 设为热点。比较整批分派、逐专家流水和热点优先，找出空闲槽由数据依赖还是资源排队造成。",
  assumptions:
    "三个专家分别接收 4、2、h 个路由副本。一个非抢占双向链路供发出与返回共用，一个计算引擎执行专家函数。链路每槽传 4 份，计算每槽 c 份，按整槽取整。所有去程优先于回程，同一专家收齐输入后才开始计算。时间槽为教学成本单位。",
  source: fasterSource,
  knobs: [
    knob("hot", "E2 的路由副本", [2, 4, 8, 12], 8),
    knob("speed", "计算每槽处理份数", [1, 2, 4], 2),
    knob("policy", "策略（0 整批 · 1 流水 · 2 大专家先行）", [0, 1, 2], 1),
  ],
  frames: ({ hot, speed, policy }) => {
    const counts = [4, 2, hot];
    const schedules = [0, 1, 2].map((p) => schedule(counts, speed, p));
    const run = schedules[policy];
    const names = ["整批", "流水", "大专家先行"];
    return seq(run.end + 1).map((time): Frame => {
      const times = seq(Math.min(6, Math.max(1, time))).map(
        (i) => Math.max(0, time - 6) + i,
      );
      const at = (jobs: Job[], t: number) =>
        jobs.find((job) => job.start <= t && t < job.end)?.label ?? "空闲";
      const finished = counts.map(
        (_, e) => run.link.find((job) => job.label === "还 E" + e)!.end <= time,
      );
      return {
        title: names[policy] + " · 时刻 " + time,
        explanation:
          time === 0
            ? "可调策略共享同一批 token、传输总量和算力。表格预告第一个槽，尚无结果返回。"
            : "表中展示刚刚过去的最多六个槽。同一个专家必须先发、后算、再返回；不同专家能在链路与计算资源上并发推进。",
        formula: "每专家去程/回程各需 ceil(nₑ/4) 槽，计算需 ceil(nₑ/c) 槽",
        diagrams: [
          {
            title: "两项共享资源",
            columns: times.map((t) => t + "→" + (t + 1)),
            rows: [
              {
                label: "链路",
                cells: times.map((t) => cell(at(run.link, t), t === time - 1)),
              },
              {
                label: "计算",
                cells: times.map((t) => cell(at(run.engine, t), t === time - 1)),
              },
            ],
          },
          {
            title: "三种策略 · 相同工作量",
            columns: names,
            rows: [
              {
                label: "完成所需槽",
                cells: schedules.map((s, i) => cell(s.end, i === policy)),
              },
            ],
          },
        ],
        metrics: [
          ["当前时刻", time],
          ["总路由副本", total(counts)],
          ["已归还副本", total(counts.filter((_, e) => finished[e]))],
          ["当前策略总槽", run.end],
        ],
      };
    });
  },
};

export const extraMoeSimulations = {
  "expert-placement": placement,
  "sparse-blocks": sparse,
  "dispatch-combine": combine,
  "aux-loss": aux,
  "expert-overlap": overlap,
} satisfies Record<string, Simulation>;

export const extraMoeLessons: Record<string, string> = {
  "expert-placement": "parallel-folding",
  "sparse-blocks": "grouped-gemm",
  "dispatch-combine": "moe-routing",
  "aux-loss": "moe-routing",
  "expert-overlap": "communication-tail",
};
