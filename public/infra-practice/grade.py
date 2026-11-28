"""Offline checker. Keep this file beside training_tasks.py. Python 3.9+."""
import argparse
import math
import sys
from collections import Counter

import training_tasks as student


def equal(received, expected):
    if isinstance(expected, float):
        if not isinstance(received, (int, float)) or not math.isclose(
            received, expected, rel_tol=1e-8, abs_tol=1e-10
        ):
            raise AssertionError(f"expected {expected!r}, got {received!r}")
    elif isinstance(expected, (list, tuple)):
        if not isinstance(received, (list, tuple)) or len(received) != len(expected):
            raise AssertionError(f"expected {expected!r}, got {received!r}")
        for index, (actual, correct) in enumerate(zip(received, expected)):
            try:
                equal(actual, correct)
            except AssertionError as error:
                raise AssertionError(f"at [{index}] {error}") from error
    elif received != expected:
        raise AssertionError(f"expected {expected!r}, got {received!r}")


def sample(label, function, arguments, expected):
    def run():
        equal(function(*arguments), expected)
    return f"{label} {arguments!r}", run


def invalid(label, function, arguments):
    def run():
        try:
            function(*arguments)
        except ValueError:
            return
        raise AssertionError("expected ValueError")
    return f"{label} {arguments!r}", run


def check_ring(world):
    # Each element is an independent integer contributed by a single rank.
    # Copy send buffers before applying any receiver update to preserve simultaneity.
    def run():
        plans = [student.ring_steps(r, world) for r in range(world)]
        buffers = [[{r} for _ in range(world)] for r in range(world)]
        for plan in plans:
            equal(len(plan), 2 * (world - 1))
        for step in range(2 * (world - 1)):
            payloads = []
            for rank, plan in enumerate(plans):
                phase, send, recv = plan[step]
                equal(phase, "RS" if step < world - 1 else "AG")
                if not (0 <= send < world and 0 <= recv < world):
                    raise AssertionError("chunk id out of bounds")
                equal(send, rank if step == 0 else plan[step - 1][2])
                equal(send, plans[(rank + 1) % world][step][2])
                payloads.append(buffers[rank][send].copy())
            for rank, plan in enumerate(plans):
                phase, _, recv = plan[step]
                other = payloads[(rank - 1) % world]
                if phase == "RS":
                    if not other.isdisjoint(buffers[rank][recv]):
                        raise AssertionError("duplicate contribution during reduce-scatter")
                    buffers[rank][recv].update(other)
                else:
                    buffers[rank][recv] = other
        wanted = set(range(world))
        if any(chunk != wanted for per_rank in buffers for chunk in per_rank):
            raise AssertionError("final buffers lack contributions")
    return f"end-to-end all-reduce with {world} ranks", run


def check_route():
    def run():
        topk = [[2, 0], [1, 3], [0, 1]]
        owner = [2, 0, 2, 0]
        counts, packed, inverse = student.route_plan(topk, owner, 3)
        flat = [expert for token in topk for expert in token]
        equal(sorted(packed), list(range(len(flat))))
        equal([packed[pos] for pos in inverse], list(range(len(flat))))
        destinations = [owner[flat[i]] for i in packed]
        equal(destinations, sorted(destinations))
        occurrences = Counter(destinations)
        equal(counts, [occurrences[r] for r in range(3)])
        for rank in range(3):
            equal([i for i in packed if owner[flat[i]] == rank],
                  [i for i, expert in enumerate(flat) if owner[expert] == rank])
    return "stable destination packing and inverse permutation", run


def check_ddp():
    def run():
        counts = [[1, 3], [0, 4]]
        local_mean_gradients = [[4, 2], [0, 10]]
        weights = student.loss_weights(counts)
        equal(weights, [[0.25, 0.75], [0.0, 1.0]])
        reduced = sum(sum(w*g for w, g in zip(row_w, row_g))
                      for row_w, row_g in zip(weights, local_mean_gradients)) / 2
        equal(reduced, 6.25)
    return "two-rank weighted update vs concatenated tokens", run


