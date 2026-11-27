import {
  cell,
  knob,
  seq,
  type Frame,
  type Simulation,
} from "./infra-simulation-model.ts";

interface Action {
  direction: "F" | "B";
  stage: number;
  micro: number;
}

function rankQueue(rank: number, ranks: number, virtual: number, micros: number) {
  const count = micros * virtual;
  const warmup = Math.min(count, (virtual - 1) * ranks + 2 * (ranks - 1 - rank));
  function task(id: number, direction: Action["direction"]): Action {
    const group = Math.floor(id / ranks);
    const chunk = group % virtual;
    return {
      direction,
      stage: rank + ranks * (direction === "F" ? chunk : virtual - 1 - chunk),
      micro: Math.floor(group / virtual) * ranks + (id % ranks),
    };
  }
  const queue: Action[] = [];
  for (let i = 0; i < warmup; i++) queue.push(task(i, "F"));
  for (let i = 0; i < count - warmup; i++)
    queue.push(task(warmup + i, "F"), task(i, "B"));
  for (let i = count - warmup; i < count; i++) queue.push(task(i, "B"));
  return queue;
}

const interleaved: Simulation = {
  title: "交错 1F1B 的虚拟流水排程",
  prompt:
    "追踪同一微批两次到达 rank 0 的时刻。增加虚拟阶段后，哪一次是前向激活，哪一次是回传梯度？",
  assumptions:
    "采用 PyTorch 2.9 Interleaved 1F1B 的本地计算次序，限定 M 为 P 的整数倍。虚拟阶段 s 放在 rank s mod P。各阶段的完整前向、完整反向都占一槽；依赖最早在下一槽可用，每 rank 每槽执行一项。跨卡传输时间记零，教学时间线只排计算与数据依赖。",
  source: [
    "PyTorch 2.9 · ScheduleInterleaved1F1B",
    "https://docs.pytorch.org/docs/2.9/distributed.pipelining.html#torch.distributed.pipelining.schedules.ScheduleInterleaved1F1B",
  ],
  knobs: [
    knob("ranks", "物理 rank 数 P", [2, 3, 4], 2),
    knob("virtual", "每 rank 虚拟阶段数 V", [2, 3], 2),
    knob("rounds", "微批组数 M/P", [1, 2], 2),
  ],
  frames: ({ ranks, virtual, rounds }) => {
    const micros = ranks * rounds,
      stages = ranks * virtual;
    const queues = seq(ranks).map((r) => rankQueue(r, ranks, virtual, micros));
    const cursor = seq(ranks).map(() => 0),
      resident = seq(ranks).map(() => 0);
    const forward = seq(stages).map(() => new Set<number>()),
      backward = seq(stages).map(() => new Set<number>());
    const frames: Frame[] = [];
    const history: string[][] = [];
    let completed = 0,
      crossing = 0;
    while (completed < 2 * stages * micros) {
      // Select from the state at the start of the slot, then commit all ranks.
      const issued = queues.map((queue, r) => {
        const task = queue[cursor[r]];
        if (!task) return null;
        const { direction, stage, micro } = task;
        const ready =
          direction === "F"
            ? stage === 0 || forward[stage - 1].has(micro)
            : forward[stage].has(micro) &&
              (stage === stages - 1 || backward[stage + 1].has(micro));
        return ready ? task : null;
      });
      if (issued.every((task) => task === null))
        throw new Error("Unresolved pipeline data dependencies");
      issued.forEach((task, r) => {
        if (!task) return;
        cursor[r]++;
        completed++;
        const { direction, stage, micro } = task;
        if (direction === "F") {
          forward[stage].add(micro);
          resident[r]++;
          if (stage < stages - 1) crossing++;
        } else {
          backward[stage].add(micro);
          resident[r]--;
          if (stage > 0) crossing++;
        }
      });
      history.push(
        issued.map((task) =>
          task ? task.direction + " s" + task.stage + " m" + task.micro : "空闲",
        ),
      );
      const slot = frames.length,
        start = Math.max(0, slot - 4);
      frames.push({
        title: "交错流水 · 时间槽 " + slot,
        explanation:
          "F 产生本阶段的激活，B 消费对应激活与下游梯度。每两个相邻逻辑阶段都在不同 rank；跨过最后一张物理卡后，下一个虚拟阶段又回到 rank 0。驻留数统计本 rank 已做前向、仍待反向的阶段与微批对。",
        formula:
          "M = P × 微批组数；每 rank 工作量 = 2VM 槽；全步阶段间传递数 = 2M(PV−1)",
        diagrams: [
          {
            title: "本槽任务与槽末驻留量",
            columns: ["方向", "逻辑阶段", "微批", "保留的激活份数"],
            rows: issued.map((task, r) => ({
              label: "rank " + r,
              cells: [
                task?.direction ?? "空闲",
                task?.stage ?? "—",
                task?.micro ?? "—",
                resident[r],
              ],
            })),
          },
          {
            title: "物理 rank 上最近的执行轨迹",
            columns: seq(slot - start + 1).map((i) => start + i),
            rows: seq(ranks).map((r) => ({
              label: "rank " + r,
              cells: history
                .slice(start)
                .map((ops, i) => cell(ops[r], start + i === slot && ops[r] !== "空闲")),
            })),
          },
        ],
        metrics: [
          ["全步微批数", micros],
          ["累计完成阶段操作", completed],
          ["累计阶段间传递", crossing],
          ["本槽繁忙 rank 数", issued.filter(Boolean).length],
        ],
      });
    }
    return frames;
  },
};

