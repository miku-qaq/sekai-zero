"""Print a small shareable execution manifest. Run from the code checkout."""
import hashlib
import json
import platform
import shutil
import subprocess
import sys
from pathlib import Path


def probe(argv):
    if not shutil.which(argv[0]):
        return {"state": "missing"}
    try:
        p = subprocess.run(argv, capture_output=True, text=True, timeout=10)
    except subprocess.TimeoutExpired:
        return {"state": "timeout"}
    output = (p.stdout or p.stderr).strip()
    return {"state": "ok" if p.returncode == 0 else "failed", "output": output}


def manifest():
    status = probe(["git", "status", "--porcelain=v1"])
    return {
        "platform": platform.system(),
        "architecture": platform.machine(),
        "python": platform.python_version(),
        "script_sha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        "commit": probe(["git", "rev-parse", "--verify", "HEAD"]),
        "dirty": bool(status["output"]) if status["state"] == "ok" else None,
        "toolkit": probe(["nvcc", "--version"]),
        "gpu": probe(["nvidia-smi", "--query-gpu=name,driver_version,memory.total", "--format=csv,noheader"]),
        "python_packages": {name: package_version(name) for name in ("torch", "torch-npu", "triton")},
    }


def package_version(name):
    from importlib.metadata import PackageNotFoundError, version
    try:
        return version(name)
    except PackageNotFoundError:
        return None


if __name__ == "__main__":
    json.dump(manifest(), sys.stdout, ensure_ascii=False, indent=2)
    print()
