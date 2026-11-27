import {
  cell,
  knob,
  seq,
  type Frame,
  type Simulation,
} from "./infra-simulation-model.ts";

const guide =
  "https://docs.nvidia.com/cuda/archive/12.6.3/cuda-c-programming-guide/index.html";
const best =
  "https://docs.nvidia.com/cuda/archive/12.6.3/cuda-c-best-practices-guide/index.html";

const banks: Simulation = {
  title: "同一个 bank，为什么有时只读一次？",
  prompt: "先比较字步长 0、1 和 32，再试 33。观察同一个 bank 接收了几个不同字地址。",
  assumptions:
    "一次 warp 的 shared-memory 标量读取，32 个 bank，每个 32 位字按字地址模 32 映射。单个 bank 每轮能广播同一个字；同 bank 不同字分轮服务。每次加进八个 lane 仅为逐步读表。忽略写入、宽访存及真实设备的指令时序。",
  source: [
    "CUDA Best Practices · Shared Memory and Memory Banks",
    best + "#shared-memory-and-memory-banks",
  ],
  knobs: [
    knob("stride", "相邻 lane 的字步长", [0, 1, 2, 4, 8, 16, 32, 33], 32),
    knob("lanes", "参与读取的 lane 数", [8, 16, 32], 32),
  ],
  frames: ({ stride, lanes }) =>
    seq(lanes / 8 + 1).map((step) => {
      const count = step * 8;
      const words = Array.from({ length: 32 }, () => new Set<number>());
      const recent = new Set<number>();
      for (let lane = 0; lane < count; lane++) {
        const word = lane * stride;
        words[word % 32].add(word);
        if (lane >= count - 8) recent.add(word % 32);
      }
      const distinct = words.reduce((n, group) => n + group.size, 0);
      const groups = Math.max(...words.map((group) => group.size));
      return {
        title: count
          ? "加入 lane " + (count - 8) + " 至 " + (count - 1)
          : "从空的 bank 表开始",
        explanation: !count
          ? "表格为每个 bank 记录不同的字地址数。多条 lane 读取同一地址时，只在这张表里增加一次。"
          : "已查看 " +
            count +
            " 个 lane，触及 " +
            distinct +
            " 个不同字。最忙的 bank 要提供 " +
            groups +
            " 个不同字，因此按本模型共需 " +
            groups +
            " 轮服务。",
        formula:
          "字地址 = lane × stride；bank = 字地址 mod 32；轮数 = 各 bank 不同字数的最大值",
        diagrams: [
          {
            title: "每个 bank 接收的不同字地址数",
            columns: seq(8).map((i) => "+" + i),
            rows: seq(4).map((group) => ({
              label: "bank " + group * 8 + " 起",
              cells: seq(8).map((i) => {
                const bank = 8 * group + i;
                return cell(words[bank].size, recent.has(bank));
              }),
            })),
          },
        ],
        metrics: [
          ["已计入 lane", count],
          ["不同字地址", distinct],
          ["模型服务轮数", groups],
        ],
      };
    }),
};

