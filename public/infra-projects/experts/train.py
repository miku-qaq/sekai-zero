"""两个真实 CPU/Gloo 进程运行专家并行更新，逐项与单进程稠密持有的参考对照。"""
import argparse
import json
from hashlib import sha256
import platform
from time import perf_counter_ns
from contextlib import nullcontext
from pathlib import Path
from tempfile import TemporaryDirectory

import torch
import torch.distributed as dist
import torch.multiprocessing as mp
from torch.profiler import ProfilerActivity, profile, record_function

from dispatch import make_plan, restore, start
from grouped import tile_experts
from layers import EXPERTS, HIDDEN, TOP_K, balance_term, batch_experts, fixture, reference, route


def loss_sum(y):
    return y.square().sum()


def step(rank, skew, overlap, expert_fn, timed=False):
    base = fixture(skew)
    local = slice(4 * rank, 4 * rank + 4)
    owned = slice(2 * rank, 2 * rank + 2)
    x, router, w1, w2 = [t.detach().clone().requires_grad_() for t in
                         (base[0][local], base[1], base[2][owned], base[3][owned])]
    routes = []
    for chunk in x.chunk(2):
        ids, gates, prob = route(chunk, router)
        routes.append((chunk, ids, gates, prob, make_plan(ids)))

    hist = torch.bincount(torch.cat([r[1].flatten() for r in routes]), minlength=EXPERTS)
    dist.all_reduce(hist)
    total = int(hist.sum()) // TOP_K
    fraction = hist.to(x.dtype) / (TOP_K * total)
    aux = sum(balance_term(r[3], fraction, total) for r in routes)
    if timed:
        dist.barrier()
        start_ns = perf_counter_ns()
    outputs = []
    tickets = {}
    for i, (chunk, ids, gates, prob, plan) in enumerate(routes):
        if i not in tickets:
            with record_function(f"dispatch-{i}"):
                tickets[i] = start(chunk, plan, overlap)
        ticket, incoming, local_ids = tickets.pop(i)
        with record_function(f"wait-dispatch-{i}"):
            ticket.finish()
        if overlap and i + 1 < len(routes):
            # 下一块的数据、编号及 recv splits 已具备。先入队，再做本块的专家计算。
            next_chunk, _, _, _, next_plan = routes[i + 1]
            with record_function(f"dispatch-{i+1}"):
                tickets[i+1] = start(next_chunk, next_plan, True)
        with record_function(f"expert-{i}"):
            z = expert_fn(incoming, local_ids, w1, w2)
        with record_function(f"combine-{i}"):
            outputs.append(restore(z, plan, gates))
    y = torch.cat(outputs)
    if timed:
        elapsed = torch.tensor(perf_counter_ns() - start_ns, dtype=torch.int64)
        dist.all_reduce(elapsed, op=dist.ReduceOp.MAX)
    local_loss = loss_sum(y) / (total * HIDDEN) + 0.01 * aux
    with record_function("backward"):
        local_loss.backward()
    # 专家所有权唯一；router 复制，且每张卡贡献的是全局目标的一部分。
    dist.all_reduce(router.grad)
    logged = torch.stack([local_loss.detach(), aux.detach()])
    dist.all_reduce(logged)

    oracle = [t.detach().clone().requires_grad_() for t in base]
    expected, expected_aux = reference(*oracle)
    objective = expected.square().mean() + 0.01 * expected_aux
    objective.backward()
    torch.testing.assert_close(y, expected[local])
    torch.testing.assert_close(logged, torch.stack([objective, expected_aux]))
    torch.testing.assert_close(x.grad, oracle[0].grad[local])
    for param, full, section in [(router, oracle[1], slice(None)),
                                 (w1, oracle[2], owned), (w2, oracle[3], owned)]:
        torch.testing.assert_close(param.grad, full.grad[section])
        with torch.no_grad():
            param.add_(param.grad, alpha=-0.05)
        torch.testing.assert_close(param, (full - 0.05 * full.grad)[section])

    row = torch.tensor([sum(r[4].send[d] for r in routes) for d in range(2)])
    rows = [torch.empty_like(row) for _ in range(2)]
    dist.all_gather(rows, row)
    matrix = torch.stack(rows)
    if rank == 0:
        if not skew:
            assert matrix.tolist() == [[5, 3], [4, 4]]
            assert hist.tolist() == [4, 5, 4, 3]
        else:
            assert matrix[:, 1].sum().item() == 0
        remote_rows = int(matrix.sum() - matrix.diagonal().sum())
        traffic = remote_rows * HIDDEN * x.element_size()
        if not timed:
            print(f"expert_op={expert_fn.__name__} schedule={'async' if overlap else 'serial'} skew={skew} "
              f"send={matrix.tolist()} expert_rows={hist.tolist()} "
              f"one_way_remote_activation_B={traffic} loss={logged[0].item():.8f}", flush=True)

    return int(elapsed) if timed else None


