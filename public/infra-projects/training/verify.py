"""Run the complete Project B CPU curriculum using the current Python and PyTorch."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
CASES = [
    ("single", 1), ("amp", 1), ("checkpoint", 1),
    ("ring", 2), ("ring", 3), ("ring", 4),
    ("dp", 2), ("tp", 2), ("pipeline", 2),
    ("shard", 2), ("shard", 3), ("mesh", 4),
]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=29500, help="unused local rendezvous port")
    args = parser.parse_args()
    env = dict(os.environ, OMP_NUM_THREADS="1", PYTHONDONTWRITEBYTECODE="1")
    with tempfile.TemporaryDirectory() as temporary:
        for stage, world in CASES:
            command = [sys.executable]
            if world > 1:
                command.extend([
                    "-m", "torch.distributed.run", "--nnodes=1", "--master-addr=127.0.0.1",
                    f"--master-port={args.port}", f"--nproc-per-node={world}",
                ])
            command.extend(["train.py", stage])
            if stage == "mesh":
                command.extend(["--trace-dir", temporary])
            print(f"Testing {stage}, ranks={world}", flush=True)
            subprocess.run(command, cwd=HERE, env=env, check=True, timeout=180)
        for rank in range(4):
            path = Path(temporary) / f"mesh-rank{rank}.json"
            events = json.loads(path.read_text(encoding="utf-8"))["traceEvents"]
            if not any(event.get("name") == "project_b_mesh" for event in events):
                raise ValueError(f"Missing project_b_mesh in {path.name}")
    print(f"PASS all {len(CASES)} configurations and all four mesh traces.")


if __name__ == "__main__":
    main()
