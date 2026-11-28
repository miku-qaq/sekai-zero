"""CPU models for grid-stride traversal, bank mapping, tail reduction and residency."""
from collections import defaultdict
from math import ceil


def owners(length, blocks, threads):
    visits = [[] for _ in range(length)]
    for thread in range(blocks * threads):
        for i in range(thread, length, blocks * threads):
            visits[i].append(thread)
    return visits


def bank_rounds(words):
    banks = defaultdict(set)
    for word in words:
        banks[word % 32].add(word)
    return max((len(addresses) for addresses in banks.values()), default=0)


def tail_reduce(values):
    lanes = list(values) + [0] * (32 - len(values))
    for offset in (16, 8, 4, 2, 1):
        old = lanes.copy()
        for i in range(32 - offset):
            lanes[i] += old[i + offset]
    return lanes[0]


def resident(threads, registers, shared):
    # Hypothetical SM. Whole blocks only, excluding allocation granularity.
    return min(32, 2048 // threads, 65536 // (threads * registers), 65536 // shared)


def main():
    for n in (0, 1, 7, 8, 9, 10, 1025):
        for blocks, threads in ((1, 1), (2, 4), (3, 32)):
            assert owners(n, blocks, threads) == [[i % (blocks * threads)] for i in range(n)]
    words = list(range(32))
    assert [bank_rounds([i * pitch for i in words]) for pitch in (32, 33, 34)] == [32, 1, 2]
    assert bank_rounds([7] * 32) == 1
    for count in range(33):
        values = [i - 7 for i in range(count)]
        assert tail_reduce(values) == sum(values)
    assert tail_reduce(list(range(1, 20))) == 190
    assert resident(256, 64, 8192) == 4
    assert resident(256, 65, 8192) == 3
    assert resident(256, 32, 32768) == 2
    assert ceil(33 / 32) == 2
    print("PASS grid ownership; bank rounds=32,1,2 and broadcast=1; tail=190; blocks=4,3,2")


if __name__ == "__main__":
    main()