def benchmark(rank, output, expert_fn, layout):
    # 每次都核对梯度和更新；测量窗口仅为计划已知时的分发→专家→合并前向。
    samples = {"serial": [], "async": []}
    for trial in range(12):
        order = [False, True] if trial % 2 == 0 else [True, False]
        for overlap in order:
            elapsed_ns = step(rank, False, overlap, expert_fn, timed=True)
            if trial >= 3:
                samples["async" if overlap else "serial"].append(elapsed_ns)
    if rank == 0:
        folder = Path(__file__).resolve().parent
        result = {
            "torch": str(torch.__version__), "backend": "gloo", "device": "cpu",
            "architecture": platform.machine(), "os": platform.system(), "threads_per_rank": 1,
            "ranks": 2, "tokens": 8, "shape_H_I_E_K": [4, 6, 4, 2], "dtype": "float64",
            "expert_layout": layout,
            "warmup_pairs": 3, "timed_pairs": 9, "order": "alternating by trial",
            "scope": "rank-local wall from prepared splits to restored outputs, then max across ranks; excludes plan, router, loss, backward, reference and update",
            "source_sha256": {f: sha256((folder / f).read_bytes()).hexdigest() for f in ["layers.py", "grouped.py", "dispatch.py", "train.py"]},
            "max_rank_wall_ns": samples,
        }
        Path(output).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
        print(f"PASS 9 paired max-rank timings written: {output}")


def worker(rank, uri, mode, layout, trace_dir, benchmark_file):
    torch.set_num_threads(1)
    dist.init_process_group("gloo", init_method=uri, rank=rank, world_size=2)
    try:
        expert_fn = tile_experts if layout == "tiled" else batch_experts
        if benchmark_file:
            benchmark(rank, benchmark_file, expert_fn, layout)
            return
        schedules = [False, True] if mode == "both" else [mode == "async"]
        tracing = profile(activities=[ProfilerActivity.CPU], record_shapes=True) if trace_dir else nullcontext()
        with tracing as trace:
            for overlap in schedules:
                for skew in [False, True]:
                    step(rank, skew, overlap, expert_fn)
        if trace_dir:
            trace.export_chrome_trace(str(Path(trace_dir) / f"rank-{rank}.json"))
        if rank == 0:
            print("PASS EP=2: output, main+aux loss, input/router/expert gradients and SGD")
    finally:
        dist.destroy_process_group()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--schedule", choices=["serial", "async", "both"], default="both")
    parser.add_argument("--experts", choices=["padded", "tiled"], default="padded",
                        help="全体专家同容量 BMM，或按每位专家独立分配四行 tile")
    parser.add_argument("--trace-dir", help="每个 rank 写一个 Chrome trace JSON")
    parser.add_argument("--benchmark", help="以普通路由复跑 9 对串行/异步窗口，用 JSON 保存样本")
    args = parser.parse_args()
    if args.trace_dir and args.benchmark:
        parser.error("trace 与无 profiler 计时请分两次运行")
    if args.trace_dir:
        Path(args.trace_dir).mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as directory:
        mp.spawn(worker, args=((Path(directory) / "store").as_uri(), args.schedule, args.experts, args.trace_dir, args.benchmark),
                 nprocs=2, join=True)
