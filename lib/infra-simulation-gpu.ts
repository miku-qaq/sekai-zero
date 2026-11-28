import { cell, cudaSource, knob, seq } from "./infra-simulation-model.ts";
import type { Frame, Simulation } from "./infra-simulation-model.ts";

const pointers: Simulation = {
  title: "沿着指针找到对象",
  prompt: "先预测 p 移动后 *q 的值，再用单步执行验证。",
  assumptions:
    "同一作用域中的 C++ 对象，设 sizeof(int) = 4。地址为教学用的虚拟地址，各数组元素连续。",
  source: ["C++ 标准草案 · 指针算术", "https://eel.is/c++draft/expr.add"],
  knobs: [knob("offset", "p 前移的元素数", [1, 2, 3], 2)],
  frames: ({ offset }) => {
    const base = 0x1000;
    const addr = (i: number) => "0x" + (base + i * 4).toString(16);
    return [
      "int a[] = {2, 3, 5, 7};",
      "int* p = a;",
      "int* q = p;",
      "p += " + offset + ";",
      "*p = 9;",
      "int** pp = &q; *pp = p;",
    ].map((title, s) => {
      const pi = s >= 3 ? offset : 0;
      const qi = s === 5 ? offset : 0;
      return {
        title,
        explanation: [
          "每个格子保存一个整数。a 在初始化指针的表达式中可转换为首元素地址。",
          "p 保存首元素的地址。p 自身也是一个独立对象，有自己的地址 &p。",
          "复制的是指针的值。p 和 q 现在各自保存同一个地址。",
          "按 int 的大小移动 p。q 的存储位置没有发生写入，因此 q 仍指向首元素。",
          "通过 *p 向目标元素写入 9。观察 q 所指元素的值。",
          "pp 指向指针变量 q。通过 *pp 写入 p 的值后，q 和 p 都指向已经改写的元素。",
        ][s],
        formula: "a + i 的字节地址 = 0x1000 + i × 4",
        diagrams: [
          {
            title: "地址、对象与指针",
            columns: seq(4).map(addr),
            rows: [
              {
                label: "a[i]",
                cells: [2, 3, 5, 7].map((v, i) =>
                  cell(s >= 4 && i === offset ? 9 : v, s >= 4 && i === offset),
                ),
              },
              {
                label: "指向此处",
                cells: seq(4).map(
                  (i) =>
                    [s >= 1 && pi === i && "p", s >= 2 && qi === i && "q"]
                      .filter(Boolean)
                      .join("、") || "—",
                ),
              },
            ],
          },
        ],
        metrics: [
          ["p", s >= 1 ? addr(pi) : "未声明"],
          ["q", s >= 2 ? addr(qi) : "未声明"],
          ["*q", s < 2 ? "—" : s === 5 ? 9 : 2],
        ],
      };
    });
  },
};

const architecture: Simulation = {
  title: "一个 SM 能留下多少个 block？",
  prompt: "把每个 block 的共享内存翻倍，观察等待分配的 block 和驻留 warp 数。",
  assumptions:
    "虚构的双 SM 设备，每个 SM 最多 512 线程、64 KiB 共享内存、4 个 block。warp 为 32 线程。忽略寄存器和分配粒度，按轮转顺序放置，所有 block 等时完成。实际驻留上限以具体型号为准。",
  source: cudaSource,
  knobs: [
    knob("threads", "每个 block 的线程", [64, 128, 256], 128),
    knob("smem", "每个 block 的共享内存", [8, 16, 32, 64], 16, "KiB"),
  ],
  frames: ({ threads, smem }) => {
    const capacity = Math.min(4, Math.floor(512 / threads), Math.floor(64 / smem));
    const batch = 2 * capacity;
    const total = 12;
    const waves = Math.ceil(total / batch);
    return seq(waves + 2).map((s) => {
      const start = Math.min(total, Math.max(0, s - 1) * batch);
      const running = s === 0 ? 0 : Math.min(batch, total - start);
      return {
        title:
          s === 0
            ? "grid 提交 12 个 block"
            : running
              ? "分配第 " + s + " 批 block"
              : "grid 执行完毕",
        explanation:
          "每个 block 的线程在同一个 SM 上驻留。一批结束后，其占用的线程槽和共享内存才重新可用。",
        formula:
          "每 SM 容量 = min(4, ⌊512 / " +
          threads +
          "⌋, ⌊64 / " +
          smem +
          "⌋) = " +
          capacity +
          " 个 block",
        diagrams: [
          {
            title: "SM 驻留槽位",
            columns: seq(4).map((i) => "槽 " + i),
            rows: seq(2).map((sm) => ({
              label: "SM " + sm,
              cells: seq(4).map((slot) => {
                const index = 2 * slot + sm;
                return cell(
                  slot >= capacity
                    ? "资源不足"
                    : index < running
                      ? "B" + (start + index)
                      : "空",
                  index < running,
                );
              }),
            })),
          },
        ],
        metrics: [
          ["等待分配", total - start - running],
          ["驻留 warp 总数", (running * threads) / 32],
          ["已完成 block", start],
        ],
      };
    });
  },
};

