import { cell, cudaSource, knob, seq } from "./infra-simulation-model.ts";
import type { Simulation } from "./infra-simulation-model.ts";

const access: Simulation = {
  title: "一次 warp load 会触及多少个 sector？",
  prompt:
    "先试步长 1，再偏移一个 float。观察请求字节数相同的两次加载需要多少个 32 B sector。",
  assumptions:
    "依据 NVIDIA 对计算能力 6.0 及以上设备的全局访存说明。32 个 lane 各读一个互异的 4 B float，基址对齐 32 B。分组揭示地址用于数集合；一次 warp load 同时提出这些地址。未建模缓存命中、重放和 DRAM 流量。",
  source: [
    "CUDA Best Practices Guide · Coalesced Access",
    "https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/#coalesced-access-to-global-memory",
  ],
  knobs: [
    knob("stride", "相邻线程步长", [1, 2, 4, 8], 1, "元素"),
    knob("offset", "起点偏移", [0, 1, 4, 7], 0, "元素"),
  ],
  frames: ({ stride, offset }) =>
    seq(5).map((s) => {
      const lanes = 8 * s;
      const sectors = seq(32).map((i) => Math.floor((4 * (offset + i * stride)) / 32));
      const count = new Set(sectors.slice(0, lanes)).size;
      return {
        title: lanes ? "已展开 " + lanes + " 个 lane 的地址" : "从对齐基址出发",
        explanation:
          "同一格中的 S 编号表示目标地址所在的 sector。相同编号的请求在本次读指令内只计一个 sector。",
        formula: "sector(lane) = ⌊4 × (" + offset + " + lane × " + stride + ") / 32⌋",
        diagrams: [
          {
            title: "lane 对应的 sector 编号",
            columns: seq(8).map((i) => "+" + i),
            rows: seq(4).map((g) => ({
              label: "lane " + g * 8,
              cells: seq(8).map((i) =>
                cell(g < s ? "S" + sectors[8 * g + i] : "·", g === s - 1),
              ),
            })),
          },
        ],
        metrics: [
          ["有效请求", 4 * lanes + " B"],
          ["sector 总量", count + " × 32 B"],
          [
            "字节利用率",
            count ? ((100 * 4 * lanes) / (32 * count)).toFixed(1) + "%" : "—",
          ],
        ],
      };
    }),
};

const streams: Simulation = {
  title: "两块数据的 Stream 时间线",
  prompt: "从一条 stream 切换到两条，再增加 kernel 时长。哪个区段仍然只能串行？",
  assumptions:
    "每个数据块独占缓冲区，主机页锁定，异步提交。假设 H2D、计算、D2H 各有一个独立引擎；一条 stream 内按序执行，第二块尽早启动。时间单位是假设的时隙。",
  source: cudaSource,
  knobs: [
    knob("streams", "stream 数", [1, 2], 2),
    knob("compute", "计算耗时", [1, 2, 3], 2, "时隙"),
  ],
  frames: ({ streams: n, compute }) => {
    const jobs: { engine: number; start: number; end: number; chunk: string }[] = [];
    const engines = [0, 0, 0];
    const queues = [0, 0];
    for (let chunk = 0; chunk < 2; chunk++) {
      const stream = chunk % n;
      [1, compute, 1].forEach((duration, engine) => {
        const start = Math.max(engines[engine], queues[stream]);
        const end = start + duration;
        jobs.push({ engine, start, end, chunk: chunk ? "B" : "A" });
        engines[engine] = queues[stream] = end;
      });
    }
    const finish = Math.max(...engines);
    return seq(finish + 1).map((t) => ({
      title: t ? "已推进至 t = " + t : "两个数据块 A、B 已提交",
      explanation:
        "列头给出时隙的起点，每格长 1 个单位。字母标记数据块，边框标出刚执行的时隙；空格表示该引擎在此时隙空闲。",
      formula: "任务起点 = max(同 stream 前序任务终点, 对应引擎可用时刻)",
      diagrams: [
        {
          title: "按引擎排列的执行时间线",
          columns: seq(finish),
          rows: ["H2D", "Kernel", "D2H"].map((label, engine) => ({
            label,
            cells: seq(finish).map((tick) =>
              cell(
                jobs.find((j) => j.engine === engine && j.start <= tick && tick < j.end)
                  ?.chunk || "·",
                t > 0 && tick === t - 1,
              ),
            ),
          })),
        },
      ],
      metrics: [
        ["模型总时长", finish + " 时隙"],
        ["完成任务", jobs.filter((j) => j.end <= t).length + " / 6"],
        ["已返回主机的数据块", jobs.filter((j) => j.engine === 2 && j.end <= t).length],
      ],
    }));
  },
};