const divergence: Simulation = {
  title: "沿两条分支跟踪一个 warp 的活跃 lane",
  prompt:
    "调整走 A 路径的 lane 数。两条路径长度不同时，怎样数出每次发射实际参与的 lane？",
  assumptions:
    "32 个 lane 一起进入条件判断。本教学编译结果显式执行非空路径 A、B，各指令一次发射，B 固定两条指令。忽略分支与汇合本身的开销、谓词化及其他 warp；实际编译结果和路径顺序由设备与编译器决定。",
  source: ["CUDA Programming Guide · SIMT Architecture", guide + "#simt-architecture"],
  knobs: [
    knob("takeA", "进入路径 A 的 lane 数", [0, 8, 16, 24, 32], 8),
    knob("workA", "路径 A 的指令数", [1, 3, 6], 3),
  ],
  frames: ({ takeA, workA }) => {
    const paths = [
      ...(takeA ? seq(workA).map(() => "A") : []),
      ...(takeA < 32 ? ["B", "B"] : []),
    ];
    let used = 0;
    return seq(paths.length + 2).map((step) => {
      const path = paths[step - 1];
      const issued = Math.min(step, paths.length);
      if (path) used += path === "A" ? takeA : 32 - takeA;
      const active = (lane: number) =>
        path === "A" ? lane < takeA : path === "B" ? lane >= takeA : false;
      return {
        title:
          step === 0
            ? "划分路径"
            : path
              ? "发射路径 " + path + " 的指令"
              : "两条路径汇合",
        explanation:
          step === 0
            ? "lane 编号小于 A 路径人数时走 A，其余走 B。表内先显示每个 lane 所属的路径。"
            : path
              ? "此槽只有标为“执行”的 lane 完成当前指令。另一条路径的 lane 在本槽不贡献该指令的结果。"
              : "全部非空路径均已执行。有效比例按 lane·指令数计，真实耗时还受指令种类、调度、访存和实际分支实现影响。",
        formula: "有效比例 = 已执行的 lane·指令数 / (32 × 已发射路径指令数)",
        diagrams: [
          {
            title: "一个 warp 的 32 个 lane",
            columns: seq(8).map((i) => "+" + i),
            rows: seq(4).map((group) => ({
              label: "lane " + group * 8 + " 起",
              cells: seq(8).map((i) => {
                const lane = group * 8 + i;
                const label = path
                  ? active(lane)
                    ? "执行"
                    : "暂停"
                  : step
                    ? "汇合"
                    : lane < takeA
                      ? "A"
                      : "B";
                return cell(label, active(lane));
              }),
            })),
          },
        ],
        metrics: [
          ["路径指令已发射", issued],
          ["有效 lane·指令", used],
          ["可用 lane·指令", 32 * issued],
          [
            "累计有效比例",
            issued ? ((100 * used) / (32 * issued)).toFixed(1) + "%" : "待发射",
          ],
        ],
      };
    });
  },
};

const occupancy: Simulation = {
  title: "寄存器分配怎样卡住驻留块数",
  prompt: "先将每线程寄存器从 32 调到 33，再加入每块共享内存的限制。哪一项先用尽？",
  assumptions:
    "简化 SM 配额为 2048 个线程、64 个 warp、32 个 block、65536 个 32 位寄存器及 64 KiB 可分配共享内存。采用每 warp 256 寄存器的取整规则。只在 SM 总量上计数，忽略调度分区、其他分配粒度与 grid 尾部；结果是该模型的上界。真实 kernel 可查询 CUDA Occupancy API。",
  source: [
    "CUDA Best Practices · Calculating Occupancy",
    best + "#calculating-occupancy",
  ],
  knobs: [
    knob("threads", "每块线程数", [64, 128, 256, 512], 256),
    knob("registers", "每线程寄存器数", [24, 32, 33, 48, 64, 96, 128], 33),
    knob("shared", "每块共享内存", [0, 8, 16, 32], 0, "KiB"),
  ],
  frames: ({ threads, registers, shared }) => {
    const warps = threads / 32;
    const perWarp = Math.ceil((32 * registers) / 256) * 256;
    const perBlock = perWarp * warps;
    const limits = [
      { label: "线程", value: Math.floor(2048 / threads) },
      { label: "warp", value: Math.floor(64 / warps) },
      { label: "块槽", value: 32 },
      { label: "寄存器", value: Math.floor(65536 / perBlock) },
      { label: "共享内存", value: shared ? Math.floor(64 / shared) : null },
    ];
    const blocks = Math.min(
      ...limits.flatMap((row) => (row.value === null ? [] : [row.value])),
    );
    return ["算出每块 warp 数", "把寄存器向上取整", "比较五项配额", "读取驻留上界"].map(
      (title, i) => ({
        title,
        explanation: [
          "每块 " + threads + " 个线程正好组成 " + warps + " 个完整 warp。",
          "一个 warp 申请 " +
            32 * registers +
            " 个寄存器，按 256 的倍数向上取整至 " +
            perWarp +
            " 个，一块共需 " +
            perBlock +
            " 个。",
          "将每 SM 配额分别除以每块需求并向下取整。共享内存用量为零时，该项没有额外约束。",
          "取最小块数。驻留 " +
            blocks +
            " 块、" +
            blocks * warps +
            " 个 warp 时达到本模型上界；仍需观察就绪 warp 才能解释发射效率。",
        ][i],
        formula:
          "Rwarp = 256 × ⌈32r / 256⌉；Rblock = Rwarp × Wblock；occupancy = 驻留 warp / 64",
        diagrams: [
          {
            title: "各项资源独立允许的块数",
            columns: ["允许块数"],
            rows: limits.map((row) => ({
              label: row.label,
              cells: [
                cell(
                  i < 2 ? "待计算" : (row.value ?? "不限制"),
                  i >= 2 && row.value === blocks,
                ),
              ],
            })),
          },
        ],
        metrics: [
          ["每块 warp 数", warps],
          ["每块分配寄存器", i >= 1 ? perBlock : "待计算"],
          ["驻留 block 上界", i === 3 ? blocks : "待比较"],
          [
            "理论 occupancy",
            i === 3 ? ((100 * blocks * warps) / 64).toFixed(1) + "%" : "待比较",
          ],
        ],
      }),
    );
  },
};

