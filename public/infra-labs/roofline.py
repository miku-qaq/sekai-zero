"""Single-level roofline model in decimal SI units. Python 3.8+, standard library."""

import argparse
import math


def positive(value):
    number = float(value)
    if not math.isfinite(number) or number <= 0:
        raise argparse.ArgumentTypeError("expected a finite positive number")
    return number


def bounds(work_flop, traffic_bytes, bandwidth_gbs, peak_tflops):
    intensity = work_flop / traffic_bytes
    bandwidth_flops = bandwidth_gbs * 1e9 * intensity
    peak_flops = peak_tflops * 1e12
    ceiling = min(bandwidth_flops, peak_flops)
    return intensity, ceiling / 1e12, 1000 * work_flop / ceiling


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--flops", type=positive, required=True, help="total work (FLOP)")
    parser.add_argument("--bytes", type=positive, required=True, help="traffic at ONE boundary")
    parser.add_argument("--bandwidth-gbs", type=positive, required=True)
    parser.add_argument("--peak-tflops", type=positive, required=True)
    parser.add_argument("--time-ms", type=positive, help="optional observed interval in milliseconds")
    args = parser.parse_args()
    intensity, ceiling, lower_ms = bounds(args.flops, args.bytes, args.bandwidth_gbs, args.peak_tflops)
    print(f"intensity={intensity:.6g} FLOP/B")
    print(f"ridge={1000 * args.peak_tflops / args.bandwidth_gbs:.6g} FLOP/B")
    print(f"model ceiling={ceiling:.6g} TFLOP/s; model lower bound={lower_ms:.6g} ms")
    if args.time_ms is not None:
        observed = args.flops / (args.time_ms * 1e9)
        print(f"rate from supplied time={observed:.6g} TFLOP/s, {100 * observed / ceiling:.3g}% of ceiling")
        if observed > ceiling:
            print("Above the model ceiling: recheck the boundary, work count, peak and timing interval.")


if __name__ == "__main__":
    main()
