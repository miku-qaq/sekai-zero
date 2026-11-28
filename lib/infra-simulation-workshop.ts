import {
  cell,
  knob,
  seq,
  type Frame,
  type Simulation,
} from "./infra-simulation-model.ts";

const cache: Simulation = {
  title: "追踪矩阵访问与 LRU 淘汰",
  prompt:
    "缓存只能放两行时，按列读完第 0 列再读第 1 列，会命中吗？把容量改为四行，逐步观察淘汰发生在哪一次访问。",
  assumptions:
    "4×8 的行主序 FP32 矩阵，16 B 一条缓存行，从空的全相联缓存开始。命中会刷新最近使用位置。忽略预取、分组、写入和其他访问。填充字节是本模型的缺失次数乘 16 B。",
  source: [
    "gem5 · LRU 替换策略与最近一次访问时间",
    "https://www.gem5.org/documentation/general_docs/memory_system/replacement_policies/",
  ],
  knobs: [
    knob("capacity", "容量（缓存行数）", [1, 2, 3, 4, 8], 2),
    knob("stride", "内层元素步长（1 按行，8 按列）", [1, 8], 1),
    knob("offset", "矩阵首字节地址", [0, 4], 0, "B"),
  ],
  frames: ({ capacity, stride, offset }) => {
    const cacheLines: number[] = [];
    let misses = 0;
    return seq(33).map((step) => {
      const access = step - 1;
      const row = stride === 1 ? Math.floor(access / 8) : access % 4;
      const col = stride === 1 ? access % 8 : Math.floor(access / 4);
      const address = offset + 4 * (row * 8 + col);
      const line = Math.floor(address / 16);
      let action = "待访问";
      let evicted: number | undefined;
      if (step > 0) {
        const previous = cacheLines.indexOf(line);
        if (previous !== -1) {
          action = "命中";
          cacheLines.splice(previous, 1);
        } else {
          misses++;
          action = "缺失";
          if (cacheLines.length === capacity) evicted = cacheLines.shift();
        }
        cacheLines.push(line);
      }
      return {
        title: step ? `访问 a[${row}][${col}]，${action}` : "先预测第一个缓存行号",
        explanation: !step
          ? "矩阵中的数标出元素所在的缓存行。每一步只读一个元素，缓存队列从最久未用排到最近使用。"
          : `读取字节 ${address}，对应缓存行 ${line}。` +
            (action === "命中"
              ? "把它移到队尾，填充次数保持不变。"
              : evicted === undefined
                ? "仍有空位，将新行放到队尾。"
                : `淘汰队首的行 ${evicted}，把行 ${line} 放到队尾。`),
        formula: step
          ? `地址 = ${offset} + 4 × (8 × ${row} + ${col}) = ${address} B，缓存行 = floor(${address}/16) = ${line}`
          : "地址 = 首地址 + 4 × (8 × 行下标 + 列下标)，缓存行号 = floor(地址/16)",
        diagrams: [
          {
            title: "矩阵元素对应的缓存行号",
            columns: seq(8).map((i) => "列 " + i),
            rows: seq(4).map((r) => ({
              label: "行 " + r,
              cells: seq(8).map((c) =>
                cell(
                  Math.floor((offset + 4 * (8 * r + c)) / 16),
                  step > 0 && r === row && c === col,
                ),
              ),
            })),
          },
          {
            title: "缓存队列（从最久未用到最近使用）",
            columns: seq(capacity).map((i) => "位置 " + (i + 1)),
            rows: [
              {
                label: "行号",
                cells: seq(capacity).map((i) =>
                  cell(cacheLines[i] ?? "空", step > 0 && i === cacheLines.length - 1),
                ),
              },
            ],
          },
        ],
        metrics: [
          ["已访问元素", step],
          ["命中", step - misses],
          ["缺失", misses],
          ["填充字节", misses * 16],
          ["本步淘汰的行", evicted ?? "无"],
        ],
      } satisfies Frame;
    });
  },
};