const roofline: Simulation = {
  title: "走过 Roofline 的转折点",
  prompt: "改变带宽后，逐步提高算术强度，找到第一次达到计算上限的位置。",
  assumptions:
    "使用虚构设备的十进制 TFLOP/s 与 TB/s，字节口径为 DRAM 读写总量，计算峰值与 FLOP 口径一致。只画理论上限，实际 kernel 可能因依赖链等原因落在曲线下方。",
  source: [
    "Nsight Compute · Roofline Charts",
    "https://docs.nvidia.com/nsight-compute/ProfilingGuide/index.html#roofline-charts",
  ],
  knobs: [
    knob("peak", "计算上限 P", [8, 16, 32], 16, "TFLOP/s"),
    knob("bw", "显存带宽 B", [0.5, 1, 2], 1, "TB/s"),
  ],
  frames: ({ peak, bw }) => {
    const intensities = [0.5, 1, 2, 4, 8, 16, 32, 64, 128];
    const ceilings = intensities.map((i) => Math.min(peak, i * bw));
    return intensities.map((i, s) => ({
      title: "算术强度 I = " + i + " FLOP/B",
      explanation:
        i * bw === peak
          ? "两条上限相交。再增加数据复用，也无法突破所选精度的计算上限。"
          : i * bw < peak
            ? "每传输一个字节提供的计算还较少。减少同一数据的重复搬运可以抬高带宽对应的理论上限。"
            : "按当前强度供给所需数据时，带宽给出的上限已经超过计算峰值。",
      formula:
        "min(P, B × I) = min(" +
        peak +
        ", " +
        bw +
        " × " +
        i +
        ") = " +
        ceilings[s] +
        " TFLOP/s",
      diagrams: [
        {
          title: "不同强度下的性能上界",
          columns: intensities,
          rows: [{ label: "TFLOP/s", cells: ceilings.map((v, j) => cell(v, j === s)) }],
        },
      ],
      plot: { intensities, ceilings, active: s, peak },
      metrics: [
        ["带宽上限 B × I", i * bw + " TFLOP/s"],
        ["转折强度 P/B", peak / bw + " FLOP/B"],
        ["理论上界", ceilings[s] + " TFLOP/s"],
      ],
    }));
  },
};

const reduce: Simulation = {
  title: "树形 Reduce 的每一轮",
  prompt: "从奇数个输入开始，预测每轮的有效元素数和最终总和。",
  assumptions:
    "教学模型用紧凑数组保存相邻配对的和，末尾落单的元素进入下一层。输入为小整数，无溢出；浮点加法的舍入会使不同归约顺序产生差异。轮之间有逻辑屏障。",
  source: cudaSource,
  knobs: [knob("n", "输入数 N", [5, 8, 13, 16], 8)],
  frames: ({ n }) => {
    const levels = [seq(n).map((i) => i + 1)];
    while (levels[levels.length - 1].length > 1) {
      const prev = levels[levels.length - 1];
      levels.push(
        seq(Math.ceil(prev.length / 2)).map(
          (i) => prev[2 * i] + (prev[2 * i + 1] ?? 0),
        ),
      );
    }
    return levels.map((level, s) => ({
      title: s === 0 ? "输入整数 1 至 " + n : "配对求和 · 第 " + s + " 轮",
      explanation:
        "每一列写出的部分和进入下一轮。上一轮的元素 2j 与 2j + 1 汇入新数组的第 j 个位置。",
      formula: s
        ? "部分和[0] = " +
          levels[s - 1][0] +
          " + " +
          levels[s - 1][1] +
          " = " +
          level[0]
        : "预期总和 = N × (N + 1) / 2 = " + (n * (n + 1)) / 2,
      diagrams: [
        {
          title: "归约树的逐层状态",
          columns: seq(n),
          rows: levels.slice(0, s + 1).map((l, round) => ({
            label: round ? "第 " + round + " 轮" : "输入",
            cells: seq(n).map((i) => cell(l[i] ?? "·", round === s && i < l.length)),
          })),
        },
      ],
      metrics: [
        ["当前部分和数", level.length],
        ["累计加法", n - level.length],
        ["部分和总和", level.reduce((a, b) => a + b, 0)],
      ],
    }));
  },
};

