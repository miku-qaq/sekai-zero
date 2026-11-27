import { cell, knob, seq, type Simulation } from "./infra-simulation-model.ts";

const pipeline: Simulation = {
  title: "GPipe 填充与排空时间线",
  prompt:
    "F0 表示微批 0 的前向，B0 表示它的反向。找到最后一个阶段首次执行 B 的时间槽，再跟着同一微批的梯度往回走。",
  assumptions:
    "同步 GPipe flush。每个阶段的前向和反向各占一个等长时间槽，本例反向按微批逆序执行。忽略复制、优化器、跨阶段通信延迟和重计算。",
  source: ["GPipe · 原始论文", "https://arxiv.org/abs/1811.06965"],
  knobs: [knob("p", "流水阶段", [2, 3, 4], 3), knob("m", "微批数", [1, 2, 4, 8], 4)],
  frames: ({ p, m }) => {
    const half = p + m - 1;
    const total = 2 * half;
    function operation(stage: number, slot: number) {
      if (slot < half) {
        const micro = slot - stage;
        return micro >= 0 && micro < m ? "F" + micro : "空闲";
      }
      const backwardSlot = slot - half - (p - 1 - stage);
      return backwardSlot >= 0 && backwardSlot < m
        ? "B" + (m - 1 - backwardSlot)
        : "空闲";
    }
    return seq(total).map((t) => {
      const start = Math.max(0, t - 5);
      const slots = seq(t - start + 1).map((i) => start + i);
      const rows = seq(p).map((stage) => ({
        label: "阶段 " + stage,
        cells: slots.map((slot) => {
          const op = operation(stage, slot);
          return cell(op, slot === t && op !== "空闲");
        }),
      }));
      return {
        title: (t < half ? "前向" : "反向") + " · 时间槽 " + (t + 1),
        explanation:
          t === half
            ? "最后一个阶段已经完成全部前向，现在开始处理最后一个微批的反向。相邻的上游阶段在下一个槽才得到它的输入梯度。"
            : "表头给出时间槽，左列给出物理阶段。选中格表示该阶段在当前槽执行的操作。同一微批的前向从上向下移动，反向从下向上移动。",
        formula: "全部时间槽 = 2(m+p−1)；每个阶段忙碌 2m 个槽",
        diagrams: [
          {
            title: "最近六个时间槽的阶段排程",
            columns: slots.map((slot) => slot + 1),
            rows,
          },
        ],
        metrics: [
          [
            "本槽工作阶段数",
            seq(p).filter((stage) => operation(stage, t) !== "空闲").length,
          ],
          ["全程空泡占比", (((p - 1) / half) * 100).toFixed(1) + "%"],
          ["全程时间槽", total],
        ],
      };
    });
  },
};

const grouped: Simulation = {
  title: "专家 token 数与 GEMM 分块",
  prompt:
    "共 16 份专家输入。从专家 1 向专家 0 移动几行，再调整 M 维的 tile 大小，观察空出的行槽。",
  assumptions:
    "四个专家，N、K 对齐且固定。只计 M 维所需的逻辑行槽。真实 kernel 的边缘谓词、矩阵指令形状、缓存、并发与通信均另计。",
  source: [
    "NVIDIA CUTLASS · Grouped Kernel Schedulers",
    "https://docs.nvidia.com/cutlass/latest/media/docs/cpp/grouped_scheduler.html",
  ],
  knobs: [
    knob("skew", "从专家 1 移至专家 0 的行数", [0, 1, 2, 3, 4], 2),
    knob("tile", "每块行数", [2, 4, 8], 4),
  ],
  frames: ({ skew, tile }) => {
    const loads = [4 + skew, 4 - skew, 4, 4];
    return seq(loads.length + 1).map((count) => {
      const processed = loads.slice(0, count);
      const tiles = processed.map((rows) => Math.ceil(rows / tile));
      const rows = processed.reduce((sum, v) => sum + v, 0);
      const slots = tiles.reduce((sum, v) => sum + v, 0) * tile;
      const current = count - 1;
      return {
        title: count ? "给专家 " + current + " 分块" : "先读取各专家的 M 维",
        explanation: count
          ? "专家 " +
            current +
            " 有 " +
            loads[current] +
            " 行；每块可容纳 " +
            tile +
            " 行，因此需 " +
            tiles[current] +
            " 块，空出 " +
            (tile * tiles[current] - loads[current]) +
            " 个行槽。"
          : "第一列是各专家的实际输入行数。单步执行后依次显示每位专家所需块数，第三列累计前先算出该专家边缘块的空行数。零行专家无需分块。",
        formula: "块数ₑ = ⌈Mₑ / Bₘ⌉；已分配行容量 = Bₘ · Σ 块数ₑ",
        diagrams: [
          {
            title: "专家的输入行与分块",
            columns: ["有效行", "块数", "空行槽"],
            rows: loads.map((v, i) => ({
              label: "专家 " + i,
              cells: [
                v,
                cell(i < count ? tiles[i] : "待计算", i === current),
                i < count ? tile * tiles[i] - v : "待计算",
              ],
            })),
          },
        ],
        metrics: [
          ["已处理有效行", rows],
          ["行容量", slots],
          ["未使用行槽", slots - rows],
        ],
      };
    });
  },
};

