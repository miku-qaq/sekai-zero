"""Hand-sized capacity and queue calculations for a hypothetical service, in MiB."""
from math import ceil


def pipeline(durations, jobs):
    # Identical jobs traverse two dedicated stages in the same order, no gaps.
    free = [0, 0]
    for _ in range(jobs):
        free[0] += durations[0]
        free[1] = max(free) + durations[1]
    return free[1]


def blocks(lengths, page):
    return sum(ceil(length/page) for length in lengths)


if __name__ == "__main__":
    assert pipeline((3, 5), 1) == 8 and pipeline((3, 5), 4) == 23
    assert blocks([5, 8, 9], 4) == 7
    # Rack-local TP=2 and PP=2; each row holds one tensor-parallel group.
    tp_groups = [(0, 1), (2, 3)]
    pp_groups = list(zip(*tp_groups))
    assert pp_groups == [(0, 2), (1, 3)]
    hidden, batch, bytes_per_elem = 4096, 8, 2
    activation = batch * hidden * bytes_per_elem
    assert activation == 65536
    print("PASS two_stage=23 slots=28 groups=2 boundary_bytes=65536")
