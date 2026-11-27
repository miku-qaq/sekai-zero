"""Exact enumeration of a synthetic four-layer, two-stage search space (no GPU)."""
import argparse
from itertools import product

# Each tuple is (one-direction service time in model ticks, per-device memory units).
# D splits the microbatch across two data replicas; T splits the layer across two devices.
LAYERS = [
    {"D": (4, 5), "T": (3, 3)},
    {"D": (3, 5), "T": (6, 2)},
    {"D": (3, 5), "T": (5, 2)},
    {"D": (5, 6), "T": (3, 3)},
]
MICROBATCHES = 4


def pipeline_ticks(stations):
    """Independent flow-shop oracle. One slot of service at each station per job."""
    ready = [0] * len(stations)
    for _ in range(MICROBATCHES):
        previous = 0
        for station, cost in enumerate(stations):
            ready[station] = max(ready[station], previous) + cost
            previous = ready[station]
    return ready[-1]


def evaluate(cut, layouts, memory, conversion):
    times, peaks = [], []
    for begin, end in ((0, cut), (cut, len(LAYERS))):
        chosen = [LAYERS[i][layouts[i]] for i in range(begin, end)]
        peaks.append(sum(mem for _, mem in chosen))
        transitions = sum(layouts[i-1] != layouts[i] for i in range(begin+1, end))
        times.append(sum(ticks for ticks, _ in chosen) + conversion * transitions)
    if max(peaks) > memory:
        return None
    crossing = 1 + conversion * (layouts[cut-1] != layouts[cut])
    stations = (times[0], crossing, times[1])
    # Flush forward, then symmetric backward with no simultaneous directions.
    predicted = 2 * (sum(stations) + (MICROBATCHES - 1) * max(stations))
    traced = pipeline_ticks(stations) + pipeline_ticks(tuple(reversed(stations)))
    assert traced == predicted
    return predicted, cut, "".join(layouts), tuple(peaks), stations


def enumerate_plans(memory, conversion):
    results = []
    for cut in range(1, len(LAYERS)):
        for layout in product("DT", repeat=len(LAYERS)):
            row = evaluate(cut, layout, memory, conversion)
            if row is not None:
                results.append(row)
    return sorted(results)


def show(label, row):
    if row is None:
        print(f"{label}: no feasible plan")
        return
    ticks, cut, layout, peaks, stations = row
    print(f"{label}: {layout[:cut]}|{layout[cut:]} predicted_ticks={ticks} "
          f"stage_memory={peaks} stations={stations}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--memory", type=int, default=9, help="per-device synthetic budget")
    parser.add_argument("--conversion", type=int, default=1, help="ticks per layout change")
    args = parser.parse_args()
    if min(args.memory, args.conversion) < 0:
        parser.error("cost and budget must be nonnegative")
    plans = enumerate_plans(args.memory, args.conversion)
    uniform = [row for row in plans if len(set(row[2])) == 1]
    print(f"synthetic candidates=48 feasible={len(plans)}")
    show("best", plans[0] if plans else None)
    show("best uniform", uniform[0] if uniform else None)
    if plans:
        ties = [row for row in plans if row[0] == plans[0][0]]
        print(f"minimizers={len(ties)}")