const sampling: Simulation = {
  title: "从温度到 top-p 候选词",
  prompt:
    "先让 T=1、top-p=0.75，再降低温度。观察第几个词让累计概率越过阈值，以及保留下来的词如何分配全部概率。",
  assumptions:
    "三个词的初始概率均为正。先按 T 调整，再按概率降序取累计质量至少为 top-p 的最小前缀，最后在前缀上归一化。并列时按 A、B、C 的原顺序决定。显示四位小数，判定使用未格式化的数值。本实验追踪分布，不随机抽一个词。",
  source: [
    "Holtzman 等 · Nucleus Sampling 的最小概率质量集合",
    "https://arxiv.org/abs/1904.09751",
  ],
  knobs: [
    knob("temperature", "温度 T", [0.5, 1, 2], 1),
    knob("topP", "累计阈值 top-p", [0.49, 0.5, 0.75, 0.8, 1], 0.75),
    knob("first", "词 A 的原始概率（C 固定 0.2）", [0.4, 0.5, 0.7], 0.5),
  ],
  frames: ({ temperature, topP, first }) => {
    // Integer base weights make exact threshold cases such as 8/10 reproducible.
    const a = Math.round(10 * first);
    const tokens = [a, 8 - a, 2]
      .map((base, i) => ({
        label: ["A", "B", "C"][i],
        base,
        weight: base ** (1 / temperature),
      }))
      .sort((x, y) => y.weight - x.weight || x.label.localeCompare(y.label));
    const total = tokens.reduce((sum, t) => sum + t.weight, 0);
    const prefix: number[] = [];
    let sum = 0;
    for (const token of tokens) {
      sum += token.weight;
      prefix.push(sum);
    }
    const count = prefix.findIndex((w) => w / total >= topP) + 1;
    const keptWeight = prefix[count - 1];
    const rounded = (n: number) => Number(n.toFixed(4));
    return seq(count + 3).map((step) => {
      const final = step === count + 2;
      const seen = Math.max(0, Math.min(step - 1, count));
      const picked = seen > 0 ? tokens[seen - 1] : null;
      let explanation =
        "三个词的基础概率之和为 1。先决定温度如何改变相对优势，再应用阈值。";
      if (step === 1)
        explanation = "用原始概率的 1/T 次幂重算分布，归一化后按概率由高到低排列。";
      if (picked)
        explanation = `将 ${picked.label} 纳入前缀。当前质量为 ${rounded(prefix[seen - 1] / total)}，${seen === count ? "已经达到阈值，停止扩充。" : "尚未达到阈值，继续纳入下一个词。"}`;
      if (final)
        explanation = `保留 ${tokens
          .slice(0, count)
          .map((t) => t.label)
          .join("、")}。每个保留词除以前缀的总质量，被移除的词概率为 0。`;
      return {
        title: final
          ? "在保留集合上重新归一化"
          : step === 0
            ? "给三个词分配起始概率"
            : step === 1
              ? "改变温度并排序"
              : `检验前 ${seen} 个候选词`,
        explanation,
        formula: final
          ? "最终概率 = 调温后概率 / 保留集合总质量"
          : "调温权重 wᵢ = pᵢ^(1/T)，调温后概率 = wᵢ / Σwⱼ",
        diagrams: [
          {
            title: "逐词概率与保留集合",
            columns: ["原始概率", "调温后", "前缀累计", "最终概率"],
            rows: tokens.map((t, i) => ({
              label: `词 ${t.label}`,
              cells: [
                t.base / 10,
                step >= 1 ? rounded(t.weight / total) : "—",
                i < seen ? cell(rounded(prefix[i] / total), i === seen - 1) : "—",
                final
                  ? cell(i < count ? rounded(t.weight / keptWeight) : 0, i < count)
                  : "—",
              ],
            })),
          },
        ],
        metrics: [
          ["已选词数", seen],
          ["已选概率质量", seen ? rounded(prefix[seen - 1] / total) : 0],
          ["阈值", topP],
        ],
      } satisfies Frame;
    });
  },
};

