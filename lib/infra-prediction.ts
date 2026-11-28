import type { Frame } from "./infra-simulation-model.ts";

// Choose the observable the learner is reasoning about, not the first number in a frame.
const targets: Record<string, string> = {
  "cuda-model": "本块跳过线程",
  "interleaved-1f1b": "累计阶段间传递",
  "latency-throughput": "GPU 整批完成时刻",
  "cache-hierarchy": "DRAM 向 L2 累计返回 B",
  "rail-congestion": "全组累计发送 KiB",
  reduce: "累计加法",
  parallelism: "本地批大小",
  contention: "交换优先模型步长",
  "cuda-graphs": "图路径结束",
  "online-attention": "运行最大值 m",
  "tree-allreduce": "累计发送字节",
  "all-gather": "每 rank 远端发送字节",
  "reduce-scatter": "每 rank 远端发送字节",
  "all-to-all": "每 rank 远端发送字节",
  "hierarchical-overlap": "全部完成时刻",
  "ring-attention": "每 rank 远端收块数",
  "device-mesh": "涉及物理节点数",
  "mfu-memory": "每 rank 迄今峰值字节",
  "nucleus-sampling": "已选词数",
  pointers: "*q",
  "gpu-architecture": "已完成 block",
  "warp-scheduler": "空闲周期",
  "memory-access": "sector 总量",
  "shared-banks": "模型服务轮数",
  gemm: "完成的 FMA",
  "tensor-core-tiles": "累计逻辑 WMMA",
  streams: "模型总时长",
  ring: "累计通信轮数",
  "tensor-parallel": "跨 rank 归约的逻辑元素数",
  pipeline: "全程时间槽",
  "fsdp-step": "累计参数 All-Gather 次数",
  "activation-checkpoint": "累计重算层数",
  moe: "跨 rank 分派",
  grouped: "未使用行槽",
  "sparse-blocks": "块内填充",
  "register-occupancy": "驻留 block 上界",
  "dispatch-combine": "去程远端副本",
  "expert-overlap": "当前策略总槽",
  "lru-cache": "缺失",
  "warp-divergence": "有效 lane·指令",
  "critical-path": "整步时长（μs）",
};
export function predictionFor(id: string, frames: Frame[]) {
  const last = frames.at(-1);
  const metric = last?.metrics.find(([label]) => label === targets[id]);
  if (!last || !metric) return null;
  const [metricLabel, raw] = metric;
  let label = metricLabel;
  let value: number;
  if (id === "memory-access") {
    const count = String(raw).match(/^(\d+)\s*×\s*32\s*B$/);
    if (!count) return null;
    label = "触及的 32 B sector 数";
    value = Number(count[1]);
  } else if (id === "streams") {
    const slots = String(raw).match(/^(\d+)\s*时隙$/);
    if (!slots) return null;
    value = Number(slots[1]);
    label = "完成所需时隙数";
  } else {
    if (typeof raw !== "number") return null;
    value = raw;
  }
  return { label, value, formula: last.formula };
}
