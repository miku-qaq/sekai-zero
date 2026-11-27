"""Trace a ring sum all-reduce, one scalar chunk per rank and step."""
import argparse


def ring(ranks):
    data = [[10 * (rank + 1) + col for col in range(ranks)] for rank in range(ranks)]
    expected = list(map(sum, zip(*data)))
    sent = 0
    for phase in ("reduce-scatter", "all-gather"):
        for step in range(ranks - 1):
            sends = []
            for rank, row in enumerate(data):
                first_chunk = rank - 1 if phase == "reduce-scatter" else rank
                chunk = (first_chunk - step) % ranks
                sends.append(((rank + 1) % ranks, chunk, row[chunk]))
            for dst, chunk, value in sends:
                if phase == "reduce-scatter":
                    data[dst][chunk] += value
                else:
                    data[dst][chunk] = value
            sent += 1
            print(phase, step + 1, "rank 0:", data[0])
        if phase == "reduce-scatter":
            assert all(row[rank] == expected[rank] for rank, row in enumerate(data))
    assert all(row == expected for row in data)
    assert sent == 2 * (ranks - 1)
    print("PASS — chunks sent per rank:", sent)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ranks", type=int, choices=range(2, 17), default=4, nargs="?")
    ring(parser.parse_args().ranks)