const mapping: Simulation = {
  title: "从线程坐标找到数组元素",
  prompt: "选择不能整除 block 大小的元素数。最后一个 block 中，哪些线程应跳过写入？",
  assumptions:
    "一维 grid，每线程负责一个元素。先确定启动规模，再逐步展开逻辑 block。block 编号只用来计算下标，硬件可以按其他顺序调度。",
  source: cudaSource,
  knobs: [
    knob("n", "元素数 N", [13, 21, 32, 35], 21),
    knob("b", "blockDim.x", [4, 8, 16], 8),
  ],
  frames: ({ n, b }) => [
    {
      title: "主机计算 grid 的大小",
      explanation:
        "先把元素分给足够多的 block。最后一块允许部分线程越过逻辑数组末尾，是否写入由 kernel 的边界判断决定。",
      formula: "gridDim.x = ceil(" + n + " / " + b + ") = " + Math.ceil(n / b),
      diagrams: [
        {
          title: "待执行的网格",
          columns: ["输入元素", "每块线程", "发射块数"],
          rows: [{ label: "启动配置", cells: [n, b, Math.ceil(n / b)] }],
        },
      ],
      metrics: [
        ["gridDim.x", Math.ceil(n / b)],
        ["本块有效线程", 0],
        ["本块跳过线程", 0],
      ],
    },
    ...seq(Math.ceil(n / b)).map((block): Frame => ({
      title: "展开 blockIdx.x = " + block,
      explanation:
        "threadIdx.x 在每个 block 内从 0 重新编号。把 block 的起点加上线程号，才能得到整个 grid 的唯一线性下标。",
      formula: "i = " + block + " × " + b + " + threadIdx.x；执行条件为 i < " + n,
      diagrams: [
        {
          title: "每个线程的地址计算",
          columns: seq(b).map((i) => "t" + i),
          rows: [
            { label: "全局下标", cells: seq(b).map((t) => block * b + t) },
            {
              label: "写入结果",
              cells: seq(b).map((t) =>
                cell(block * b + t < n ? "有效" : "跳过", block * b + t < n),
              ),
            },
          ],
        },
      ],
      metrics: [
        ["gridDim.x", Math.ceil(n / b)],
        ["本块有效线程", Math.min(b, n - block * b)],
        ["本块跳过线程", Math.max(0, (block + 1) * b - n)],
      ],
    })),
  ],
};