const gemm: Simulation = {
  title: "GEMM 分块如何复用一次加载？",
  prompt:
    "观察 C 左上角的输出 tile。把边长从 1 改为 2，同一个 A 元素会被几列输出复用？",
  assumptions:
    "A、B、C 均为 4 × 4，C 初始为零。一个 block 计算 C 左上角 T × T；面板已对齐，计数仅含该 block 对 A、B 的标量读取，忽略缓存、写回和边界填充。",
  source: [
    "CUDA Best Practices Guide · Matrix Multiplication",
    "https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/#shared-memory-in-matrix-multiplication-c-ab",
  ],
  knobs: [knob("tile", "tile 边长 T", [1, 2, 4], 2)],
  frames: ({ tile }) => {
    const a = (i: number, k: number) => i + k + 1;
    const b = (k: number, j: number) => (k === j ? 2 : 1);
    return seq((2 * 4) / tile + 1).map((s) => {
      const panel = Math.max(0, Math.floor((s - 1) / 2));
      const k0 = panel * tile;
      const loaded = Math.ceil(s / 2);
      const doneK = Math.floor(s / 2) * tile;
      return {
        title: !s
          ? "C tile 清零"
          : (s % 2 ? "加载面板" : "累加面板") +
            " · k = " +
            k0 +
            " … " +
            (k0 + tile - 1),
        explanation:
          "选中的 A 列块和 B 行块沿 k 维配对。一个 A 元素可参与同一行的 T 个输出，一次面板计算为每个 C 元素累加 T 个乘积。",
        formula:
          "已加载输入 = " +
          loaded +
          " × 2 × " +
          tile +
          "² = " +
          loaded * 2 * tile ** 2 +
          " 个元素；已执行 FMA = " +
          doneK +
          " × " +
          tile +
          "²",
        diagrams: [
          {
            title: "A · 共享面板",
            columns: seq(4),
            rows: seq(tile).map((i) => ({
              label: "i=" + i,
              cells: seq(4).map((k) =>
                cell(a(i, k), s > 0 && k >= k0 && k < k0 + tile),
              ),
            })),
          },
          {
            title: "B · 共享面板",
            columns: seq(tile),
            rows: seq(4).map((k) => ({
              label: "k=" + k,
              cells: seq(tile).map((j) =>
                cell(b(k, j), s > 0 && k >= k0 && k < k0 + tile),
              ),
            })),
          },
          {
            title: "C · 累加器",
            columns: seq(tile),
            rows: seq(tile).map((i) => ({
              label: "i=" + i,
              cells: seq(tile).map((j) =>
                cell(
                  seq(doneK).reduce((sum, k) => sum + a(i, k) * b(k, j), 0),
                  s > 0 && s % 2 === 0,
                ),
              ),
            })),
          },
        ],
        metrics: [
          ["输入读取", loaded * 2 * tile ** 2 + " 元素"],
          ["完成的 FMA", doneK * tile ** 2],
          ["输出 tile", tile + " × " + tile],
        ],
      };
    });
  },
};

export const kernelSimulations = {
  "memory-access": access,
  streams,
  roofline,
  reduce,
  gemm,
};