const graphs: Simulation = {
  title: "三次 stream 提交与一次 CUDA Graph 重放",
  prompt:
    "每次迭代有三个串行 kernel。比较首次运行和多次重放的结束时间，观察 CPU 提交是否让设备空等。",
  assumptions:
    "CPU 单线程连续提交，GPU 只有一个 stream。普通提交在经过 h 个主机槽后使一个 kernel 可用；每个 kernel 占 k 个设备槽。图的一次构建和实例化共 8 个主机槽，一次重放提交也花 h 槽，随后三个节点按相同依赖串行执行。假设每次迭代参数和拓扑不变。上述成本均为自定模型输入。",
  source: ["CUDA Programming Guide · CUDA Graphs", guide + "#cuda-graphs"],
  knobs: [
    knob("iterations", "重复迭代", [1, 2, 4, 8], 4),
    knob("launch", "每次 CPU 提交耗时", [1, 3, 6], 3, "槽"),
    knob("kernel", "每个 GPU 节点耗时", [1, 3, 8], 1, "槽"),
  ],
  frames: ({ iterations, launch, kernel }) => {
    let ordinaryEnd = 0,
      graphEnd = 0;
    return seq(iterations + 1).map((iteration) => {
      const hostNative = 3 * iteration * launch;
      const hostGraph = 8 + iteration * launch;
      const ordinaryFinishes: number[] = [],
        graphFinishes: number[] = [];
      if (iteration)
        for (let j = 0; j < 3; j++) {
          const nativeReady = hostNative - (2 - j) * launch;
          ordinaryEnd = Math.max(ordinaryEnd, nativeReady) + kernel;
          graphEnd = Math.max(graphEnd, hostGraph) + kernel;
          ordinaryFinishes.push(ordinaryEnd);
          graphFinishes.push(graphEnd);
        }
      return {
        title: iteration
          ? "第 " + iteration + " 次迭代已排入 stream"
          : "计算图先构建并实例化",
        explanation: iteration
          ? "表内是从共同起点算起的时刻。普通方式逐个提交；图方式在一次重放提交后即可依次执行三个节点。主机提交下一迭代时，设备可以仍在执行上一迭代。"
          : "两种方案从同一时刻起计。普通路径可立即开始提交，图路径预付 8 槽。此时两种方案均未执行任何设备节点。",
        formula: "设备结束时刻 = max(前一节点结束, 本节点具备提交条件) + k",
        diagrams: [
          {
            title: "本迭代主机提交与设备完成时刻 · 槽",
            columns: ["主机已用", "A 完成", "B 完成", "C 完成"],
            rows: [
              {
                label: "普通提交",
                cells: [
                  hostNative,
                  ...seq(3).map((j) => ordinaryFinishes[j] ?? "未执行"),
                ],
              },
              {
                label: "图重放",
                cells: [hostGraph, ...seq(3).map((j) => graphFinishes[j] ?? "未执行")],
              },
            ],
          },
        ],
        metrics: [
          ["已排入设备节点", 3 * iteration],
          ["普通路径结束", Math.max(ordinaryEnd, hostNative)],
          ["图路径结束", Math.max(graphEnd, hostGraph)],
        ],
      };
    });
  },
};

