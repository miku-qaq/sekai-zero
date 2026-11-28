import type { Metadata } from "next";
import {
  benchmarkPapers,
  durationLabel,
  quantile,
} from "@/content/infra/benchmark-analysis";
import { sitePath } from "@/lib/site-path";
import attention from "@/public/infra-bench/attention-results.json";
import cuda from "@/public/infra-bench/cuda-results.json";
import trace from "@/public/infra-bench/cuda-trace.json";
import nccl from "@/public/infra-bench/nccl-results.json";
import ddp from "@/public/infra-bench/ddp-results.json";
import ncclTrace from "@/public/infra-bench/nccl-trace.json";
import softmax from "@/public/infra-bench/row-softmax-check.json";
import { ResourcesHeader } from "../resources-header";
import shell from "../resources.module.css";
import { AttentionPlot, BucketPlot, DdpPlot } from "./plots";
import styles from "./bench.module.css";

export const dynamic = "force-static";
export const metadata: Metadata = {
  title: "硬件实测与论文复现 · MIKU AI Infra Lab",
  description:
    "用真实 CPU、Apple GPU 和双卡 NVIDIA 的原始样本检验分块注意力、DDP 梯度分桶与集合通信，下载证据并重放。",
};
const file = (name: string) => sitePath("/infra-bench/" + name);
const course = (id: string) => sitePath("/infra/course/" + id + "/");
const files = [
  {
    title: "注意力",
    items: [
      "attention-tiles.py",
      "attention-results.json",
      "cuda-attention.cu",
      "collect-cuda.py",
      "cuda-results.json",
      "cuda-trace.json",
      "extract-trace.py",
      "row-softmax-check.json",
    ],
  },
  {
    title: "分布式训练",
    items: [
      "nccl-buckets.cu",
      "collect-nccl.py",
      "nccl-results.json",
      "nccl-trace.json",
      "extract-nccl-trace.py",
      "ddp-buckets.py",
      "ddp-results.json",
    ],
  },
  { title: "离线复核", items: ["replay.py"] },
];
function PaperIntro({ index }: { index: number }) {
  const paper = benchmarkPapers[index];
  return (
    <>
      <p>
        <strong>{paper.question}</strong>
      </p>
      <p>{paper.method}</p>
      <p>
        <a href={paper.link}>
          {paper.name} · {paper.venue} 原论文 ↗
        </a>
      </p>
    </>
  );
}
export default function Benchmarks() {
  const base = cuda.cases.find((item) => item.length === 1024)!;
  const totalUs = Math.max(...trace.events.map((e) => e.start_us + e.duration_us));
  const bucket1 = nccl.cases.find(
    (c) => c.bytes_per_rank === 1048576 && c.buckets === 1,
  )!;
  const bucket16 = nccl.cases.find(
    (c) => c.bytes_per_rank === 1048576 && c.buckets === 16,
  )!;
  return (
    <main id="main-content" className={shell.page}>
      <ResourcesHeader
        title="硬件实测与论文复现"
        description="从一个可以被推翻的系统假设出发，读形状、核对输出，再看原始计时和设备时间线。这里的实验使用合成张量，不需要下载模型或训练数据。"
        sections={[
          {
            id: "attention",
            name: "分块注意力",
            count: attention.cases.length + cuda.cases.length,
            unit: "组配置",
          },
          {
            id: "buckets",
            name: "双卡集合通信",
            count: nccl.cases.length,
            unit: "组配置",
          },
          {
            id: "ddp-backward",
            name: "分布式反向",
            count: ddp.cases.length,
            unit: "组配置",
          },
        ]}
      />
      <p className={styles.scope}>
        采集日期 {cuda.utc.slice(0, 10)}。时间单位为毫秒，CUDA
        时间线另以微秒显示。全部记录与脚本可在<a href="#replay">复现材料</a>下载。
        <a href={sitePath("/infra/books/research/raw-rounds/")}>跟着教材复算成对差值</a>
        ，或回到
        <a href={sitePath("/infra/books/performance/timing-contract/")}>计时方法</a>
        检查测量边界。
      </p>
      <section
        id="attention"
        className={styles.section}
        aria-labelledby="attention-heading"
      >
        <h2 id="attention-heading">分块注意力与显存开销</h2>
        <PaperIntro index={0} />
        <h3>先手算一个只有两块的 softmax</h3>
        <p>
          一个查询先看到分数 1、值 2，再看到分数 3、值 6。第一块将最大值记为 1，分母为
          1，加权分子为 2。遇到第二块，最大值升到 3，旧分母和分子都要乘
          exp(1−3)。最终输出为 (2e⁻²+6)/(e⁻²+1)，约 5.5232。丢掉旧分子会改变答案。
        </p>
        <p className={styles.equation}>
          新最大值 m′ = max(m, max(s))
          <br />
          新分母 ℓ′ = exp(m−m′)ℓ + Σ exp(sⱼ−m′)
          <br />
          新分子 u′ = exp(m−m′)u + Σ exp(sⱼ−m′)vⱼ，最终输出 u′/ℓ′
        </p>
        <p>
          实验固定 B=1、H=4、D=32、FP32，无掩码和 dropout。CPU 与 MPS
          读相同的种子输入并使用 128×128 分块；NVIDIA 版本用另一组确定性输入，每块处理 4
          个查询、共享 32 个键和值。两组各自与独立的 CPU FP64
          参考逐元素对照。跨平台时输入生成、实现和计时窗口有差异，比较速度请留在同一后端、同一形状。
        </p>
        <AttentionPlot projected={attention.cases} native={cuda.cases} />
        <h3>少放一张矩阵，为什么还有可能慢？</h3>
        <p>
          S=1024 时，NVIDIA 稠密基线显式使用 16 MiB 的分数缓冲区，计时中位数{" "}
          {durationLabel(quantile(base.samples_ms.dense, 0.5))}{" "}
          ms。融合实现只在寄存器中累计分数、用共享内存放 K/V，实测{" "}
          {durationLabel(quantile(base.samples_ms.tiled, 0.5))} ms。它让多个 query 共用
          K/V，但一行仍要逐键做 warp 归约和指数运算。cuBLAS
          可以使用不同的矩阵乘分块与并行度。
        </p>
        <p>
          这次复现验证了在线归一化与显式中间量的消除。论文更大规模的模型训练、具有不同资源的
          GPU、Tensor Core 路径以及官方 FlashAttention
          内核需要分别实验。下一项对照可保持算法与输入不变，仅改变每个 block
          负责的查询行数，同时记录占用率与输出误差。
        </p>
        <div className={styles.actions}>
          <a href={course("online-softmax")}>重算分块 softmax</a>
          <a href={course("attention-io-tiling")}>阅读 FlashAttention 的 IO 推导</a>
        </div>
      </section>
      <section
        id="cuda-trace"
        className={styles.section}
        aria-labelledby="trace-heading"
      >
        <h2 id="trace-heading">一次真实的 CUDA 时间线</h2>
        <p>
          在同一张 TITAN Xp、同一条流上，预热并验证后，依次执行 S=1024
          的一次稠密计算和一次融合计算。nvprof 记录下四次
          kernel，起点对齐到第一个事件。前三行对应 QKᵀ、行 softmax 和 PV。
        </p>
        <ol className={styles.timeline}>
          {trace.events.map((e) => (
            <li key={e.stage}>
              <strong>{e.stage}</strong>
              <div aria-hidden="true">
                <i
                  style={{
                    marginLeft: (100 * e.start_us) / totalUs + "%",
                    width: (100 * e.duration_us) / totalUs + "%",
                  }}
                />
              </div>
              <small>{e.duration_us.toFixed(2)} µs</small>
            </li>
          ))}
        </ol>
        <details>
          <summary>查看开始时刻、grid 和寄存器</summary>
          <ul>
            {trace.events.map((e) => (
              <li key={e.name}>
                {e.stage} · 从 {e.start_us.toFixed(3)} µs 开始 · grid {e.grid.join("×")}{" "}
                · 每线程 {e.registers_per_thread} 个寄存器
              </li>
            ))}
          </ul>
        </details>
        <p>
          先把前三行合在一起，再与最后一行比较。profiler
          窗口显示单次执行，重复计时在关闭 profiler 时单独采集。TITAN Xp 配备 GDDR5X
          显存。本次只记录了 kernel
          活动，源码可以给出工作区的申请字节数；实际经过显存接口的读写量需要独立的硬件计数器测量。
        </p>
        <p>
          同一设备另外使用 nvcc {softmax.cuda_compiler} 编译了教材的行 softmax
          示例，对非空形状同时检查串行行基线和 block 归约的输出。
          <a href={course("row-softmax")}>行 softmax 课程</a> ·{" "}
          <a href={file("row-softmax-check.json")}>设备校验记录</a> ·{" "}
          <a href={course("trace-critical-path")}>如何分析关键路径</a>
        </p>
      </section>
      <section
        id="buckets"
        className={styles.section}
        aria-labelledby="buckets-heading"
      >
        <h2 id="buckets-heading">梯度分桶与双卡 All-Reduce</h2>
        <PaperIntro index={1} />
        <p>
          将一份 1 MiB 梯度切成 16 桶，每桶 64 KiB；单桶方案一次归约全部 1 MiB。若每次
          collective 有固定启动代价 α，将所有数据预先准备好时，增加桶可能多付 15
          次启动。真实后端的协议、消息分块、调度与链路竞争会共同改变总时间。
        </p>
        <p>
          设备为同机两张 NVIDIA TITAN Xp，拓扑标签 PIX，双向 peer access 可用。CUDA
          runtime 11.1，NCCL 2.14.3，算法与协议为自动选择。每个 rank
          的输入是按位置变化的确定性整数值，结果应为 3+2(i mod
          13)。每种配置都先清零输出，再验证两卡的所有元素。
        </p>
        <BucketPlot cases={nccl.cases} />
        <p>
          1 MiB 总载荷从 1 桶增至 16 桶，时间中位数从{" "}
          {durationLabel(quantile(bucket1.samples_ms, 0.5))} ms 变为{" "}
          {durationLabel(quantile(bucket16.samples_ms, 0.5))}{" "}
          ms。这里所有梯度同时可用；进入反向计算后，减小桶可能使第一批通信更早开始。下面的
          DDP 实验让你观察这个权衡。
        </p>
        <details>
          <summary>看 NCCL 双卡原始活动记录</summary>
          <p>
            每卡一次处理 4 桶，共 {ncclTrace.events.length} 条 kernel
            记录。设备活动窗口可能包含等待另一个 rank、队列与 profiler
            扰动。逐轮延迟应从上表的无 profiler 计时读取。
          </p>
          <ul>
            {ncclTrace.events.map((e) => (
              <li key={e.rank + "-" + e.bucket}>
                rank {e.rank} · 桶 {e.bucket} · 在第一条保留的活动后{" "}
                {e.start_us.toFixed(2)} µs 启动 · 持续 {e.duration_us.toFixed(2)} µs
              </li>
            ))}
          </ul>
          <a href={file("nccl-trace.json")}>下载 kernel 名称与设备时间戳</a>
        </details>
        <div className={styles.actions}>
          <a href={course("collective-cost")}>α–带宽成本模型</a>
          <a href={course("nccl-source")}>沿着 NCCL 源码阅读</a>
        </div>
      </section>
      <section
        id="ddp-backward"
        className={styles.section}
        aria-labelledby="ddp-heading"
      >
        <h2 id="ddp-heading">真实 DDP 的梯度就绪、通信与尾部</h2>
        <p>
          在 Apple M5 上启动两个 Gloo 进程，每个进程一个 CPU 线程、32 条记录。8 个
          256×256 的无偏置线性层穿插 tanh，共有 2 MiB 的 FP32 参数梯度。比较 0.25 MiB 和
          8 MiB 两种 bucket_cap_mb，输入与模型初始化保持一致。
        </p>
        <p>
          先问自己：第一层前向最早执行，它的权重梯度会不会也最先就绪？默认 DDP
          在反向中等待桶内所有梯度就绪后发起通信。小桶允许早归约；更大的桶可能要等更多层，却能减少启动次数。warmup
          四轮让 reducer 经过桶重建，然后测九轮原生 backward；每轮记录两个 rank
          中较慢的本地时长。
        </p>
        <DdpPlot cases={ddp.cases} />
        <p>
          单进程把两份输入拼成 64 条样本，作为两套 reducer
          的梯度参考。单独的追踪模型用异步 SUM 后除以组大小，记录同一 rank
          的就绪与完成回调。CPU 的 Gloo 与 GPU 的 NCCL
          处在不同设备和负载条件下，两组绝对时间不能相减去估计重叠收益。
        </p>
        <div className={styles.actions}>
          <a href={course("ddp-buckets")}>继续学习 DDP 的桶与重叠</a>
          <a href={course("pytorch-ddp")}>核对 DDP 的梯度语义</a>
        </div>
      </section>
      <section id="replay" className={styles.section} aria-labelledby="replay-heading">
        <h2 id="replay-heading">下载数据并复算</h2>
        <p>
          整个实验包包含源码、匿名原始观测、设备活动记录与校验脚本。下载后解压，在同一目录运行下列命令；离线复算仅需
          Python 3.9+。
        </p>
        <a href={file("benchmark-pack.zip")} download>
          下载完整实验包（ZIP）
        </a>
        <pre>
          <code>{"python3 replay.py"}</code>
        </pre>
        <details>
          <summary>在自己的机器重新采集</summary>
          <p>
            PyTorch 实验使用 2.9.0。CPU 可独立运行；Apple GPU 需要支持 MPS，Linux CUDA
            可替换 --devices 参数。每个结果写入新文件，保留原始记录便于对照。
          </p>
          <pre>
            <code>
              {
                "python3 attention-tiles.py --devices cpu --out my-cpu.json\nPYTORCH_ENABLE_MPS_FALLBACK=0 python3 attention-tiles.py --devices cpu mps --out my-mps.json\npython3 ddp-buckets.py --out my-ddp.json"
              }
            </code>
          </pre>
          <p>
            下面的命令复现 Pascal 的 sm_61 目标。先确认选定的 GPU 可用，并准备相容的
            nvcc、cuBLAS 和 NCCL 头文件与动态库。NCCL_HOME 指向含 include/ 和 lib/
            的安装目录，拓扑参数按 nvidia-smi topo -m 的实际标签填写。
          </p>
          <pre>
            <code>
              {
                'nvcc -O3 -std=c++14 -arch=sm_61 cuda-attention.cu -lcublas -o cuda-attention\nCUDA_VISIBLE_DEVICES=0 python3 collect-cuda.py --binary ./cuda-attention --out my-cuda.json\nnvcc -O3 -std=c++14 -arch=sm_61 nccl-buckets.cu -I"$NCCL_HOME/include" -L"$NCCL_HOME/lib" -l:libnccl.so.2 -o nccl-buckets\nexport LD_LIBRARY_PATH="$NCCL_HOME/lib:${LD_LIBRARY_PATH:-}"\nCUDA_VISIBLE_DEVICES=0,1 python3 collect-nccl.py --binary ./nccl-buckets --topology PIX --out my-nccl.json'
              }
            </code>
          </pre>
          <p>
            注意力的活动记录在 CUDA 11.1 的 nvprof 中采集，记录范围由
            cudaProfilerStart/Stop
            控制。双卡记录的解析脚本保留每张卡最后一轮的四次归约活动。新 GPU
            与新版工具可采用 Nsight Systems，另行保存版本和捕获窗口。
          </p>
          <pre>
            <code>
              {
                "CUDA_VISIBLE_DEVICES=0 nvprof --profile-from-start off --print-gpu-trace --csv --normalized-time-unit us --log-file attention.csv ./cuda-attention --trace\npython3 extract-trace.py attention.csv --out my-attention-trace.json\nCUDA_VISIBLE_DEVICES=0,1 nvprof --print-gpu-trace --csv --normalized-time-unit us --log-file nccl.csv ./nccl-buckets --trace\npython3 extract-nccl-trace.py nccl.csv --out my-nccl-trace.json"
              }
            </code>
          </pre>
        </details>
        <div className={styles.downloads}>
          {files.map((group) => (
            <div key={group.title}>
              <h3>{group.title}</h3>
              {group.items.map((item) => (
                <a key={item} href={file(item)} download>
                  {item}
                </a>
              ))}
            </div>
          ))}
        </div>
        <p className={styles.note}>
          实验协议与参数口径可对照{" "}
          <a href="https://github.com/NVIDIA/nccl-tests/blob/master/doc/PERFORMANCE.md">
            NCCL 测试指标
          </a>
          、
          <a href="https://docs.pytorch.org/docs/2.9/generated/torch.nn.parallel.DistributedDataParallel.html">
            PyTorch DDP 文档
          </a>
          和{" "}
          <a href="https://docs.nvidia.com/cuda/archive/11.1.1/profiler-users-guide/index.html">
            CUDA 11.1 profiler 文档
          </a>
          。
        </p>
      </section>
    </main>
  );
}
