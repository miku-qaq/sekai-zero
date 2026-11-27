"""Route CP-sharded tokens to local expert functions and back on eight logical ranks."""
from collections import Counter


def main():
    inboxes = [[] for _ in range(8)]
    replies = [[] for _ in range(8)]
    dispatch = Counter()

    for source in range(8):
        sample, segment = divmod(source, 2)  # Attention DP=4 × CP=2, TP=1
        replica = source // 4               # MoE EDP=2 × EP=4, ETP=1
        for local_row in range(2):
            token = 2 * segment + local_row
            value = 4 * sample + token + 1
            expert = (token + 2 * sample) % 4
            destination = 4 * replica + expert
            inboxes[destination].append((source, local_row, value))
            dispatch[source, destination] += 1

    for owner, rows in enumerate(inboxes):
        local_expert = owner % 4
        for source, local_row, value in rows:
            expert_result = value * (local_expert + 1)
            replies[source].append((local_row, expert_result))

    outputs = {}
    for source, rows in enumerate(replies):
        sample, segment = divmod(source, 2)
        assert sorted(index for index, _ in rows) == [0, 1]
        for local_row, value in rows:
            outputs[sample, 2 * segment + local_row] = value

    # Independent unsharded reference, evaluated directly per sample and token.
    expected = {(d, t): (4*d+t+1) * (1+(t+2*d) % 4) for d in range(4) for t in range(4)}
    work = [len(rows) for rows in inboxes]
    remote = sum(n for (source, dest), n in dispatch.items() if source != dest)
    assert outputs == expected and work == [2] * 8 and remote == 12
    print(f"tokens={len(outputs)} remote dispatches={remote} work per owner={work}")


if __name__ == "__main__":
    main()