const tensorTiles: Simulation = {
  title: "一个 warp 如何累加 16×16 的矩阵块",
  prompt: "缩短 M 或让 K 跨过 16。比较有效标量 FMA 数与完整 WMMA tile 覆盖的运算位置。",
  assumptions:
    "采用 16×16×16 的逻辑 WMMA 形状，FP16 输入、FP32 累加，每个输出 tile 交给完整 warp。边缘先零填充到整块，最终仅写有效 C 元素。小整数在此范围内可精确表示。表中计数描述矩阵形状，不推断底层机器指令数，也不指定 fragment 的 lane 内布局。",
  source: [
    "CUDA Programming Guide · Warp Matrix Functions",
    guide + "#warp-matrix-functions",
  ],
  knobs: [
    knob("m", "输出行 M", [8, 16, 24, 32], 24),
    knob("n", "输出列 N", [16, 24], 16),
    knob("k", "归约维 K", [8, 16, 24, 32], 24),
  ],
  frames: ({ m, n, k }) => {
    const rowTiles = Math.ceil(m / 16),
      colTiles = Math.ceil(n / 16);
    const outTiles = rowTiles * colTiles;
    const row = m - 1,
      col = n - 1;
    let value = 0;
    return seq(Math.ceil(k / 16) + 1).map((step) => {
      const first = 16 * (step - 1),
        end = Math.min(16 * step, k);
      const lastValue = value;
      for (let q = Math.max(0, first); q < end; q++)
        value += (((row + q) % 3) - 1) * (((q + 2 * col) % 5) - 2);
      return {
        title: step ? "累加第 " + step + " 个 K 块" : "分配输出矩阵的 tile",
        explanation: step
          ? "令 A[i,q]=(i+q) mod 3−1、B[q,j]=(q+2j) mod 5−2。对 C[" +
            row +
            "," +
            col +
            "]，本块有效 q=" +
            first +
            "…" +
            (end - 1) +
            "，得到 " +
            lastValue +
            " + (" +
            (value - lastValue) +
            ") = " +
            value +
            "。越界的填充值为零。"
          : "每个 warp 协作维护一个 16×16 的累加块。下表记录各输出块中属于真实 M×N 矩阵的元素数；补齐位置只服务于整块运算。",
        formula: "每个逻辑 K 块：D₁₆ₓ₁₆ = A₁₆ₓ₁₆ × B₁₆ₓ₁₆ + C₁₆ₓ₁₆",
        diagrams: [
          {
            title: "每个输出 tile 中的有效元素数",
            columns: seq(colTiles).map((j) => "列 " + 16 * j + "–" + (16 * j + 15)),
            rows: seq(rowTiles).map((i) => ({
              label: "行 " + 16 * i + "–" + (16 * i + 15),
              cells: seq(colTiles).map((j) =>
                cell(
                  Math.min(16, m - i * 16) * Math.min(16, n - j * 16),
                  i === rowTiles - 1 && j === colTiles - 1,
                ),
              ),
            })),
          },
        ],
        metrics: [
          ["累计有效 FMA", m * n * end],
          ["整块覆盖的 FMA 位置", outTiles * step * 16 ** 3],
          ["累计逻辑 WMMA", outTiles * step],
          ["右下角累加值", value],
        ],
      };
    });
  },
};

const scores = [-2, 1, -1, 3, 0, 4, -3, 2];
const values = [2, -1, 3, 0.5, 4, -2, 1, 5];
const displayFloat = (x: number) => Number(x.toFixed(8));

