"""One issue slot, round-robin, one load and one dependent use per warp."""
import argparse


def simulate(warps: int, latency: int) -> list[str]:
    if warps < 1 or latency < 1:
        raise ValueError("warps and latency must both be positive")
    # pc: 0 = load, 1 = use, 2 = finished. Times are model cycles.
    pc = [0] * warps
    ready_at = [0] * warps
    cursor, finished = 0, 0
    trace = []
    while finished < warps:
        cycle = len(trace)
        for offset in range(warps):
            w = (cursor + offset) % warps
            if pc[w] == 2 or ready_at[w] > cycle:
                continue
            if pc[w] == 0:
                trace.append(f"W{w} LD")
                ready_at[w] = cycle + latency
            else:
                trace.append(f"W{w} USE")
                finished += 1
            pc[w] += 1
            cursor = (w + 1) % warps
            break
        else:
            trace.append("idle")
    return trace


def self_test() -> None:
    assert simulate(1, 3) == ["W0 LD", "idle", "idle", "W0 USE"]
    for warps in range(1, 9):
        for latency in range(1, 12):
            trace = simulate(warps, latency)
            assert trace.count("idle") == max(0, latency - warps)
            for w in range(warps):
                assert trace.index(f"W{w} USE") - trace.index(f"W{w} LD") >= latency


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--warps", type=int, choices=range(1, 33), default=2)
    parser.add_argument("--latency", type=int, choices=range(1, 65), default=4)
    args = parser.parse_args()
    self_test()
    timeline = simulate(args.warps, args.latency)
    for cycle, event in enumerate(timeline):
        print(f"{cycle:3d}  {event}")
    print(f"model cycles={len(timeline)}, idle slots={timeline.count('idle')}")
