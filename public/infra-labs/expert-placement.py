"""Compare explicit two-rank MoE layouts with training-step byte accounting and a replica update."""
from itertools import permutations
from math import isclose

# Rows: source ranks. Columns: experts A and B. Units: selected token rows per step.
DEMAND = ((2, 6), (6, 2))
REVERSED = ((6, 2), (2, 6))
ROW_KIB = 2
STATE_KIB = 32
GRAD_KIB = 10


def remote_rows(demand, owners):
    return sum(n for src, row in enumerate(demand)
               for expert, n in enumerate(row) if src != owners[expert])


def forward_kib(demand, owners):
    return 2 * ROW_KIB * remote_rows(demand, owners)  # Dispatch plus forward combine.


def training_kib(demand, owners):
    # The two backward transfers have the same row count and dtype in this model.
    return 2 * forward_kib(demand, owners)


def migrated_kib(old, new):
    return STATE_KIB * sum(a != b for a, b in zip(old, new))


def replica_update():
    # A has two local shards of training data. Per-token derivative at w=0 is -target.
    targets = ((1, 1), (3, 3, 3, 3, 3, 3))
    n = sum(map(len, targets))
    sums = [-sum(local) for local in targets]
    owner_grad = sum(sums) / n
    learning_rate = 0.1
    replicas = [0.0, 0.0]
    for rank in range(2):
        replicas[rank] -= learning_rate * owner_grad
    stale = [-learning_rate * g / len(rows) for g, rows in zip(sums, targets)]
    assert replicas == [0.25, 0.25] and isclose(stale[0], 0.1) and isclose(stale[1], 0.3)
    assert not isclose(sum(stale) / 2, replicas[0])
    return replicas


if __name__ == "__main__":
    old, new = tuple(permutations((0, 1)))
    assert [sum(r[e] for r in DEMAND) for e in range(2)] == [8, 8]
    assert [remote_rows(DEMAND, x) for x in (old, new)] == [12, 4]
    assert [forward_kib(DEMAND, x) for x in (old, new)] == [48, 16]
    assert [training_kib(DEMAND, x) for x in (old, new)] == [96, 32]
    migration = migrated_kib(old, new)
    assert migration == 64 and migrated_kib(old, old) == 0
    assert [migration + n * training_kib(DEMAND, new) - n * training_kib(DEMAND, old)
            for n in (0, 1, 2)] == [64, 0, -64]
    # Counterexample: second step favors the original layout.
    assert sum(training_kib(d, old) for d in (DEMAND, REVERSED)) == 128
    assert migration + sum(training_kib(d, new) for d in (DEMAND, REVERSED)) == 192
    assert training_kib(((0, 0), (0, 0)), new) == 0
    # Two full replicas per expert, local dispatch. Two ranks together transmit
    # one gradient buffer in each direction per expert for logical SUM all-reduce.
    sync_kib = 2 * 2 * GRAD_KIB
    assert training_kib(DEMAND, new) < sync_kib < training_kib(DEMAND, old)
    print("training KiB: old=96, swap=32; migration=64; tie after 1 step")
    print(f"local replicas: forward remote=0 KiB, gradient sync={sync_kib} KiB, w={replica_update()}")
