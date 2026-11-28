"""Compute earliest finish times under specified dependencies and lane ordering."""
from graphlib import TopologicalSorter


def schedule(backward=6, transfer=3, shared_lane=False):
    after = {"forward": [], "backward": ["forward"], "pack": ["forward"],
             "transfer": ["pack"], "update": ["transfer", "backward"]}
    if shared_lane:
        after["backward"].append("transfer")
    duration = {"forward": 3, "backward": backward, "pack": 2,
                "transfer": transfer, "update": 2}
    finish = {}
    for name in TopologicalSorter(after).static_order():
        start = max((finish[dep] for dep in after[name]), default=0)
        finish[name] = start + duration[name]
        print(f"{name:10s} {start:2d} -> {finish[name]:2d}")
    return finish["update"]


if __name__ == "__main__":
    for args, expected in [((), 11), ((6, 1), 11), ((4, 3), 10), ((6, 3, True), 16)]:
        measured = schedule(*args)
        assert measured == expected
        print(f"model makespan={measured}")
    print("PASS baseline=11 faster_transfer=11 faster_backward=10 serialized=16")