const scheduler: Simulation = {
  title: "等待内存时，谁还能发射指令？",
  prompt: "固定 load 延迟，比较一个和四个驻留 warp 的空闲周期。",
  assumptions:
    "单发射槽、轮转选择 ready warp。每个 warp 顺序发射一次 LD、一次依赖它的 ADD；LD 在 t 发射时 ADD 最早在 t + L 发射。ADD 视作立即完成。真实 GPU 的分区、延迟和发射规则依架构变化。",
  source: cudaSource,
  knobs: [
    knob("warps", "驻留 warp 数", [1, 2, 4], 2),
    knob("latency", "依赖延迟 L", [2, 4, 6], 4, "周期"),
  ],
  frames: ({ warps, latency }) => {
    const pc = seq(warps).map(() => 0);
    const ready = pc.slice();
    let next = 0;
    let idle = 0;
    const output: Frame[] = [];
    for (let t = 0; pc.some((p) => p < 2); t++) {
      const chosen = seq(warps)
        .map((i) => (next + i) % warps)
        .find((i) => pc[i] < 2 && ready[i] <= t);
      const before = pc.slice();
      const states = before.map((p, i) =>
        p === 2 ? "完成" : ready[i] > t ? "等待" : "就绪",
      );
      let action = "发射槽空闲";
      if (chosen === undefined) {
        idle++;
      } else {
        action = "W" + chosen + " 发射 " + (pc[chosen] === 0 ? "LD" : "ADD");
        if (pc[chosen] === 0) ready[chosen] = t + latency;
        pc[chosen]++;
        next = (chosen + 1) % warps;
      }
      output.push({
        title: "周期 " + t + " · " + action,
        explanation:
          "表格显示本周期开始时的状态和本周期的选择。一个 warp 等数据时，调度器可以从其他已就绪的 warp 中取指令。",
        formula:
          "发射槽使用率 = 已发射指令 / 已观察周期 = " +
          (t + 1 - idle) +
          " / " +
          (t + 1),
        diagrams: [
          {
            title: "warp 指令状态",
            columns: seq(warps).map((i) => "W" + i),
            rows: [
              { label: "周期开始", cells: states },
              {
                label: "本周期发射",
                cells: before.map((p, i) =>
                  cell(i === chosen ? (p === 0 ? "LD" : "ADD") : "—", i === chosen),
                ),
              },
            ],
          },
        ],
        metrics: [
          ["累计发射", t + 1 - idle],
          ["空闲周期", idle],
          ["完成 warp", pc.filter((p) => p === 2).length],
        ],
      });
    }
    return output;
  },
};

const cudaMemory: Simulation = {
  title: "跟踪一次 Host / Device 往返",
  prompt: "变更主机缓冲区的起始值，观察哪一步数据才传回主机。",
  assumptions:
    "独立显存 GPU，普通主机数组和 cudaMalloc 设备内存；单一线程提交，同一默认 stream，拷贝按完成边界展示。示意地址不对应实际进程。",
  source: cudaSource,
  knobs: [knob("seed", "输入起始值", [1, 4, 8], 4)],
  frames: ({ seed }) =>
    [
      "准备输入",
      "cudaMalloc(&d, 16)",
      "cudaMemcpy · Host 到 Device",
      "kernel 将每个元素加一",
      "cudaMemcpy · Device 到 Host",
      "cudaFree(d) 后令 d = nullptr",
    ].map((title, s) => {
      const original = seq(4).map((i) => seed + i);
      const updated = original.map((v) => v + 1);
      return {
        title,
        explanation: [
          "主机上的指针变量 d 初始化为 nullptr。输入保存在另一个独立的主机数组里。",
          "传入 &d 让运行时能改写主机变量 d。在设备端申请到的存储尚无已知初值。",
          "拷贝把四个 int32 的值送到 d 指向的设备缓冲区。d 自身一直在主机变量中。",
          "GPU 线程使用设备地址 d[i]。内核完成时，主机数组仍保存原输入。",
          "返回主机的拷贝完成后，CPU 才能从主机数组读取更新后的元素。",
          "释放设备存储，随后显式清空主机指针。cudaFree 本身不会改写传值参数 d。",
        ][s],
        formula: "分配字节数 = 4 个元素 × sizeof(int32_t) = 16 B",
        diagrams: [
          {
            title: "两份存储的内容",
            columns: seq(4).map((i) => "[" + i + "]"),
            rows: [
              {
                label: "Host",
                cells: (s >= 4 ? updated : original).map((v) => cell(v, s === 4)),
              },
              {
                label: "Device",
                cells: seq(4).map((i) =>
                  cell(
                    s === 0 || s === 5
                      ? "—"
                      : s === 1
                        ? "未知"
                        : s === 2
                          ? original[i]
                          : updated[i],
                    [2, 3].includes(s),
                  ),
                ),
              },
            ],
          },
        ],
        metrics: [
          ["主机变量 d", s === 0 || s === 5 ? "nullptr" : "0xD000"],
          ["设备分配", s === 0 || s === 5 ? "0 B" : "16 B"],
        ],
      };
    }),
};

export const gpuSimulations = {
  pointers,
  "gpu-architecture": architecture,
  "cuda-model": mapping,
  "warp-scheduler": scheduler,
  "cuda-memory": cudaMemory,
};
