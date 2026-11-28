"""Reference solutions. To grade them, copy this file to training_tasks.py in a new directory."""
import math


def view_offset(shape, strides, base, coord):
    if len(shape) != len(strides) or len(shape) != len(coord):
        raise ValueError("rank mismatch")
    if any(index < 0 or index >= size for index, size in zip(coord, shape)):
        raise ValueError("coordinate outside shape")
    return base + sum(index * stride for index, stride in zip(coord, strides))


def block_tree(values, threads):
    if threads <= 0 or threads & (threads - 1):
        raise ValueError("threads must be a positive power of two")
    active = [sum(values[lane::threads]) for lane in range(threads)]
    frames = [active]
    while len(active) > 1:
        half = len(active) // 2
        active = [active[i] + active[i + half] for i in range(half)]
        frames.append(active)
    return frames


def ring_steps(rank, world):
    if world < 1 or not 0 <= rank < world:
        raise ValueError("invalid communicator or rank")
    frames = []
    for step in range(world - 1):
        frames.append(("RS", (rank-step) % world, (rank-step-1) % world))
    for step in range(world - 1):
        frames.append(("AG", (rank+1-step) % world, (rank-step) % world))
    return frames


def route_plan(topk, owner, world):
    if world < 1 or any(not 0 <= rank < world for rank in owner):
        raise ValueError("invalid world or owner")
    buckets = [[] for _ in range(world)]
    flat = 0
    for choices in topk:
        for expert in choices:
            if not 0 <= expert < len(owner):
                raise ValueError("unknown expert")
            buckets[owner[expert]].append(flat)
            flat += 1
    packed = [i for bucket in buckets for i in bucket]
    inverse = [0] * flat
    for packed_pos, original in enumerate(packed):
        inverse[original] = packed_pos
    return [len(bucket) for bucket in buckets], packed, inverse


def loss_weights(counts):
    if not counts or any(len(row) != len(counts[0]) for row in counts):
        raise ValueError("invalid rank-by-microbatch window")
    if any(count < 0 for row in counts for count in row):
        raise ValueError("negative token count")
    total = sum(map(sum, counts))
    if total == 0:
        return None
    return [[len(counts) * count / total for count in row] for row in counts]


def paired_speedup(baseline_ms, candidate_ms):
    if not baseline_ms or len(baseline_ms) != len(candidate_ms):
        raise ValueError("one measurement in each condition per pair required")
    if any(x <= 0 or not math.isfinite(x) for times in (baseline_ms, candidate_ms) for x in times):
        raise ValueError("positive finite times required")
    differences = [math.log(b) - math.log(c) for b, c in zip(baseline_ms, candidate_ms)]
    ratio = math.exp(math.fsum(differences) / len(differences))
    return ratio, sum(c < b for b, c in zip(baseline_ms, candidate_ms))
