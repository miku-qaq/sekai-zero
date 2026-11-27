"""Count FP32 payloads in one logical channel of NCCL v2.22.3-1's runRing.

The caller supplies the chunk size. This CPU exercise does not select a topology,
execute NCCL primitives, time a GPU, or count protocol metadata.
"""
import argparse
import math


def account(ranks, elements, chunk_elements):
    if ranks < 2 or elements < 1 or chunk_elements < 4 or chunk_elements % 4:
        raise ValueError("need at least 2 ranks, positive elements, and chunk size in multiples of 4 FP32 elements")

    # Per source, loopCount is fixed before the final stripe's chunkCount is adjusted.
    stripes, tail = divmod(elements, ranks * chunk_elements)
    sent = [0] * ranks
    received = [0] * ranks
    tail_sizes = []
    if tail:
        per_rank = (tail + ranks - 1) // ranks
        aligned = (per_rank + 3) // 4 * 4  # alignUp(divUp(tail, ranks), 16/sizeof(float))
        tail_sizes = [max(0, min(aligned, tail - i * aligned)) for i in range(ranks)]
    for sizes, copies in (([chunk_elements] * ranks, stripes), (tail_sizes, int(tail > 0))):
        if not copies:
            continue
        for r in range(ranks):
            # send; recvReduceSend; directRecvReduceCopySend; directRecvCopySend; directRecv.
            descending = [(r - j) % ranks for j in range(2, ranks)]
            forwards = [(r - j) % ranks for j in range(1, ranks - 1)]
            both = descending + [r] + forwards
            send_chunks = [(r - 1) % ranks] + both
            recv_chunks = both + [(r + 1) % ranks]
            sent[r] += 4 * copies * sum(sizes[c] for c in send_chunks)
            received[r] += 4 * copies * sum(sizes[c] for c in recv_chunks)

    assert all(sent[r] == received[(r + 1) % ranks] for r in range(ranks))
    assert sum(sent) == sum(received) == 2 * (ranks - 1) * elements * 4
    return sent, received, tail_sizes


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ranks", type=int, choices=range(2, 33), default=4, metavar="2..32")
    parser.add_argument("--elements", type=int, default=17, help="FP32 elements per rank")
    parser.add_argument("--chunk-elements", type=int, default=8, help="full chunk width in FP32 elements")
    parser.add_argument("--time-us", type=float, help="optional external time in microseconds for bandwidth conversion")
    args = parser.parse_args()
    if args.time_us is not None and not (math.isfinite(args.time_us) and args.time_us > 0):
        parser.error("--time-us must be finite and positive")
    try:
        sent, received, tail = account(args.ranks, args.elements, args.chunk_elements)
    except ValueError as error:
        parser.error(str(error))
    print("tail chunk elements:", tail)
    print("sent bytes by ring index:", sent)
    print("received bytes by ring index:", received)
    print(f"PASS: group sent {sum(sent)} B, mean per rank {sum(sent)/args.ranks:g} B")
    if args.time_us is not None:
        algbw = (4 * args.elements) / (1000 * args.time_us)
        busbw = algbw * 2 * (args.ranks - 1) / args.ranks
        print(f"from supplied {args.time_us:g} us: algbw={algbw:.6g}, busbw={busbw:.6g} GB/s")


if __name__ == "__main__":
    main()
