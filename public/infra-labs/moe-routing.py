"""Two-rank, top-2, dropless dispatch and combine with scalar experts."""
from collections import Counter
from math import isclose

# Each token is (origin rank, activation, ((expert, gate weight), ...)).
TOKENS = [(0, 2., ((0, .6), (2, .4))), (0, 3., ((1, .7), (3, .3))),
          (1, 5., ((2, .8), (3, .2))), (1, 7., ((0, .9), (1, .1)))]


def expert(expert_id, value):
    return (expert_id + 1) * value


def run(tokens):
    queues = [[] for _ in range(4)]
    transfers = [[0, 0], [0, 0]]
    for index, (origin, value, gates) in enumerate(tokens):
        for dest_expert, weight in gates:
            transfers[origin][dest_expert // 2] += 1
            queues[dest_expert].append((index, value, weight))
    result = [0.] * len(tokens)
    for expert_id, queue in enumerate(queues):
        for index, value, weight in queue:
            result[index] += weight * expert(expert_id, value)
    expected = [sum(weight * expert(e, value) for e, weight in gates)
                for _, value, gates in tokens]
    assert all(isclose(a, b) for a, b in zip(result, expected))
    # Build independent counts from original routes before looking at any queues.
    destinations = Counter((src, e // 2) for src, _, gates in tokens for e, _ in gates)
    expert_counts = Counter(e for _, _, gates in tokens for e, _ in gates)
    for src, row in enumerate(transfers):
        assert row == [destinations[src, target] for target in range(len(row))]
    assert [len(q) for q in queues] == [expert_counts[e] for e in range(len(queues))]
    print("copies by origin × destination:", transfers)
    print("loads:", list(map(len, queues)), "outputs:", result)


if __name__ == "__main__":
    run(TOKENS)
