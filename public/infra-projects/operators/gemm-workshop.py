"""Create an editable GEMM workshop and check the student's address model using Python 3."""
import argparse
import hashlib
import importlib.util
import json
import math
import random
import shutil
import sys
from statistics import median
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STUDENT = '''"""只改这两个函数。形状为 A[M,K]、B[K,N]、C[M,N]，全部行主序。"""


def offsets(row, col, q, n, k):
    """返回这次乘加使用的 A、B、C 的一维元素下标。"""
    raise NotImplementedError("先填写 offsets")


def owner(bx, by, tx, ty, tile, contiguous):
    """返回线程负责的全局 (row,col)，包括落在边界外的位置。块坐标 x 沿列。"""
    raise NotImplementedError("再填写 owner")
'''

ANSWER = '''def offsets(row, col, q, n, k):
    return row * k + q, q * n + col, row * n + col


def owner(bx, by, tx, ty, tile, contiguous):
    local_row, local_col = (ty, tx) if contiguous else (tx, ty)
    return by * tile + local_row, bx * tile + local_col
'''


def starter_header(complete):
    lines = []
    inside = False
    for line in complete.splitlines(keepends=True):
        if "// BEGIN learner" in line:
            inside = True
        elif "// END learner" in line:
            inside = False
        elif not inside:
            lines.append(line)
    return "".join(lines)


def create(directory, solved):
    if directory.exists():
        raise ValueError(f"{directory} already exists; choose a new directory to preserve your work")
    complete = (ROOT / "workshop-answer.cuh").read_text(encoding="utf-8")
    directory.mkdir(parents=True)
    (directory / "student.py").write_text(ANSWER if solved else STUDENT, encoding="utf-8")
    (directory / "student.cuh").write_text(complete if solved else starter_header(complete), encoding="utf-8")
    shutil.copyfile(ROOT / "workshop-check.cu", directory / "workshop-check.cu")
    shutil.copyfile(ROOT / "device.cuh", directory / "device.cuh")
    print(f"Created {'reference' if solved else 'editable'} workshop in {directory}")


def load_student(directory):
    source = directory / "student.py"
    if not source.is_file():
        raise ValueError(f"{source} missing; run start first")
    spec = importlib.util.spec_from_file_location("gemm_student", source)
    module = importlib.util.module_from_spec(spec)
    # Read each edit directly, including same-sized fixes made within one timestamp tick.
    exec(compile(source.read_bytes(), str(source), "exec"), module.__dict__)
    return module


def coordinate_table(rows, cols):
    # Enumerate rows in storage order to build an oracle independent of student arithmetic.
    return {(row, col): index for index, (row, col) in enumerate(
        (r, c) for r in range(rows) for c in range(cols))}


def check_cpu(module):
    first = tuple(module.offsets(1, 0, 2, 2, 3))
    if first != (5, 4, 2):
        raise ValueError(f"offsets C[1,0] q=2 for A[2,3] and B[3,2]: got {first}, expected (5, 4, 2)")
    rng = random.Random(1729)
    for m, n, k in [(2, 2, 3), (3, 5, 0), (5, 7, 3), (19, 21, 23)]:
        a = [[rng.randint(-5, 5) for _ in range(k)] for _ in range(m)]
        b = [[rng.randint(-5, 5) for _ in range(n)] for _ in range(k)]
        expected = [[sum(x * b[q][c] for q, x in enumerate(row)) for c in range(n)] for row in a]
        flat_a = [x for row in a for x in row]
        flat_b = [x for row in b for x in row]
        index_a, index_b, index_c = coordinate_table(m, k), coordinate_table(k, n), coordinate_table(m, n)
        tile = 4
        for contiguous in (False, True):
            outputs = [None] * (m * n)
            for by in range((m + tile - 1) // tile):
                for bx in range((n + tile - 1) // tile):
                    for ty in range(tile):
                        for tx in range(tile):
                            row, col = module.owner(bx, by, tx, ty, tile, contiguous)
                            local = (ty, tx) if contiguous else (tx, ty)
                            want = (by * tile + local[0], bx * tile + local[1])
                            if (row, col) != want:
                                raise ValueError(f"owner block=({bx},{by}) thread=({tx},{ty}) "
                                                 f"contiguous={contiguous}: got {(row,col)}, expected {want}")
                            if row >= m or col >= n:
                                continue
                            out = index_c[row, col]
                            if outputs[out] is not None:
                                raise ValueError(f"duplicate writer for C[{row},{col}]")
                            total = 0
                            for q in range(k):
                                got = tuple(module.offsets(row, col, q, n, k))
                                want = (index_a[row, q], index_b[q, col], out)
                                if got != want:
                                    raise ValueError(f"offsets C[{row},{col}] q={q}: got {got}, expected {want}")
                                ia, ib, _ = got
                                total += flat_a[ia] * flat_b[ib]
                            outputs[out] = total
            if outputs != [v for row in expected for v in row]:
                raise ValueError("CPU product or output coverage mismatch")
        print(f"PASS CPU M={m} N={n} K={k} offsets, ownership, signed product")
    for contiguous in (False, True):
        # For a 16x16 block, linear lanes 0...31 occupy two rows of threads.
        addresses = []
        for lane in range(32):
            row, col = module.owner(0, 0, lane % 16, lane // 16, 16, contiguous)
            _, _, offset = module.offsets(row, col, 0, 32, 16)
            addresses.append(4 * offset)
        sectors = {byte // 32 for byte in addresses}
        print(f"{'contiguous' if contiguous else 'strided'}: C[0:4 lanes] byte offsets "
              f"{addresses[:4]}, distinct 32-byte sectors={len(sectors)} (aligned base, one store instruction)")



def replay():
    data = json.loads((ROOT / "workshop-results.json").read_text(encoding="utf-8"))
    sources = ("workshop-answer.cuh", "workshop-check.cu", "device.cuh")
    for name in sources:
        digest = hashlib.sha256((ROOT / name).read_bytes()).hexdigest()
        if digest != data["source_sha256"][name]:
            raise ValueError(f"{name} differs from the measured source")
    print(f'{data["gpu"]}, target={data["target"]}, driver={data["driver"]}, nvcc={data["nvcc"]}')
    for trial in data["trials"]:
        m, n, k = trial["mnk"]
        for stage in ("strided", "contiguous", "shared", "register"):
            samples = trial["samples_ms"][stage]
            if len(samples) != data["rounds"] or not all(math.isfinite(t) and t > 0 for t in samples):
                raise ValueError(f"check the raw samples for {stage} at M={m} N={n} K={k}")
            ms = median(samples)
            gflops = 2 * m * n * k / (ms * 1e6)
            print(f"M={m} N={n} K={k} {stage:10s} median_ms={ms:.6f} "
                  f"range=[{min(samples):.6f},{max(samples):.6f}] GFLOP/s={gflops:.2f}")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest="command", required=True)
    begin = modes.add_parser("start", help="create starter files in a new directory")
    begin.add_argument("directory", type=Path)
    begin.add_argument("--solution", action="store_true", help="create a separately runnable answer")
    cpu = modes.add_parser("cpu", help="grade student.py without CUDA")
    cpu.add_argument("directory", type=Path)
    modes.add_parser("replay", help="recompute two measured shapes from recorded CUDA events")
    args = parser.parse_args()
    try:
        if args.command == "start":
            create(args.directory, args.solution)
        elif args.command == "cpu":
            check_cpu(load_student(args.directory))
        else:
            replay()
    except (OSError, ValueError, TypeError, IndexError, NotImplementedError) as error:
        print(f"FAIL: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
