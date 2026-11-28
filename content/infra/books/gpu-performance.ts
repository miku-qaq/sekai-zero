import type { Book } from "./types.ts";
import {
  section as s,
  best,
  nsys,
  ncu,
  source,
  simulation,
  file,
  researchData,
} from "./gpu-shared.ts";
const roofline = source(
  "Williams 等 · 伯克利 Roofline 技术报告",
  "https://www2.eecs.berkeley.edu/Pubs/TechRpts/2008/EECS-2008-134.html",
);
export const performanceBook: Book = {
  id: "performance",
  domain: "系统测量与建模",
  title: "GPU 性能分析与性能建模",
  project: "operators",
  intro:
    "用同一组 GEMM 贯穿测量。本册先定义时间、字节与正确性的口径，再读设备时间线、算屋顶和设计单变量干预，最后为一个有争议的优化写下可推翻的解释。",
  outcome:
    "能交付可复算的原始样本、清晰的设备与计时边界，并用对照实验区分算术、访存、发射和关键路径瓶颈。",
  parts: [
    {
      title: "建立可重复的测量",
      chapters: [
        {
          id: "timing-contract",
          title: "给一次测量划定起止线",
          lead: "会运行一个 CUDA 程序后，最容易发生的错误是量到主机提交的时间，却把它解释为设备完成的时间。先写清本次要回答什么，再选时钟。",
          concepts: ["CUDA events", "Warmup", "同步边界", "基线", "测量单位"],
          prerequisites: ["cuda/first-launch"],
          sections: [
            s("把作业拆成不同的问题", [
              "同一段 GPU 计算至少有三个有意义的时长。主机从进入启动调用到返回，描述 CPU 提交成本；同一设备 stream 上的两个 event 之间，描述位于它们之间那段设备时间线；从主机开始准备输入到得到可消费输出，描述完整请求延迟。三个区间的起点与终点都不同。",
              "例如上传 2 ms、计算 4 ms、下载 1 ms，若在同流串行且无其他工作，整个链条约 7 ms。只围住计算的 event 不应报告为整次请求节省了 4 ms。若测多流工作，应在结束事件前汇合所有需要计入的流，或在主机墙钟终点等待相应工作完成。",
            ]),
            s(
              "先核对输出，再进入预热与采样",
              [
                "Project A 的 check.cu 对每种 GEMM 执行一次正确性检查。9 轮计时之前，每个版本另做 4 次不计时运行再同步。每轮循环改变版本起点，使同一种实现不会始终处于每轮第一个位置。每个观察由两个同流 event 围住 10 次连续提交，耗时除以 10，单位 ms/次。",
                "这会摊薄单次计时分辨率的影响，也测到可能存在的流空隙与主机供给不足。九个样本共享同一进程、同一分配和已经预热的数据，不能把 90 次 launch 称为 90 个独立机器实验。跨作业稳定性需要重开进程、改变运行顺序并记录环境。",
              ],
              {
                code: {
                  language: "cpp",
                  source:
                    "cudaEventRecord(begin, stream);\nfor (int r = 0; r < 10; ++r) run_one(stream);\ncudaEventRecord(end, stream);\ncudaEventSynchronize(end);\ncudaEventElapsedTime(&ms, begin, end);\n// 本次观测的设备时间为 ms/10。正式程序需检查 API 返回值。",
                },
              },
            ),
            s("保存可让别人继续分析的证据", [
              "记录代码摘要、GPU 型号、驱动与 Toolkit、dtype、M/N/K、stride、算法、误差准则、采样顺序和所有样本。对一次阈值比较，先确定如何处理离群值；报告中位数、四分位范围并展示原始值，比只贴最小值更容易发现波动。",
              "本项目对记录所列的每个源文件计算 SHA-256，replay.py 会先核对各文件摘要，再从 JSON 计算每版中位数。改完自己的 kernel 应把新结果保存到单独文件，保留原始记录，让对照者能够复算最初的结论。",
            ]),
          ],
          summary: "正确性、输入、完成边界和观测单位共同决定一个时间数字的含义。",
          exercise: {
            question:
              "同一 stream 连续运行 10 次总耗时 2 ms，可以由此得到单次冷启动延迟吗？",
            answer:
              "只能得到该段重复执行平均 0.2 ms/次。冷启动、首次初始化和输入传输若未包含，就需要另外设置测量边界。",
          },
          task: "在 Project A 目录运行 python3 replay.py。检查 strided 和 cuBLAS 两行的 ms 与 GFLOP/s，再指出样本属于同一进程还是独立作业。",
          lessons: ["measurement-contracts", "experiment-design", "profiler-counters"],
          sources: [best, nsys],
          links: [
            file("replay.py"),
            file("observations.json"),
            source("对照原始样本表", "/infra/benchmarks/#replay"),
          ],
        },
        {
          id: "roofline-bounds",
          title: "从有用工作量推到时间下界",
          lead: "计时已经有了明确边界。下一步问在理想硬件上最快还能到哪里。先选一个内存层级，再计算工作量和至少要移动的字节。",
          concepts: ["FLOP", "算术强度", "带宽上界", "Roofline", "有效吞吐"],
          sections: [
            s("同一时间转换成两种不同速率", [
              "长 N 的 FP32 向量加做 N 次加法，理想情况下两个输入各读一次并写出一次，逻辑字节数 Q=12N。若 N=1,000,000，在 1 ms 完成，获得 1 GFLOP/s、逻辑有效带宽 12 GB/s（十进制）。它们描述不同量纲。若输入命中缓存，把 12 GB/s 直接称作 DRAM 硬件流量会出错。",
              "GEMM 取 W=2MNK FLOP，将每次乘加记作两次。对 256³，W=33,554,432 FLOP。cuBLAS 本次中位耗时约 0.0104864 ms，W 除以 0.0000104864 s 得约 3.20×10¹² FLOP/s。这里的 FLOP 是约定的有效工作量，并未统计每条地址计算、谓词或循环指令。",
            ]),
            s(
              "推屋顶必须同时满足两个约束",
              [
                "若算术峰值是 8 TFLOP/s、所选内存层的持续带宽是 400 GB/s，需满足 t≥W/P 与 t≥Q/B。因此性能上界为 min(P, B×I)，I=W/Q。两条线在 20 FLOP/B 相交。对 I=4 的算子，带宽屋顶 1.6 TFLOP/s；对 I=40，先碰到 8 TFLOP/s 的算术屋顶。",
                "FP32 GEMM、β=0，若只算 A、B 各读一次和 C 写一次，Qmin=4(MK+KN+MN)。256³ 对应 786,432 B，W/Qmin≈42.67 FLOP/B。这是理想全局复用口径。按 16×16 threadblock 对输入重读得到的 Q、L2 服务的 Q 和实际 DRAM 计数可以不同。",
              ],
              {
                formula:
                  "t ≥ max(W/P, Q/B)； W/t ≤ min(P, B×W/Q)。单位应统一为秒、字节和每秒运算数。",
              },
            ),
            s("模型与观测相冲突时检查单位和层级", [
              "若实测超过画出的屋顶，先核对 1 ms=10⁻³ s、GB 与 GiB、FMA 的 FLOP 记法、矩阵精度以及所选峰值。若用理论最小 Q 算强度却又声称从缓存获取的逻辑字节都是片外读写，模型解释已混用了边界。",
              "远低于屋顶也不唯一指向内存。小 grid、分支掩码、链式依赖、kernel 启动空隙和资源争用都可能约束执行。下一章将先问整段工作慢在哪里，再为单个 kernel 选择验证假设的计数器。",
            ]),
            s(
              "把一块矩阵的账扩展到整个 grid",
              [
                "给自己的 16×16 分块内核画一张访存账单。M=N=K=256 时，输出正好铺成 16×16=256 个 block，每块沿 K 做 16 轮。每一轮显式装入 A、B 各 256 个 float，加上最终的输出写回，按源码计数的字节为 256×16×2×256×4 + 256²×4 = 8,650,752 B。相同 W 除以这份账单约为 3.88 FLOP/B。",
                "与只把每个矩阵各算一次的 786,432 B 相比，区别在哪里？固定一块 A，例如 A 的第 0…15 行、q=0…15，横向 16 个输出块各需要它一次。缓存可以在不同 block 的请求间保留它。真实 DRAM 字节要用设备计数器判定。若输入来自已预热的缓存，连每个输入必经一次 DRAM 这个前提也会改变。",
              ],
              {
                table: {
                  headings: ["256³、FP32、β=0", "所计字节", "能够回答的问题"],
                  rows: [
                    [
                      "整矩阵 A、B 各读一次，C 写一次",
                      "786,432",
                      "在理想复用约定下，问题所需逻辑数据有多大",
                    ],
                    [
                      "逐块相加，含 C",
                      "8,650,752",
                      "shared 版明确请求装入和存出的有效标量有多少",
                    ],
                    [
                      "某次运行的片外读写",
                      "需要硬件观测",
                      "哪些请求实际抵达显存、传输了多少字节",
                    ],
                  ],
                },
              },
            ),
          ],
          summary:
            "Roofline 给出带条件的上界。用同一精度、同一访存层级和同一计时口径才可对照。",
          exercise: {
            question:
              "W=2×10⁹ FLOP，Q=0.1 GB，P=10 TFLOP/s，B=250 GB/s，理想时间下界多少？",
            answer:
              "计算下界 0.2 ms，带宽下界 0.4 ms，二者取大为 0.4 ms。因此理想性能最多为 5 TFLOP/s。",
          },
          task: "手工从 observations.json 选择 register 的中位样本，计算 256³ 的 GFLOP/s，再与 replay.py 的 860.90 GFLOP/s 核对。",
          lessons: ["roofline", "gemm-hierarchy", "profiler-counters"],
          sources: [roofline, ncu, best],
          links: [
            simulation("roofline", "改变算术强度和带宽约束"),
            file("observations.json"),
          ],
        },
      ],
    },
    {
      title: "定位、解释和证伪",
      chapters: [
        {
          id: "trace-to-counter",
          title: "从系统时间线找到下一次测量",
          lead: "屋顶描述一个 kernel 的潜力。训练步还包含 CPU 调度、通信与等待。若被优化的 kernel 不在决定完成时间的依赖链上，局部加速可能不会改变整步。",
          concepts: [
            "Critical path",
            "Nsight Systems",
            "Nsight Compute",
            "Kernel launch overhead",
            "Instruction throughput",
            "Occupancy",
          ],
          sections: [
            s("把最慢的依赖链找出来", [
              "设分支 A 在准备后做 6 ms 计算，分支 B 做 4 ms 通信，后续必须等 A、B 都完成，再做 2 ms。理想重叠时总长 8 ms。将 B 降为 2 ms，总长仍是 8 ms；将 A 降到 3 ms，路径变成 B 主导，总长 6 ms。把每个库函数耗时相加会漏掉重叠。",
              "先在 Nsight Systems 中把主机提交、CUDA 流、复制与通信活动相邻放置。对于一段空白，查前一个依赖事件、主机是否尚在准备数据、GPU 是否在另一条流执行工作。若看到两个 GPU 活动在时间上相交，能证明它们在该记录中有重叠区间，不能单凭形状证明它们没有争用同一资源。",
            ]),
            s("只为能区分两个原因的计数付出代价", [
              "若 coalesced 比 strided 快，假设一是每个 warp 需要服务的扇区变少，假设二是缓存行为或指令路径同时改变。对同一 shape 分别检查每次全局加载涉及的扇区、L2/DRAM 读写量、指令数和活动 warp。不同架构的指标名与支持条件会变化，先运行 ncu --list-sections 与 --query-metrics 确认，再选择最小可区分的指标集。",
              "若理论 occupancy 低，检查 ptxas 的寄存器与共享内存报告，再对照实际 warp 就绪、发射及相关 stall 指标。高 occupancy 与低 eligible warps 可以同时成立。若 DRAM 吞吐低而算术管线也空闲，应查依赖和并行任务数量。",
            ]),
            s("工具本身也能改变工作负载", [
              "从带 -lineinfo 的优化二进制运行 nsys profile --trace=cuda -o timeline ./check gemm，在支持环境中用 nsys stats timeline.nsys-rep 查看运行过哪些 kernel。确定目标内核后再用 ncu --section SpeedOfLight ./check gemm 取局部指标。命令需要与设备代际、已装工具和权限匹配；计数器收集可触发重复执行或串行化。",
              "课程的 TITAN Xp 基准把无 profiler 的计时和单次活动 trace 分开采集。公开的 attention 时间线含 cuBLAS 路径的两个矩阵乘与行 softmax，再与一条融合 kernel 对照。此记录没有片外显存硬件计数，不能由少一个 kernel 就推出减少了多少 GDDR5X 读写。",
            ]),
          ],
          summary:
            "先在整步时间线上找到可能影响结束时刻的活动，再用有针对性的计数区分具体原因。",
          exercise: {
            question:
              "两个 kernel 从同一开始点各运行 5、7 ms，随后同步。只把 5 ms 的那个降到 2 ms，何时会有整步收益？",
            answer:
              "理想完全重叠、无争用且都从同一点开始时没有收益。若它拖延了另一 kernel 的开始、减速另一 kernel 或有其他消费者，还需要按真实依赖与时间线重算。",
          },
          task: "打开已有 CUDA 时间线，找出稠密路径中的三个 kernel。分别记录可从活动时间线直接读出的量，以及必须另开硬件计数器实验才能回答的一个问题。",
          lessons: [
            "trace-critical-path",
            "profiler-counters",
            "ptx-sass",
            "streams",
            "communication-tail",
          ],
          sources: [nsys, ncu],
          links: [
            researchData,
            simulation("critical-path", "预测优化哪个事件能缩短整步"),
          ],
        },
        {
          id: "gemm-evidence",
          title: "用七版 GEMM 做一次因果审查",
          lead: "工具和公式已有了。现在把实验对象固定，只使用公开采集记录区分已经观察到的差异、可以解释它们的机制和下一次能检验的假设。",
          concepts: [
            "Paired comparison",
            "Ablation",
            "性能模型残差",
            "Validation gate",
            "研究假设",
          ],
          prerequisites: ["cuda/gemm-pipeline"],
          sections: [
            s(
              "按一条优化链复算三个拐点",
              [
                "同一张 TITAN Xp、CUDA 11.1、256×256×256 FP32 的实跑记录中，lane 沿行的 strided 版中位数 0.33515 ms，沿列的 contiguous 版 0.07766 ms，显式共享 tile 版 0.03495 ms。切到 2×2 register 微块后升为 0.03898 ms。保持相同微块再允许对齐四元素读取为 0.02597 ms；用双缓冲后为 0.01965 ms；cuBLAS 为 0.01049 ms。",
                "这条曲线最值得解释的是第四步。寄存器复用增加了，但线程块从 256 个线程变成 64 个，shared 加载分工也发生变化。结果只支持该输入上整版慢了约 11.5%，不支持所有寄存器分块都会变慢。可从 JSON 中的九轮原始时间检查舍入后倍率所隐藏的波动。",
              ],
              {
                table: {
                  headings: ["干预", "实施时改变的条件", "还需验证"],
                  rows: [
                    ["沿列安排 lane", "地址与存储合并机会", "扇区与缓存计数"],
                    [
                      "2×2 输出微块",
                      "线程数量、累加寄存器和搬运方式",
                      "寄存器、发射、单位乘加访存",
                    ],
                    [
                      "双缓冲",
                      "共享槽、预取时序与寄存器需求",
                      "是否真正覆盖等待、各 shape 是否都受益",
                    ],
                    ["工业库基线", "完整实现选择", "具体架构、数学模式与真实 kernel"],
                  ],
                },
              },
            ),
            s("规定下一次实验并写下弃用条件", [
              "将 M、N、K 各自改变，只改一轴。先比较 K=16 与 K=256：前者只有一个 16 宽阶段，无下一块可预取。如果双缓冲的优势主要来自隐藏后续 K 块延迟，短 K 时优势应缩小。保持相同加载和微块，记录所有版本的数值误差、启动配置与每轮样本。",
              "再单独固定总行数、改变专家行数分布。若短专家数量增长，向量对齐、tile 尾部和 grid 填充都可能改变。以有效 FLOP 与用时判断系统成本，不能把算满无效 tile 的乘加当作额外有用工作。若有效行数或节点边界变化，要同时记下 dispatch 的通信量。",
            ]),
            s(
              "先从九对原始时间里读出差异方向",
              [
                "在解压的 operators 目录里执行下面这段 Python。把同一轮的 register 与 shared 相减，可以控制一部分随轮次变化的环境影响。两列都用 ms，乘 1000 转为 μs。观察到的 9 对差值都为正，中位约 +4.061 μs。九对数来自同一个进程、同一形状与同一张卡。它们让人有理由检查这组实现为何变慢；是否移到另一形状就会消失，要保留为待测问题。",
              ],
              {
                code: {
                  language: "bash",
                  source: `python3 - <<'PY'
import json
from statistics import median
with open("observations.json") as f:
    samples = json.load(f)["samples_ms"]
delta_us = [(r-s)*1000 for r, s in zip(samples["register"], samples["shared"])]
print([round(d, 3) for d in delta_us])
print("register slower:", sum(d > 0 for d in delta_us), "/", len(delta_us))
print("paired median (us):", round(median(delta_us), 3))
PY`,
                },
              },
            ),
            s(
              "给你写的内核挑下一次修改",
              [
                "可以从第一次改动就计时。进入自己的 my-gemm 目录，写完最朴素的版本就执行 ./gemm-grade bench 256 256 256 strided 保存基线。写完沿列访问的版本后，把 strided contiguous 两个名字一同放在命令末尾，让两版在相同形状和同一进程轮换。这样每推进一步都能核对当时的预测。",
                "四个阶段分别通过判题后，用同一个编译好的 gemm-grade，固定 M=N=256，只改变 K。在 K=16 时每个完整输出 tile 只有一次输入装载，在 K=256 时有 16 轮。先写下自己认为连续访存、shared 复用和 2×2 微块中哪一步最有帮助，以及它在哪个形状下可能失去优势。",
                "两次 bench 包含你写的 strided、contiguous、shared、register 四版。计时前先做正确性对照；从日志中保留原始 SAMPLE 和每版 MEDIAN。不同 K 对应不同工作量，先在每个文件内部比较相同 K 各版的毫秒数。跨文件对照时用 GFLOP/s 和同形状的相对加速比，并记录 GPU、目标架构和编译选项。教师工程的 ./check bench 另含 vector、pipeline 与 cuBLAS，可用其原始固定形状与自己的 256³ 同卡复测。",
              ],
              {
                code: {
                  language: "bash",
                  source: `./gemm-grade bench 256 256 16  > mine-k16.log
./gemm-grade bench 256 256 256 > mine-k256.log
grep '^MEDIAN' mine-k16.log mine-k256.log
# 从完整日志读取某一版逐轮采样
grep '^SAMPLE shared ' mine-k256.log`,
                },
              },
            ),
            s(
              "打开参考实现的数据，检验刚才的预测",
              [
                "同一张 TITAN Xp 上，工作坊使用 8×8 个线程、四象限搬运的 register 参考解，按刚才的两种形状各测了一次。在 operators 根目录执行 python3 gemm-workshop.py replay 可从独立的 workshop-results.json 重算。每格是九个样本的中位数，单位为 ms/次；两行都已经做过输出和守卫检查。",
                "K=256 时，九轮中 register 每轮都比 shared 快，同轮做差的中位数是 −3.584 μs。K=16 时方向翻转，九轮中八轮 register 更慢，一轮更快，同轮差中位数是 +0.285 μs。短 K 两版的样本范围重叠。这个结果足以反驳「四个累加器在任意 K 都更快」；一次形状各测一组样本还不足以预测下一张卡，也未证明是哪条指令决定了排序。",
                "比较两份归档时区分实现。早先七版实验的 register 把相邻四个输入集中给同一个加载线程；本次四版工作坊把每个线程的搬运位置分散到四个象限。即使都在 256³ 上实现相邻 2×2 输出，记录中的两种 register 也不能只凭同名合并。要隔离搬运的影响，复制自己的同一内核，只改装载坐标，两版放到同一个轮换计时器里。",
              ],
              {
                table: {
                  headings: ["M=N=256", "strided", "contiguous", "shared", "register"],
                  rows: [
                    ["K=16", "0.040611", "0.009910", "0.004554", "0.004819"],
                    ["K=256", "0.339155", "0.078541", "0.035222", "0.031562"],
                  ],
                },
              },
            ),
            s("怎样从失败结果继续做实验", [
              "如果只有边缘形状不通过，回到第一个失败坐标，将线性下标除以 N 得 row、取余得 col，定位所属 block。先判断 A 行与 K 列、B 的 K 行与列、C 输出位置这三组条件。若出现总是约两倍或恰少一个 K 阶段的结果，打印两个 K 阶段各自应有的部分和，检查 sum 是否在循环内被重置。先修正结果再解释速度。",
              "如果两版都正确且沿列的版本更快，从第一条读 A、读 B 和最终写 C 三张 warp 地址表分别预测扇区数，再在可采集的设备上检查同形状的计数。若差别缩小而时间差仍大，就应该继续检查缓存和指令开销。若 shared 比连续版慢，保持线程映射，换短 K 和长 K 分别计时；共享表和同步的固定开销可能超过本轮输入复用省下的时间。若 register 比 shared 慢，先查实际资源用量和 grid 大小，再做只改变微块或搬运方式的受控实验。",
            ]),
            s("写出一段别人能够反驳的结论", [
              "一份最小报告可以包含研究问题、设备软件与源摘要、正确性基线、样本表、对观察的解释以及最强的替代解释。将局部最好版接入完整运行时，记录整步延迟、显存和训练语义。若实际端到端时间没有改变，检查这段计算占比和真正的关键路径。",
              "用相同源码、sm_61 和 CUDA 11.1 重新编译后，cuobjdump 报告 shared、register、vector、pipeline 各用 28、32、32、48 个寄存器/线程，静态共享内存各为 2048、2048、2048、4096 B/块。vector 的 SASS 有两处 LDG.E.128，pipeline 有四处。这里数的是二进制中不同指令位置。在不对齐的输入上，线程可以走标量分支；动态宽加载次数、停顿周期、DRAM 字节仍需在目标输入上采集。",
              "WMMA 在 sm_70 上仅验证编译。跨卡、跨形状复核需要各自保留硬件、编译目标、基线和原始样本。在本例，静态资源上涨与双缓冲用时缩短同时发生；单看寄存器数无法预测用时方向。",
            ]),
          ],
          summary:
            "对照实验支持给定干预与观测之间的关系。要识别机制，需要排除替代解释，再将局部变化送回完整训练步检验。",
          exercise: {
            question:
              "从 0.03495 ms 到 0.03898 ms 是多少相对变化？为什么无法直接归因到溢出？",
            answer:
              "约 (0.03898−0.03495)/0.03495≈11.5% 增时。线程块形状、搬运和指令路径也改变，且本次无溢出计数；需要另做受控变体并检查机器证据。",
          },
          task: "任选一个原因，写下若原因成立应改变的两个指标，以及哪种观测会使你放弃它。用 replay.py 复算后保留九个样本，另存自己的实验记录。",
          lessons: [
            "experiment-design",
            "measurement-contracts",
            "gemm-pipeline",
            "scaling-experiment",
            "grouped-gemm",
          ],
          sources: [best, nsys, ncu],
          links: [
            source("下载并构建自己的四阶段 GEMM", "/infra/projects/operators/"),
            file("workshop-results.json"),
            file("gemm-workshop.py"),
            file("observations.json"),
            file("replay.py"),
            source("论文与研究问题", "/infra/research/"),
          ],
        },
      ],
    },
  ],
};