function issueTrace(count: number, chains: number, width: number, latency: number) {
  const starts = Array<number>(count).fill(-1);
  const ends = Array<number>(count).fill(Infinity);
  let issued = 0;
  for (let t = 0; issued < count; t++) {
    let free = width;
    for (let id = 0; id < count && free > 0; id++) {
      if (starts[id] !== -1 || (id >= chains && ends[id - chains] > t)) continue;
      starts[id] = t;
      ends[id] = t + latency;
      free--;
      issued++;
    }
  }
  return { starts, ends, latency, finish: Math.max(...ends) };
}

const latency: Simulation = {
  title: "单请求延迟与批量吞吐，CPU / GPU 对照",
  prompt:
    "固定请求总数，先只留一条依赖链，再逐渐增加并行链。哪个模型最早返回第一个结果？哪个最早完成整批？",
  assumptions:
    "两个虚构设备使用同一时间单位。CPU 模型每槽可发 1 条、单请求延迟 2 槽；GPU 模型每槽可发 4 条、延迟 4 槽。C 条链按请求号交错排列，第 i 条请求等待第 i−C 条；到完成时刻可立即发后继。忽略启动、数据搬运、缓存和带宽上限。时间参数用于教学。",
  source: [
    "NVIDIA CUDA 12.4.1 · CPU/GPU 延迟与吞吐设计目标",
    "https://docs.nvidia.com/cuda/archive/12.4.1/cuda-c-programming-guide/index.html#the-benefits-of-using-gpus",
  ],
  knobs: [
    knob("requests", "请求总数 N", [4, 8, 16], 8),
    knob("chains", "独立依赖链数 C", [1, 2, 4, 8], 4),
  ],
  frames: ({ requests, chains }) => {
    const devices = [
      issueTrace(requests, chains, 1, 2),
      issueTrace(requests, chains, 4, 4),
    ];
    return seq(Math.max(...devices.map((d) => d.finish)) + 1).map((t) => ({
      title: "请求队列 · t = " + t,
      explanation:
        "每一行是一台候选设备单独处理同一批请求。先处理 t 时刻的完成事件，再从就绪请求中按编号发射。首个结果延迟取最小完成时刻，全批吞吐使用各自的最后完成时刻。",
      formula:
        "finishᵢ = issueᵢ + L；同链后继 issue[i+C] ≥ finish[i]；整批吞吐 = N / max(finishᵢ)",
      diagrams: [
        {
          title: "各模型在本时刻的请求状态",
          columns: [
            "此刻新发编号",
            "此刻返回编号",
            "在途数",
            "累计完成",
            "规定单请求延迟",
            "整批平均请求/槽",
          ],
          rows: devices.map((d, i) => {
            const ids = seq(requests);
            const sent = ids.filter((j) => d.starts[j] === t),
              done = ids.filter((j) => d.ends[j] === t);
            return {
              label: i === 0 ? "CPU 模型" : "GPU 模型",
              cells: [
                sent.join(", ") || "—",
                done.join(", ") || "—",
                ids.filter((j) => d.starts[j] <= t && d.ends[j] > t).length,
                d.ends.filter((end) => end <= t).length,
                d.latency,
                t >= d.finish ? Number((requests / d.finish).toFixed(3)) : "—",
              ],
            };
          }),
        },
      ],
      metrics: [
        ["实际非空依赖链", Math.min(chains, requests)],
        ["CPU 整批完成时刻", devices[0].finish],
        ["GPU 整批完成时刻", devices[1].finish],
      ],
    }));
  },
};

