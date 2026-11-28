"""Run one distributed-systems worked example, or all of them. Python 3.9+, CPU."""
import argparse
import math
from itertools import accumulate


def optimizer_state():
    # FP32 weights and gradients; one optional momentum or two Adam moment arrays.
    persistent_and_grad = [10 * 4 * (2 + states) for states in (0, 1, 2)]
    assert persistent_and_grad == [80, 120, 160]
    w, lr, decay, g = 2, 0.1, 0.1, 1
    decoupled = w * (1 - lr * decay) - lr * g / abs(g)  # First bias-corrected step.
    coupled = w - lr * (g + decay * w) / abs(g + decay * w)
    assert math.isclose(decoupled, 1.88) and math.isclose(coupled, 1.9)
    return f"SGD/momentum/AdamW bytes={persistent_and_grad}, first AdamW w={decoupled:.2f}"


def distributed_sampler():
    def split(n, world, drop):
        size = (n // world if drop else math.ceil(n / world)) * world
        ids = [i % n for i in range(size)]
        return [ids[r::world] for r in range(world)]
    filled = split(5, 2, False)
    assert filled == [[0, 2, 4], [1, 3, 0]]
    assert split(5, 2, True) == [[0, 2], [1, 3]]
    assert [items[:len(items) // 2 * 2] for items in filled] == [[0, 2], [1, 3]]
    assert split(1, 3, False) == [[0], [0], [0]] and split(0, 3, False) == [[], [], []]
    return f"padded rank shards={filled}; sampler drop_last leaves ids 0..3"


def tensor_parallel_linear():
    x, w, g = (2, 3), ((1, 2), (3, 4)), (5, 7)
    cols = [sum(x[i] * w[i][j] for i in range(2)) for j in range(2)]
    row_partials = [[x[i] * val for val in w[i]] for i in range(2)]
    assert cols == [sum(c) for c in zip(*row_partials)] == [11, 16]
    local_dx = [[g[j] * w[i][j] for i in range(2)] for j in range(2)]
    dx = [sum(c) for c in zip(*local_dx)]
    dw = [[v * t for t in g] for v in x]
    assert dx == [19, 43] and dw == [[10, 14], [15, 21]]
    return f"y={cols}, column-shard dX partials={local_dx}, total={dx}"


def sequence_context_parallel():
    # Tags replace scalars. Send both token positions and intended head identities.
    before = [[(t, h) for t in range(2*r, 2*r+2) for h in range(4)] for r in range(2)]
    head_shards = [[(t,h) for src in before for t,h in src if h // 2 == rank]
                   for rank in range(2)]
    assert all(len(shard) == 8 and len({t for t,h in shard}) == 4 for shard in head_shards)
    restored = [sorted((t,h) for shard in head_shards for t,h in shard if t // 2 == rank)
                for rank in range(2)]
    assert restored == before
    assert sum(h // 2 != rank for rank, shard in enumerate(before) for t,h in shard) == 8
    return "sequence [2,4] to heads [4,2] and back; 8 remote scalar tags in first transpose"


def ring_attention():
    costs = [1, 2, 3, 4, 5, 6, 7, 8]
    contiguous = [sum(costs[:4]), sum(costs[4:])]
    zigzag = [sum(costs[t] for t in positions) for positions in ([0,1,6,7], [2,3,4,5])]
    assert contiguous == [10,26] and zigzag == [18,18]
    assert sum(zigzag) == 8 * 9 // 2
    # Ring transport still sends one half of the full KV tensor per rank for CP=2.
    return f"causal pair counts: contiguous={contiguous}, paired={zigzag}"


def zero_offload():
    # Three independent lanes, each serial. Each job uses D2H, update, H2D in order.
    lane_end = [0, 0, 0]
    ends = []
    for bucket in range(3):
        ready = 0
        for lane, duration in enumerate((2, 3, 1)):
            ready = max(ready, lane_end[lane]) + duration
            lane_end[lane] = ready
        ends.append(ready)
    assert ends == [6, 9, 12] and 3 * (2 + 3 + 1) == 18
    return f"bucket completion={ends}, serial finish=18"


def process_groups():
    def rank(d, p, t):
        return (d * 2 + p) * 2 + t
    dp = [rank(d, 1, 0) for d in range(2)]
    pp = [rank(1, p, 0) for p in range(2)]
    tp = [rank(1, 1, t) for t in range(2)]
    assert (dp, pp, tp) == ([2, 6], [4, 6], [6, 7])
    assert {rank(d, p, t) for d in range(2) for p in range(2) for t in range(2)} == set(range(8))
    return f"rank 6 DP={dp}, PP={pp}, TP={tp}"


def interleaved_pipeline():
    # None marks idle. Validate dependency and liveness for a concrete two-stage 1F1B.
    lanes = [["F0","F1",None,"B0","F2","B1",None,"B2"],
             [None,"F0","B0","F1","B1","F2","B2",None]]
    slots = [{event: i for i,event in enumerate(lane) if event} for lane in lanes]
    for m in range(3):
        f, b = f"F{m}", f"B{m}"
        assert slots[0][f] < slots[1][f] < slots[1][b] < slots[0][b]
    live = list(accumulate(0 if e is None else 1 if e[0]=="F" else -1 for e in lanes[0]))
    assert min(live) >= 0 and max(live) == 2 and live[-1] == 0
    physical = [0, 1, 0, 1]
    sends = sum(a != b for a,b in zip(physical,physical[1:]))
    assert sends == 3
    return f"stage-0 retained at slot end={live}, 4 logical chunks send {sends} times per forward"


def rdma_path():
    # Four 16 MB payloads share a 16 GB/s uplink with no startup or competing traffic.
    payload_mb, flows, uplink_gbs, device_gbs = 16, 4, 16, 8
    link_ms = payload_mb * flows / uplink_gbs
    isolated_ms = payload_mb / device_gbs
    assert link_ms == 4 and isolated_ms == 2
    return f"end-to-end lower bound={max(link_ms, isolated_ms):g} ms, isolated={isolated_ms:g} ms"


def ddp_buckets():
    def finish(width, alpha):
        ready = [2, 4, 7, 9]
        done = 0
        for left in range(0, len(ready), width):
            part = ready[left:left+width]
            done = max(done, max(part)) + alpha + len(part)  # 1 MiB/gradient at 1 MiB/ms.
        return done
    first = [finish(w, 1) for w in (1,2,4)]
    slow = [finish(w, 6) for w in (1,2,4)]
    assert first == [11,12,14] and slow == [30,20,19]
    return f"finish for 1/2/4 gradients per bucket: alpha=1 {first}, alpha=6 {slow}"


def global_grad_norm():
    shards = [3.,4.]
    norm = math.sqrt(sum(x*x for x in shards))
    clipped = [v * min(1., 2.5/norm) for v in shards]
    assert clipped == [1.5, 2.0] and math.isclose(math.hypot(*clipped), 2.5)
    clip = lambda x: max(-1, min(1, x))
    assert clip((6-2)/2) == 1 and (clip(6) + clip(-2))/2 == 0
    return f"unique-shard norm={norm:g}, clipped={clipped}; clipping before DDP changes the result"


def packed_resume():
    data = [3,2,1,4]
    def pack(cursor, pending):
        out = []
        for i in range(cursor, len(data)):
            if sum(data[j] for j in pending) + data[i] > 4:
                out.append(tuple(pending))
                pending = []
            pending.append(i)
        return out + ([tuple(pending)] if pending else [])
    full = pack(0, [])
    restored = [(0,)] + pack(2, [1])
    lost = [(0,)] + pack(2, [])
    assert full == restored == [(0,), (1, 2), (3,)] and lost != full
    assert sum(n-1 for n in data) == 6
    return f"packs={full}, checkpoint needs cursor 2 and pending doc 1; valid next-token labels=6"


def cluster_triage():
    # Half-open wall-clock intervals. The first attempt's last minute is replayed.
    submitted, allocated, first_step, failed, restarted, done = 0, 12, 14, 20, 25, 29
    queue = allocated - submitted
    work = failed - first_step + done - restarted
    replay = 1
    assert (queue, work, work - replay, done - submitted) == (12,10,9,29)
    return "wall=29 min: queue=12, setup=2, running=10 (1 replay), recovery wait=5"


def dropless_tiles():
    counts, capacity, tile = [5,1,0,2], 3, 4
    kept = [min(capacity, n) for n in counts]
    tiles = [math.ceil(n/tile) for n in counts]
    assert sum(counts)-sum(kept) == 2 and tiles == [2,1,0,1]
    assert sum(tiles)*tile == 16 and sum(counts)==8
    assert sum(math.ceil(n/tile) for n in [4,4,0,0])*tile == 8
    return f"capacity drops=2, padded dropless slots={sum(tiles)*tile}, useful rows=8"


def scaling_experiment():
    # One fixed 1200-token training update, then a weak-scaling counterexample.
    one_time, four_time = 120, 40
    speedup = one_time/four_time
    weak_token_ratio = (4800/150)/(1200/120)
    assert speedup == 3 and speedup/4 == 0.75 and weak_token_ratio==3.2
    assert 4*four_time == 160
    return f"strong speedup={speedup:g}, efficiency={speedup/4:.0%}, device-ms=160 vs 120; weak throughput ratio={weak_token_ratio:g}"


CASES = {f.__name__.replace("_", "-"): f for f in (
    optimizer_state, distributed_sampler, tensor_parallel_linear, sequence_context_parallel,
    ring_attention, zero_offload, process_groups, interleaved_pipeline, rdma_path,
    ddp_buckets, global_grad_norm, packed_resume, cluster_triage, dropless_tiles, scaling_experiment,
)}
if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", choices=["all", *CASES], nargs="?", default="all")
    selection = parser.parse_args().case
    for name, run in CASES.items():
        if selection in ("all", name):
            print(f"{name}: {run()}")
