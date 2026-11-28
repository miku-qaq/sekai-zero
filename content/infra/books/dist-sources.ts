import type { ReadingLink } from "./types.ts";

export const doc = (title: string, url: string): ReadingLink => ({ title, url });
export const torchDoc = (title: string, page: string) =>
  doc(title, "https://docs.pytorch.org/docs/2.9/" + page);
export const lab = (title: string, slug: string) =>
  doc(title, "/infra/labs/" + slug + "/");
export const projectB = doc("在同一台机器上跑 Project B", "/infra/projects/training/");
export const ddpTrail = doc(
  "跟读 PyTorch reducer 的固定版本代码",
  "/infra/source/#ddp-reducer",
);
export const ringTrail = doc(
  "跟读 NCCL 环形规约的固定版本代码",
  "/infra/source/#nccl-ring",
);
export const torchDist = torchDoc("PyTorch 2.9 · Distributed API", "distributed.html");
export const autograd = torchDoc(
  "PyTorch 2.9 · Autograd mechanics",
  "notes/autograd.html",
);
export const ncclGuide = doc(
  "NCCL 用户指南 · 集合通信语义",
  "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/usage/collectives.html",
);
export const zeroPaper = doc(
  "ZeRO · 内存冗余分析与实验",
  "https://arxiv.org/abs/1910.02054",
);
export const ds = (title: string, file: string, line: number) =>
  doc(
    title,
    "https://github.com/deepspeedai/DeepSpeed/blob/e2dc3eeb1923073e32739596a4fd051417d4ff92/deepspeed/" +
      file +
      "#L" +
      line,
  );
