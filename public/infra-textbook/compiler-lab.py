"""Run: python3 compiler-lab.py. All costs below are declared model inputs in ms."""
import argparse
import math
from itertools import product


def interpret(nodes, x):
    values = {"input": list(x)}
    for name, op, source in nodes:
        arg = values[source]
        if op == "twice":
            values[name] = [2 * v for v in arg]
        elif op == "relu":
            values[name] = [max(0, v) for v in arg]
        elif op == "fused":
            values[name] = [max(0, 2*v) for v in arg]
        else:
            raise ValueError(op)
    return values


def fuse(nodes, outputs):
    # Match adjacent nodes only in this pure, same-dtype, single-input IR.
    users = [source for _, _, source in nodes] + list(outputs)
    result = []
    for name, op, source in nodes:
        if op == "relu" and result and result[-1][:2] == (source, "twice") and users.count(source) == 1:
            _, _, earlier = result.pop()
            result.append((name, "fused", earlier))
        else:
            result.append((name, op, source))
    return result


def placements(memory_limit, transition_ms=4):
    if not math.isfinite(transition_ms) or transition_ms < 0:
        raise ValueError("transition cost must be finite and nonnegative")
    # Two serial layers; tuples give measured-by-nobody input costs (compute, live memory).
    options = [[(4,6),(2,4)],[(2,5),(3,3)]]  # strategy R or S at each layer
    for a,b in product(range(2), repeat=2):
        ac,am=options[0][a]; bc,bm=options[1][b]
        transition=0 if a==b else transition_ms
        peak=max(am,bm)  # model reclaims the first layer's buffer before the second
        if peak<=memory_limit:
            yield (ac+transition+bc,"RS"[a]+"RS"[b],peak)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--transition-ms", type=float, default=4.0,
                        help="synthetic cost in milliseconds for changing layer placement")
    args = parser.parse_args()
    if not math.isfinite(args.transition_ms) or args.transition_ms < 0:
        parser.error("--transition-ms must be finite and nonnegative")
    nodes=[("t","twice","input"),("y","relu","t")]
    for outputs in [["y"], ["t","y"]]:
        optimized=fuse(nodes,outputs)
        for x in [[],[-2,0,3],[1,-1]]:
            before,after=interpret(nodes,x),interpret(optimized,x)
            assert all(before[k]==after[k] for k in outputs)
        print("outputs", outputs, "ops", [op for _,op,_ in optimized])
    assert list(fuse(nodes, ["t","y"]))==nodes
    print("transition (ms)", args.transition_ms)
    for budget in [3,4,6]:
        print("budget",budget,"best",min(placements(budget, args.transition_ms),default=None))
    assert min(placements(6)) == (5,"SS",4)
    assert min(placements(4)) == (5,"SS",4)
    assert not list(placements(3))
    assert min(placements(6, 0.5)) == (4.5, "SR", 5)
