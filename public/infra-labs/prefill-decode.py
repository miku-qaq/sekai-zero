"""计算单个线性层的算术强度，并从客户端时间戳复算延迟。仅需标准库。"""
import argparse
import math
from fractions import Fraction


def linear_cost(rows, inputs=8, outputs=16, element_bytes=2):
    if min(rows, inputs, outputs, element_bytes) < 1:
        raise ValueError("dimensions and element_bytes must be positive")
    flops = 2 * rows * inputs * outputs
    traffic = element_bytes * (rows * inputs + inputs * outputs + rows * outputs)
    return flops, traffic, Fraction(flops, traffic)


def latency(arrival, timestamps):
    if not timestamps or timestamps[0] < arrival:
        raise ValueError("a nonempty response after arrival is required")
    if not math.isfinite(arrival) or not all(math.isfinite(t) for t in timestamps):
        raise ValueError("timestamps must be finite")
    gaps = [b - a for a, b in zip(timestamps, timestamps[1:])]
    if any(gap < 0 for gap in gaps):
        raise ValueError("timestamps must be nondecreasing")
    return timestamps[0] - arrival, gaps, Fraction(sum(gaps)) / len(gaps) if gaps else None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--rows', type=int, default=4, help='同时处理的位置数')
    args = parser.parse_args()
    if args.rows < 1:
        parser.error('--rows must be positive')
    assert linear_cost(4) == (1024, 448, Fraction(16, 7))
    assert linear_cost(1) == (256, 304, Fraction(16, 19))
    assert latency(0, [40, 47, 58, 64]) == (40, [7, 11, 6], 8)
    assert latency(10, [12]) == (2, [], None)
    assert latency(0, [3, 3]) == (3, [0], 0)
    assert latency(0.25, [0.75, 1, 1.5]) == (0.5, [0.25, 0.5], Fraction(3, 8))
    for stamps in ([], [3, 2], [-1], [float('inf')], [float('nan')]):
        try:
            latency(0, stamps)
        except ValueError:
            continue
        raise AssertionError('invalid timestamps accepted')
    flops, traffic, intensity = linear_cost(args.rows)
    print(f'{args.rows} rows in one call: {flops} FLOP, {traffic} B, {float(intensity):.3f} FLOP/B')
    one_flops, one_traffic, _ = linear_cost(1)
    print(f'{args.rows} separate calls: {args.rows * one_flops} FLOP, {args.rows * one_traffic} B')
    ttft, gaps, tpot = latency(0, [40, 47, 58, 64])
    print(f'TTFT={ttft} ms, gaps={gaps} ms, TPOT={tpot} ms; single output: TPOT undefined')


if __name__ == '__main__':
    main()