def suites():
    f = student
    return {
        "view": [
            sample("column-strided view", f.view_offset, ([2,3],[1,4],2,[1,2]), 11),
            sample("broadcast stride", f.view_offset, ([7],[0],3,[6]), 3),
            sample("rank-zero scalar", f.view_offset, ([],[],5,[]), 5),
            invalid("axis outside shape", f.view_offset, ([2],[1],0,[2])),
            invalid("negative coordinate", f.view_offset, ([2],[1],0,[-1])),
            invalid("rank mismatch", f.view_offset, ([2,3],[1],0,[0,0])),
            invalid("empty axis", f.view_offset, ([0],[1],0,[0])),
        ],
        "block": [
            sample("ragged block", f.block_tree, ([1,2,3,4,5,6,7],4), [[6,8,10,4],[16,12],[28]]),
            sample("idle lanes", f.block_tree, ([5],4), [[5,0,0,0],[5,0],[5]]),
            sample("single lane", f.block_tree, ([2,3,-1],1), [[4]]),
            sample("zero values", f.block_tree, ([],2), [[0,0],[0]]),
            invalid("non-power-of-two", f.block_tree, ([1],3)),
            invalid("zero threads", f.block_tree, ([],0)),
        ],
        "ring": [
            sample("rank zero, two ranks", f.ring_steps, (0,2), [("RS",0,1),("AG",1,0)]),
            sample("single rank", f.ring_steps, (0,1), []),
            check_ring(3), check_ring(4), check_ring(7),
            invalid("rank outside communicator", f.ring_steps, (3,3)),
            invalid("empty communicator", f.ring_steps, (0,0)),
        ],
        "route": [
            sample("repeated destination", f.route_plan, ([[0,2],[1,0]], [1,0,1], 2), ([1,3],[2,0,1,3],[1,2,0,3])),
            sample("empty local batch", f.route_plan, ([],[0,1],2), ([0,0],[],[])),
            check_route(),
            invalid("unknown expert", f.route_plan, ([[2]],[0,1],2)),
            invalid("negative expert id", f.route_plan, ([[-1]],[0,1],2)),
            invalid("expert owner outside group", f.route_plan, ([],[0,2],2)),
            invalid("empty process group", f.route_plan, ([],[],0)),
        ],
        "weights": [
            check_ddp(),
            sample("all padding: collectively skip", f.loss_weights, ([[0,0],[0,0]],), None),
            sample("four ranks, only one nonempty", f.loss_weights, ([[0],[0],[1],[0]],), [[0],[0],[4],[0]]),
            invalid("counts below zero", f.loss_weights, ([[2,-1]],)),
            invalid("ragged synchronization windows", f.loss_weights, ([[2],[1,4]],)),
            invalid("no participating rank", f.loss_weights, ([],)),
        ],
        "pairs": [
            sample("mixed directions", f.paired_speedup, ([10,20,8],[5,10,16]), (2**(1/3),2)),
            sample("ties", f.paired_speedup, ([3,6],[3,6]), (1.0,0)),
            sample("all slower", f.paired_speedup, ([1,2],[2,4]), (0.5,0)),
            invalid("missing pair", f.paired_speedup, ([2,2],[1])),
            invalid("nonpositive time", f.paired_speedup, ([2],[0])),
            invalid("nonfinite time", f.paired_speedup, ([math.inf],[1])),
            invalid("empty experiment", f.paired_speedup, ([],[])),
        ],
    }


def main():
    groups = suites()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("task", nargs="?", default="all", choices=["all", *groups])
    selected = parser.parse_args().task
    passed = 0
    total = 0
    for name, tests in groups.items():
        if selected not in ("all", name):
            continue
        print(f"\n[{name}]")
        for label, run in tests:
            total += 1
            try:
                run()
            except Exception as error:
                print(f"  FAIL {label}: {type(error).__name__}: {error}")
            else:
                passed += 1
                print(f"  PASS {label}")
    print(f"\n{passed}/{total} cases passed")
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(main())