const contention: Simulation = {
  title: "关键路径上的两种通信",
  prompt:
    "均分链路和优先交换都要发送相同字节数。找到交换结束时刻，再看哪一条支路最后完成。",
  assumptions:
    "单条单位带宽链路，交换与归约同时就绪。交换工作量为 2 单位，归约至少 2 单位。有竞争时均分策略各获 0.5，优先策略将全部带宽分给交换。交换完成后，专家计算可与余下归约完全重叠。横轴单位是教学时间槽。",
  source: [
    "Lina · USENIX ATC 2023",
    "https://www.usenix.org/conference/atc23/presentation/li-jiamin",
  ],
  knobs: [
    knob("grad", "归约等效链路工作量", [2, 4, 6], 4, "单位"),
    knob("compute", "依赖交换的计算时长", [1, 2, 4], 2, "槽"),
  ],
  frames: ({ grad, compute }) => {
    const reductionEnd = grad + 2;
    const policies = [
      { label: "均分", exchangeRate: 0.5, exchangeEnd: 4 },
      { label: "交换优先", exchangeRate: 1, exchangeEnd: 2 },
    ];
    const stepTimes = policies.map((policy) =>
      Math.max(reductionEnd, policy.exchangeEnd + compute),
    );
    return seq(Math.max(...stepTimes) + 1).map((t) => ({
      title: "时间槽边界 " + t,
      explanation:
        t === 0
          ? "两项通信均已就绪，专家尚未得到输入。表中是到时刻 t 为止仍需完成的工作量。"
          : "在上一槽中发生变化的数值已标出。交换剩余为零时，专家才能在后续槽开始计算；归约和专家计算都归零时，这一策略完成整步。",
      formula: "Tstep = max(t归约完成, t交换完成 + C专家)",
      diagrams: [
        {
          title: "两种策略在当前时刻的剩余工作",
          columns: ["交换 · 链路单位", "归约 · 链路单位", "专家计算 · 槽"],
          rows: policies.map((policy) => {
            const sentExchange = Math.min(2, t * policy.exchangeRate);
            const sentGradient = Math.min(grad, t - sentExchange);
            const previous = Math.max(0, t - 1);
            const previousExchange = Math.min(2, previous * policy.exchangeRate);
            const previousGradient = Math.min(grad, previous - previousExchange);
            const remainingCompute = Math.max(
              0,
              compute - Math.max(0, t - policy.exchangeEnd),
            );
            return {
              label: policy.label,
              cells: [
                cell(2 - sentExchange, sentExchange > previousExchange),
                cell(grad - sentGradient, sentGradient > previousGradient),
                cell(
                  remainingCompute,
                  t > policy.exchangeEnd && t <= policy.exchangeEnd + compute,
                ),
              ],
            };
          }),
        },
      ],
      metrics: [
        ["均分模型步长", stepTimes[0]],
        ["交换优先模型步长", stepTimes[1]],
      ],
    }));
  },
};
export const trainingSimulations = { pipeline, grouped, contention };