// Each address denotes one 4-byte scalar read. Different SMs may request
// different scalars in the same sector without sharing their private L1s.
const reads = [
  [0, 0],
  [0, 4],
  [1, 8],
  [0, 32],
  [1, 64],
  [0, 96],
  [0, 0],
  [1, 36],
  [1, 68],
  [0, 12],
];
function touch(cache: number[], sector: number, capacity: number) {
  const previous = cache.indexOf(sector);
  if (previous >= 0) cache.splice(previous, 1);
  if (capacity > 0) {
    cache.unshift(sector);
    if (cache.length > capacity) cache.pop();
  }
  return previous >= 0;
}

const cacheHierarchy: Simulation = {
  title: "一次标量读取要穿过几层缓存？",
  prompt:
    "同一 32 B sector 里的三个标量先后被两个 SM 读取。调整 L1 与 L2 容量，看哪一级仍要搬数据。",
  assumptions:
    "两个 SM 各有私有 L1，共享 L2。只读、冷启动。模型以 32 B sector 独立替换，使用全相联 LRU；L1 与 L2 独立保留副本，只有到达 L2 的访问才改变其顺序。每次未命中只回填一个 sector。实际 GPU 的组相联、整行布局、预取与压缩会改变计数。",
  source: [
    "Nsight Compute · Memory Chart 与 sector 计数",
    "https://docs.nvidia.com/nsight-compute/ProfilingGuide/index.html#memory-chart",
  ],
  knobs: [
    knob("l1", "每个 SM 的 L1 容量", [0, 1, 2, 4], 2, "sector"),
    knob("l2", "共享 L2 容量", [1, 2, 4], 2, "sector"),
  ],
  frames: ({ l1, l2 }) => {
    const privateCaches: number[][] = [[], []],
      shared: number[] = [];
    let fromL2 = 0,
      fromDram = 0;
    return seq(reads.length + 1).map((step) => {
      const [sm, addr] = reads[Math.max(0, step - 1)],
        sector = Math.floor(addr / 32);
      let path = "冷启动";
      if (step) {
        if (touch(privateCaches[sm], sector, l1)) path = "L1 命中";
        else {
          fromL2 += 32;
          if (touch(shared, sector, l2)) path = "L2 命中";
          else {
            fromDram += 32;
            path = "DRAM 取回";
          }
        }
      }
      const labels = ["SM 0 · L1", "SM 1 · L1", "共享 L2"];
      return {
        title: step
          ? "第 " + step + " 次读取 · SM " + sm + " / 字节地址 " + addr
          : "冷缓存 · 两个 SM 就绪",
        explanation: step
          ? "地址 " +
            addr +
            " 对应 sector " +
            sector +
            "。" +
            path +
            "。表中从左向右按最近使用顺序列出每一级的内容。"
          : "每条指令需要一个 4 B 标量；跨缓存边界回填时，以完整 32 B sector 为单位。",
        formula:
          "逻辑读取字节 = 4 × 请求数；L2 侧返回字节 = 32 × L1 未命中数；DRAM 读字节 = 32 × L2 未命中数",
        diagrams: [
          {
            title: "读取完成后的各级缓存",
            columns: ["容量（sector）", "从最近到最久未用"],
            rows: [...privateCaches, shared].map((list, i) => ({
              label: labels[i],
              cells: [i === 2 ? l2 : l1, list.join(" → ") || "空"],
            })),
          },
        ],
        metrics: [
          ["本次服务来源", path],
          ["累计逻辑读取 B", step * 4],
          ["L2 向 SM 累计返回 B", fromL2],
          ["DRAM 向 L2 累计返回 B", fromDram],
        ],
      };
    });
  },
};

