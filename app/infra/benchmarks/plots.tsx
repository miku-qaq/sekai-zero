"use client";

import { useState } from "react";
import { durationLabel, quantile } from "@/content/infra/benchmark-analysis";
import type { ComponentProps } from "react";
import styles from "./bench.module.css";

type Series = { label: string; samples: number[] };
interface AttentionCase {
  length: number;
  samples_ms: { dense: number[]; tiled: number[] };
  max_abs_error: { dense: number; tiled: number };
}
interface ProjectedCase extends AttentionCase {
  device: string;
  largest_score_tensor_bytes: { dense: number; tiled: number };
}
interface NativeCase extends AttentionCase {
  explicit_score_buffer_bytes: { dense: number; tiled: number };
  shared_kv_tile_bytes_per_block: number;
}
interface BucketCase {
  bytes_per_rank: number;
  buckets: number;
  checked_elements_per_rank: number;
  samples_ms: number[];
}

function Timing({ series }: { series: Series[] }) {
  const max = Math.max(...series.flatMap((x) => x.samples));
  return (
    <div className={styles.timings}>
      <table>
        <caption>每种配置的同步耗时，单位 ms</caption>
        <thead>
          <tr>
            <th scope="col">实现</th>
            <th scope="col">中位数</th>
            <th scope="col">Q1 ～ Q3</th>
          </tr>
        </thead>
        <tbody>
          {series.map((row) => (
            <tr key={row.label}>
              <th scope="row">
                <span>{row.label}</span>
                <span className={styles.track} aria-hidden="true">
                  <i
                    style={{ width: (100 * quantile(row.samples, 0.5)) / max + "%" }}
                  />
                </span>
              </th>
              <td>{durationLabel(quantile(row.samples, 0.5))}</td>
              <td>
                {durationLabel(quantile(row.samples, 0.25))} ～{" "}
                {durationLabel(quantile(row.samples, 0.75))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <details>
        <summary>查看逐轮样本与计算方法</summary>
        <p>
          依采集顺序列出每个观测值。分位点采用位置 (n−1)p 的线性插值，Q1 与 Q3
          之间是中间一半样本。
        </p>
        <dl>
          {series.map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.samples.map((x) => x.toFixed(5)).join(" · ")} ms</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}

function Selector(props: ComponentProps<"select"> & { label: string }) {
  const { label, ...rest } = props;
  return (
    <label className={styles.select}>
      {label}
      <select {...rest} />
    </label>
  );
}

export function AttentionPlot({
  projected,
  native,
}: {
  projected: ProjectedCase[];
  native: NativeCase[];
}) {
  const [device, setDevice] = useState("cuda");
  const [length, setLength] = useState(1024);
  const lengths = (
    device === "cuda" ? native : projected.filter((x) => x.device === device)
  )
    .map((x) => x.length)
    .sort((a, b) => a - b);
  const current = lengths.includes(length) ? length : lengths[lengths.length - 1];
  const selectedCpu = projected.find(
    (x) => x.device === device && x.length === current,
  );
  const selectedCuda = native.find((x) => x.length === current);
  const chosen: AttentionCase = (device === "cuda" ? selectedCuda : selectedCpu)!;
  const denseScore =
    device === "cuda"
      ? selectedCuda!.explicit_score_buffer_bytes.dense
      : selectedCpu!.largest_score_tensor_bytes.dense;
  const tileSize =
    device === "cuda"
      ? selectedCuda!.explicit_score_buffer_bytes.tiled
      : selectedCpu!.largest_score_tensor_bytes.tiled;
  return (
    <div className={styles.panel}>
      <div className={styles.filters}>
        <Selector
          label="注意力执行后端"
          value={device}
          onChange={(e) => setDevice(e.target.value)}
        >
          <option value="cuda">TITAN Xp · CUDA</option>
          <option value="cpu">Apple M5 · CPU 单线程</option>
          <option value="mps">Apple M5 · MPS GPU</option>
        </Selector>
        <Selector
          label="序列长度 S"
          value={current}
          onChange={(e) => setLength(Number(e.target.value))}
        >
          {lengths.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </Selector>
      </div>
      <Timing
        series={[
          {
            label: device === "cuda" ? "cuBLAS 稠密" : "PyTorch 稠密",
            samples: chosen.samples_ms.dense,
          },
          {
            label: device === "cuda" ? "CUDA 融合分块" : "PyTorch 分块",
            samples: chosen.samples_ms.tiled,
          },
        ]}
      />
      <p>
        两种输出相对 FP64 参考的最大绝对误差分别为{" "}
        {chosen.max_abs_error.dense.toExponential(2)} 和{" "}
        {chosen.max_abs_error.tiled.toExponential(2)}。
      </p>
      {device === "cuda" ? (
        <p>
          按程序使用的显式全局分数缓冲区计，稠密路径需{" "}
          {denseScore.toLocaleString("en-US")} B，融合路径需 {tileSize} B。每个融合
          block 用{" "}
          {selectedCuda!.shared_kv_tile_bytes_per_block.toLocaleString("en-US")} B
          共享内存暂存 K/V；显存分配器峰值与 HBM 流量需通过独立测量获得。
        </p>
      ) : (
        <p>
          按形状计算的最大单个分数张量分别为 {denseScore.toLocaleString("en-US")} B 和{" "}
          {tileSize.toLocaleString("en-US")}{" "}
          B。该口径排除了输入输出、其他同时存活的临时量与框架工作区。
        </p>
      )}
      <p className={styles.note}>
        {device === "cuda"
          ? "每轮是公共 CUDA 流上 5 次调用的事件均值。编译、分配、输入拷贝和输出校验在计时窗口外。"
          : "每轮测一次完整 Python 调用。MPS 在起止点显式同步，CPU 固定单线程。时间包含框架调度及临时张量分配。"}
      </p>
    </div>
  );
}

export function BucketPlot({ cases }: { cases: BucketCase[] }) {
  const [bytes, setBytes] = useState(1024 * 1024);
  const totals = [...new Set(cases.map((x) => x.bytes_per_rank))].sort((a, b) => a - b);
  const rows = cases
    .filter((x) => x.bytes_per_rank === bytes)
    .sort((a, b) => a.buckets - b.buckets);
  return (
    <div className={styles.panel}>
      <Selector
        label="每个 rank 的总梯度"
        value={bytes}
        onChange={(e) => setBytes(Number(e.target.value))}
      >
        {totals.map((n) => (
          <option key={n} value={n}>
            {n / 1024} KiB
          </option>
        ))}
      </Selector>
      <Timing
        series={rows.map((x) => ({
          label: x.buckets + " 个桶",
          samples: x.samples_ms,
        }))}
      />
      <p>
        每种配置、每个 rank 均核对{" "}
        {rows[0].checked_elements_per_rank.toLocaleString("en-US")} 个 FP32
        元素。上表一次工作指所有桶完成，跨两条设备流同步。每个时间样本由 5
        次完整工作摊销。
      </p>
    </div>
  );
}

interface DdpEvent {
  bucket: number;
  bytes: number;
  ready_ms: number;
  done_ms: number;
}
interface DdpCase {
  bucket_cap_mb: number;
  samples_ms: number[];
  trace_by_rank: DdpEvent[][];
  max_abs_error: number;
}
export function DdpPlot({ cases }: { cases: DdpCase[] }) {
  const [selected, setSelected] = useState(0);
  const [rank, setRank] = useState(0);
  const found = cases[selected];
  const events = found.trace_by_rank[rank];
  const end = Math.max(...events.map((e) => e.done_ms));
  return (
    <div className={styles.panel}>
      <Timing
        series={cases.map((c) => ({
          label: c.bucket_cap_mb + " MiB 上限",
          samples: c.samples_ms,
        }))}
      />
      <div className={styles.filters}>
        <Selector
          label="选择旁路追踪的桶上限"
          value={selected}
          onChange={(e) => setSelected(Number(e.target.value))}
        >
          {cases.map((c, i) => (
            <option key={i} value={i}>
              {c.bucket_cap_mb} MiB
            </option>
          ))}
        </Selector>
        <Selector
          label="选择 DDP rank"
          value={rank}
          onChange={(e) => setRank(Number(e.target.value))}
        >
          <option value="0">rank 0</option>
          <option value="1">rank 1</option>
        </Selector>
      </div>
      <p>
        本轮从 backward 入口起，rank {rank} 的 {events.length}{" "}
        个桶依次就绪。线段左端为通信 hook 收到桶的时刻，右端为 Future
        完成归一化回调的时刻。
      </p>
      <ol className={styles.timeline}>
        {events.map((e) => (
          <li key={e.bucket}>
            <strong>
              桶 {e.bucket} · {e.bytes / 1024} KiB
            </strong>
            <div aria-hidden="true">
              <i
                style={{
                  marginLeft: (100 * e.ready_ms) / end + "%",
                  width: (100 * (e.done_ms - e.ready_ms)) / end + "%",
                }}
              />
            </div>
            <small>
              {e.ready_ms.toFixed(3)} ～ {e.done_ms.toFixed(3)} ms
            </small>
          </li>
        ))}
      </ol>
      <p className={styles.note}>
        每个 rank 的 0 点均由本地钟取得。Future
        的完成包含传输、进程调度和回调，线段交叠表明工作时间窗交叠；精确的总线占用时间需独立采样。两种
        reducer 相对单进程整批梯度的最大绝对误差不超过{" "}
        {found.max_abs_error.toExponential(2)}。
      </p>
    </div>
  );
}