const criticalPath: Simulation = {
  title: "沿训练步寻找关键支路",
  prompt:
    "缩短传输，有时整步仍需相同时间。逐步跟踪 backward 和 transfer 各自在什么时候满足 update 的前置条件。",
  assumptions:
    "一个教学 DAG，所有时间均为假设的微秒。forward 用 3，pack 用 2，update 用 2。backward 与 pack→transfer 可完全并行，两支完成后才能开始 update。固定节点耗时，忽略资源争用和其他队列。",
  source: [
    "Sedgewick 与 Wayne · CPM 的有向无环图最长路径实现",
    "https://github.com/kevin-wayne/algs4/blob/master/src/main/java/edu/princeton/cs/algs4/CPM.java",
  ],
  knobs: [
    knob("backward", "反向计算时长", [2, 4, 5, 6, 8], 6, "μs"),
    knob("transfer", "传输时长", [1, 3, 4, 6], 3, "μs"),
  ],
  frames: ({ backward, transfer }) => {
    const computeEnd = 3 + backward,
      commEnd = 5 + transfer,
      join = Math.max(computeEnd, commEnd),
      finish = join + 2;
    const critical =
      computeEnd === commEnd
        ? "两支均关键"
        : computeEnd > commEnd
          ? "反向计算"
          : "打包与传输";
    const tasks = [
      { name: "forward", start: 0, end: 3 },
      { name: "backward", start: 3, end: computeEnd },
      { name: "pack", start: 3, end: 5 },
      { name: "transfer", start: 5, end: commEnd },
      { name: "update", start: join, end: finish },
    ];
    const events = [...new Set([0, ...tasks.map((t) => t.end)])].sort((a, b) => a - b);
    return events.map((time) => {
      const ended = tasks.filter((t) => t.end === time).map((t) => t.name);
      const started = tasks.filter((t) => t.start === time).map((t) => t.name);
      const state = (task: (typeof tasks)[number]) =>
        time < task.start ? "未开始" : time < task.end ? "执行中" : "已完成";
      let explanation = [
        ended.length ? ended.join("、") + " 完成。" : "",
        started.length ? started.join("、") + " 开始。" : "",
      ].join("");
      if (time < join && (time === computeEnd || time === commEnd))
        explanation += "另一支尚未结束，update 仍须等待。";
      if (time === join) explanation += "两条依赖都已满足，现在可以更新参数。";
      if (time === finish)
        explanation += `整步为 ${finish} μs。两支完成时刻相差 ${Math.abs(commEnd - computeEnd)} μs。`;
      return {
        title: `时刻 ${time} μs · ${time === finish ? "本步结束" : time === join ? "两支会合" : ended.length ? ended.join("、") + " 完成" : "开始前向"}`,
        explanation,
        formula: `整步 = 3 + max(${backward}, 2 + ${transfer}) + 2 = ${finish} μs`,
        diagrams: [
          {
            title: "事件的依赖与执行区间",
            columns: ["依赖", "开始 μs", "结束 μs", "此刻状态"],
            rows: tasks.map((task, i) => ({
              label: task.name,
              cells: [
                ["无", "forward", "forward", "pack", "backward、transfer"][i],
                task.start,
                task.end,
                cell(state(task), state(task) === "执行中" || task.end === time),
              ],
            })),
          },
        ],
        metrics: [
          ["当前时刻（μs）", time],
          ["关键支路", critical],
          ["反向支路余量（μs）", join - computeEnd],
          ["通信支路余量（μs）", join - commEnd],
          ["整步时长（μs）", finish],
        ],
      } satisfies Frame;
    });
  },
};

export const workshopSimulations: Record<string, Simulation> = {
  "lru-cache": cache,
  "nucleus-sampling": sampling,
  "critical-path": criticalPath,
};