const congestion: Simulation = {
  title: "两份相同流量怎样挤在一条跨机链路上？",
  prompt:
    "让两对 GPU 同时发送相同载荷，切换共享或独立网络轨道。再推迟第二份流量，观察排队和完工时间。",
  assumptions:
    "节点 A 的两个发送者各向节点 B 的一个接收者发单向数据。两条独立轨道各可传 2 KiB/槽，每个流的上限也是 2 KiB/槽；同轨道两条活跃流均分带宽。先模拟资源竞争，启动、协议头、反向流和其他链路均省略。",
  source: [
    "NCCL · 多 NIC 系统的 rail 与流量干扰",
    "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/env.html#nccl-cross-nic",
  ],
  knobs: [
    knob("split", "轨道映射（0 共享 / 1 分开）", [0, 1], 0),
    knob("size", "每份载荷", [4, 8], 4, "KiB"),
    knob("delay", "第二份流量启动偏移", [0, 1, 3], 0, "槽"),
  ],
  frames: ({ split, size, delay }) => {
    const rails = [0, split],
      starts = [0, delay],
      left = [size, size],
      doneAt: (number | null)[] = [null, null];
    const frames: Frame[] = [];
    let t = 0;
    for (;;) {
      const rates = left.map((remaining, i) => {
        if (remaining === 0 || starts[i] > t) return 0;
        const sharing = rails.filter(
          (rail, j) => rail === rails[i] && left[j] > 0 && starts[j] <= t,
        ).length;
        return Math.min(remaining, 2 / sharing);
      });
      frames.push({
        title: "跨机队列 · t = " + t,
        explanation:
          "本时刻的剩余量已经扣除了此前时间槽的传输。本槽服务量指出每个流即将占用哪条轨道；同一轨道的总服务量受 2 KiB/槽 限制。",
        formula: "单流本槽传输 = min(剩余量, 轨道带宽 / 该轨道活跃流数)",
        diagrams: [
          {
            title: "两个跨节点流的发送状态",
            columns: ["轨道", "允许启动时刻", "剩余 KiB", "本槽服务 KiB", "完成时刻"],
            rows: left.map((v, i) => ({
              label: "A" + i + " → B" + i,
              cells: [rails[i], starts[i], v, rates[i], doneAt[i] ?? "—"],
            })),
          },
        ],
        metrics: [
          ["全组累计发送 KiB", 2 * size - left[0] - left[1]],
          ["本槽活跃轨道数", new Set(rails.filter((_, i) => rates[i] > 0)).size],
          ["已完成流数", doneAt.filter((v) => v !== null).length],
        ],
      });
      if (left.every((v) => v === 0)) return frames;
      rates.forEach((rate, i) => {
        left[i] -= rate;
        if (rate > 0 && left[i] === 0) doneAt[i] = t + 1;
      });
      t++;
    }
  },
};

export const systemsSimulations: Record<string, Simulation> = {
  "interleaved-1f1b": interleaved,
  "latency-throughput": latency,
  "cache-hierarchy": cacheHierarchy,
  "rail-congestion": congestion,
};
export const systemsLessons: Record<string, string> = {
  "interleaved-1f1b": "pipeline",
  "latency-throughput": "gpu-architecture",
  "cache-hierarchy": "memory-access",
  "rail-congestion": "communication-tail",
};