const attention: Simulation = {
  title: "逐块计算一行因果 Attention",
  prompt: "将所有分数加上 1000，再改变 K/V 的分块宽度。为什么最终输出保持一致？",
  assumptions:
    "展示一个查询行和标量 V。八个分数已完成 QKᵀ 的缩放；仅允许位置 j≤i。每次读取一块，维护最大值 m、正规化因子 ℓ 和未归一化加权和 z。浏览器用双精度数逐步演算，忽略硬件舍入、并发调度、反向传播与真实 HBM 流量。",
  source: [
    "FlashAttention · Tiling 与在线 softmax 原始论文",
    "https://arxiv.org/abs/2205.14135",
  ],
  knobs: [
    knob("block", "每块 K/V 位置数", [1, 2, 4, 8], 2),
    knob("query", "查询位置 i", [0, 2, 5, 7], 5),
    knob("offset", "加到全部分数的常数", [0, 1000], 0),
  ],
  frames: ({ block, query, offset }) => {
    let max: number | null = null,
      normalizer = 0,
      weighted = 0;
    const frames: Frame[] = [];
    for (let step = 0; step <= 8 / block; step++) {
      const begin = (step - 1) * block;
      const indices = step ? seq(block).map((j) => begin + j) : [];
      const valid = indices.filter((j) => j <= query);
      let scale: number | null = null;
      if (valid.length) {
        const tileMax = Math.max(...valid.map((j) => scores[j] + offset));
        const nextMax: number = max === null ? tileMax : Math.max(max, tileMax);
        scale = max === null ? 0 : Math.exp(max - nextMax);
        normalizer *= scale;
        weighted *= scale;
        for (const j of valid) {
          const factor = Math.exp(scores[j] + offset - nextMax);
          normalizer += factor;
          weighted += factor * values[j];
        }
        max = nextMax;
      }
      const output = normalizer ? displayFloat(weighted / normalizer) : "尚无有效键";
      frames.push({
        title: step
          ? "读取 K/V 位置 " + begin + "–" + (begin + block - 1)
          : "初始化查询行 " + query,
        explanation: !step
          ? "有效键尚未加入，ℓ 和 z 均为零。位置超过查询行的键受因果掩码约束。"
          : valid.length
            ? "本块有 " +
              valid.length +
              " 个有效键。将旧的 ℓ 和 z 同乘 " +
              displayFloat(scale!) +
              "，再加入以新最大值为基准的指数项。"
            : "本块全部被掩蔽，直接跳过，保留此前的 m、ℓ、z。",
        formula:
          "m′ = max(m, 本块有效分数)；α = exp(m−m′)；ℓ′ = αℓ + Σ exp(s−m′)；z′ = αz + Σ exp(s−m′)v；O = z′/ℓ′",
        diagrams: [
          {
            title: "原始查询分数与因果掩码",
            columns: seq(8).map((j) => "键 " + j),
            rows: [
              {
                label: "分数 s",
                cells: scores.map((s, j) =>
                  cell(s + offset, indices.includes(j) && j <= query),
                ),
              },
              { label: "值 v", cells: [...values] },
              {
                label: "处理状态",
                cells: seq(8).map((j) =>
                  j > query
                    ? "掩蔽"
                    : indices.includes(j)
                      ? "本块"
                      : j < step * block
                        ? "已计入"
                        : "待处理",
                ),
              },
            ],
          },
        ],
        metrics: [
          ["运行最大值 m", max ?? "尚无有效键"],
          ["正规化因子 ℓ", displayFloat(normalizer)],
          ["加权和 z", displayFloat(weighted)],
          ["输出 O", output],
        ],
      });
    }
    return frames;
  },
};

export const extraGpuSimulations: Record<string, Simulation> = {
  "shared-banks": banks,
  "warp-divergence": divergence,
  "register-occupancy": occupancy,
  "cuda-graphs": graphs,
  "tensor-core-tiles": tensorTiles,
  "online-attention": attention,
};
export const extraGpuLessons: Record<string, string> = {
  "shared-banks": "memory-access",
  "warp-divergence": "warp-scheduler",
  "register-occupancy": "gpu-architecture",
  "cuda-graphs": "streams",
  "tensor-core-tiles": "gemm",
  "online-attention": "tensors",
};
