import type { ReadingLink } from "./types.ts";

const pins = {
  megatron: ["NVIDIA/Megatron-LM", "c550cf6c41c31cd3ec72e05c25ea0c979f2b6631"],
  tutel: ["microsoft/Tutel", "f6610fd55b6b694ad9f033306b87cf37468f87c3"],
  grouped: ["fanshiqing/grouped_gemm", "172fada89fa7364fe5d026b3a0dfab58b591ffdd"],
  blocks: ["databricks/megablocks", "952db33d6eac334d22c61e47a0d5d41446298784"],
};
export function source(
  project: keyof typeof pins,
  path: string,
  start: number,
  end: number,
  title: string,
): ReadingLink {
  const [repo, sha] = pins[project];
  return {
    title,
    url: `https://github.com/${repo}/blob/${sha}/${path}#L${start}-L${end}`,
  };
}
export const core = (file: string, start: number, end: number, title: string) =>
  source("megatron", "megatron/core/" + file, start, end, title);
export const util = "transformer/moe/moe_utils.py",
  router = "transformer/moe/router.py",
  dispatcher = "transformer/moe/token_dispatcher.py",
  layer = "transformer/moe/moe_layer.py",
  experts = "transformer/moe/experts.py",
  mapping = "tensor_parallel/mappings.py";
export const tutelPaper = {
  title: "Tutel：自适应并行与流水调度的实验",
  url: "https://proceedings.mlsys.org/paper_files/paper/2023/hash/5616d34cf8ff73942cfd5aa922842556-Abstract-mlsys2023.html",
};
export const blocksPaper = {
  title: "MegaBlocks：用块稀疏代数实现 dropless 专家",
  url: "https://proceedings.mlsys.org/paper_files/paper/2023/hash/5a54f79333768effe7e8927bcccffe40-Abstract-mlsys2023.html",
};
export const moeDemo = {
  title: "纸笔练习：两个进程的标量 MoE 更新",
  url: "/infra/textbook/moe-step/",
};
export const coreReader = {
  title: "跟读固定版本 Megatron 的六个分发步骤",
  url: "/infra/source/#megatron-dispatch",
};
