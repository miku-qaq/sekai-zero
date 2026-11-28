"""Check the downloadable CPU labs. Run with Python 3.9+ from any directory."""

import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
LABS = ROOT / "public" / "infra-labs"


class CpuLabs(unittest.TestCase):
    require_cxx = False
    require_torch = False

    def command(self, argv, *, cwd=ROOT, expected=0, timeout=60):
        # Most examples use Python assertions as their numeric oracle. Preserve
        # that contract even if the caller normally disables assertions.
        env = os.environ.copy()
        env.pop("PYTHONOPTIMIZE", None)
        env["PYTHONIOENCODING"] = "utf-8"
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        with subprocess.Popen(
            argv, cwd=cwd, env=env, stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace",
        ) as process:
            try:
                output, _ = process.communicate(timeout=timeout)
            except subprocess.TimeoutExpired:
                # torchrun handles termination and shuts down its two workers.
                process.terminate()
                try:
                    output, _ = process.communicate(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    output, _ = process.communicate()
                self.fail(f"{argv!r} timed out after {timeout}s\n{output}")
        self.assertEqual(process.returncode, expected, f"{argv!r}\n{output}")
        return output

    def lab(self, name, *args, **kwargs):
        return self.command([sys.executable, str(LABS / name), *args], **kwargs)

    def test_environment(self):
        manifest = json.loads(self.lab("environment.py"))
        checksum = hashlib.sha256((LABS / "environment.py").read_bytes()).hexdigest()
        self.assertEqual(manifest["script_sha256"], checksum)
        self.assertEqual(manifest["python"], ".".join(map(str, sys.version_info[:3])))
        for name in ("platform", "architecture"):
            self.assertTrue(manifest[name])

    def test_warp_scheduler(self):
        for warps, cycles, idle in [(2, 6, 2), (4, 8, 0)]:
            with self.subTest(warps=warps):
                output = self.lab("warp-scheduler.py", "--warps", str(warps), "--latency", "4")
                self.assertIn(f"model cycles={cycles}, idle slots={idle}", output)

    def test_nccl_payload_accounting(self):
        self.assertIn("mean per rank 102 B", self.lab("nccl-source.py", "--elements", "17"))

    def test_small_strategy_search(self):
        report = self.lab("auto-parallel.py")
        self.assertIn("synthetic candidates=48 feasible=15", report)
        self.assertIn("best: TD|DT predicted_ticks=72", report)

    def test_roofline(self):
        base = ["--flops", "2e9", "--bandwidth-gbs", "800", "--peak-tflops", "20"]
        output = self.lab("roofline.py", *base, "--bytes", "4e9", "--time-ms", "8")
        for value in ("intensity=0.5 FLOP/B", "ridge=25 FLOP/B", "lower bound=5 ms", "62.5% of ceiling"):
            self.assertIn(value, output)
        compute = self.lab("roofline.py", *base, "--bytes", "2e6", "--time-ms", "0.05")
        self.assertIn("lower bound=0.1 ms", compute)
        self.assertIn("Above the model ceiling", compute)
        for bad in ("0", "-1", "nan", "inf"):
            with self.subTest(traffic=bad):
                self.assertIn("finite positive", self.lab("roofline.py", *base, "--bytes", bad, expected=2))

    def test_ring_collectives(self):
        for ranks in range(2, 17):
            with self.subTest(ranks=ranks):
                trace = self.lab("collectives.py", str(ranks))
                self.assertIn(f"chunks sent per rank: {2 * (ranks - 1)}", trace)

    def test_moe_routing(self):
        output = self.lab("moe-routing.py")
        self.assertIn("copies by origin × destination: [[2, 2], [2, 2]]", output)
        self.assertIn("loads: [2, 2, 2, 2]", output)

    def test_context_parallelism(self):
        output = self.lab("sequence-context.py")
        for ranks in (1, 2, 4):
            self.assertIn(f"CP={ranks} loss=0.37466283", output)

    def test_zero_fsdp(self):
        self.assertIn("updated shards [1.0, 1.7]", self.lab("zero-fsdp.py"))

    def test_parallel_folding(self):
        self.assertIn("tokens=16 remote dispatches=12", self.lab("parallel-folding.py"))

    def test_kv_cache(self):
        self.assertIn("live=10 slots=16", self.lab("kv-cache.py"))

    def test_checkpoints(self):
        self.assertIn(
            "interruption recovered step 9; retry recovered step 10; checksum mismatch on rank 1",
            self.lab("checkpoints.py"),
        )

    def test_experiment_design(self):
        self.assertIn("synthetic pairs=12 speedup=1.0167", self.lab("experiment-design.py"))

    def cxx(self):
        configured = os.environ.get("CXX")
        candidates = [configured] if configured else ["c++", "clang++", "g++", "cl"]
        compiler = next((path for name in candidates if (path := shutil.which(name))), None)
        if not compiler:
            message = f"No C++17 compiler available (tried {', '.join(candidates)})"
            if configured or self.require_cxx:
                self.fail(message)
            self.skipTest(message)
        return compiler

    def test_cpp_pointers(self):
        compiler = self.cxx()
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / ("pointers.exe" if os.name == "nt" else "pointers")
            source = str(LABS / "pointers.cpp")
            if Path(compiler).stem.lower() in ("cl", "clang-cl"):
                args = ["/nologo", "/EHsc", "/std:c++17", source, f"/Fe:{binary}"]
            else:
                args = ["-std=c++17", source, "-o", str(binary)]
            self.command([compiler, *args], cwd=directory)
            result = self.command([str(binary)], cwd=directory)
            self.assertIn("offset 1, value 15", result)
            self.assertIn("PASS", result.splitlines())

    def test_storage_views_and_cache_lines(self):
        compiler = self.cxx()
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / ("storage.exe" if os.name == "nt" else "storage")
            source = str(ROOT / "public/infra-textbook/storage.cpp")
            if Path(compiler).stem.lower() in ("cl", "clang-cl"):
                args = ["/nologo", "/EHsc", "/std:c++17", source, f"/Fe:{binary}"]
            else:
                args = ["-std=c++17", source, "-o", str(binary)]
            self.command([compiler, *args], cwd=directory)
            self.assertIn("aliased_element=5 updated=41 handoffs_same_line=15 separate_lines=0", self.command([str(binary)], cwd=directory))

    def test_row_softmax_host_reference(self):
        compiler = self.cxx()
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / ("softmax.exe" if os.name == "nt" else "softmax")
            source = str(LABS / "row-softmax.cu")
            if Path(compiler).stem.lower() in ("cl", "clang-cl"):
                args = ["/nologo", "/EHsc", "/std:c++17", "/DROW_SOFTMAX_CPU_ONLY", "/TP", source, f"/Fe:{binary}"]
            else:
                args = ["-std=c++17", "-DROW_SOFTMAX_CPU_ONLY", "-x", "c++", source, "-o", str(binary)]
            self.command([compiler, *args], cwd=directory)
            self.assertIn("PASS row-softmax CPU", self.command([str(binary)], cwd=directory))

    def need_torch(self):
        if importlib.util.find_spec("torch") is None:
            if self.require_torch:
                self.fail("PyTorch is missing from this Python interpreter")
            self.skipTest("PyTorch is missing from this Python interpreter")

    def test_curriculum_cpu_workshops(self):
        expected = {
            "cpu-locality": "slots=4 row_misses=8 col_misses=8",
            "trace-critical-path": "faster_transfer=11",
            "collective-cost": "holdout=14 residual=7",
            "mixed-precision": "overflow skipped",
            "online-softmax": "all-masked rows",
            "normalization": "constant-row LN dx=[3,-3]",
            "moe-aux-loss": "1.175",
            "expert-placement": "old=96, swap=32",
            "prefill-decode": "TPOT=8 ms",
            "continuous-batching": "last={'A': 3, 'B': 3}",
            "quantized-linear": "8781824 B packed",
            "speculative-decoding": "accepted mass=2/3",
            "grid-stride-add": "tail=190",
            "gemm-hierarchy": "attention tiles=64",
            "tokenizer-bpe": "UTF-8 round trips",
            "sampling-policy": "25/38",
            "serving-plan": "boundary_bytes=65536",
            "distributed-studio": "scaling-experiment:",
            "serving-studio": "goodput=1.0 req/s",
            "nano-source-reader": "cu_k=[0, 257, 258]",
        }
        for slug, marker in expected.items():
            with self.subTest(lab=slug):
                self.assertIn(marker, self.lab(slug + ".py"))

    def test_curriculum_torch_workshops(self):
        self.need_torch()
        for slug, marker in {
            "decoder-block": "parameters=584",
            "fusion-legality": "multi_user=preserved",
            "lm-training-step": "initial_ppl=3",
            "measurement-contracts": "moment_bytes=64",
            "reverse-autograd": "dx=36",
            "activation-checkpointing": "3 checkpoint boundaries",
        }.items():
            with self.subTest(lab=slug):
                self.assertIn(marker, self.lab(slug + ".py"))

    def test_token_weighting_across_ranks(self):
        self.need_torch()
        import torch.distributed as dist
        if not dist.is_available() or not dist.is_gloo_available():
            if self.require_torch:
                self.fail("PyTorch Gloo backend unavailable")
            self.skipTest("PyTorch Gloo backend unavailable")
        output = self.lab("gradient-accumulation.py", timeout=90)
        self.assertIn("grad=-3", output)
        self.assertIn("N=0, update skipped", output)

    def test_tensor_views_and_gradients(self):
        self.need_torch()
        self.assertIn("db=[42.0, 54.0]", self.lab("tensors.py"))

    def test_two_rank_gloo(self):
        self.need_torch()
        import torch.distributed as dist

        if not dist.is_available() or not dist.is_gloo_available():
            if self.require_torch:
                self.fail("This PyTorch build has no distributed Gloo backend")
            self.skipTest("This PyTorch build has no distributed Gloo backend")
        self.assertIn(
            "PASS 2 ranks, 3 cases: outputs, loss, dX, dLogits, dW, SGD",
            self.command([sys.executable, str(ROOT / "public/infra-textbook/moe-step.py")], timeout=90),
        )
        # Let the TCP store bind a free port itself, so concurrent suites do not
        # race for a fixed port. Bind the single-node rendezvous to loopback.
        launcher = [
            sys.executable, "-m", "torch.distributed.run",
            "--nnodes=1", "--nproc-per-node=2", "--max-restarts=0",
            "--rdzv-backend=c10d", "--rdzv-endpoint=127.0.0.1:0",
            "--local-addr=127.0.0.1",
        ]
        result = self.command([*launcher, str(LABS / "pytorch-ddp.py")], timeout=90)
        self.assertIn("global_count=4 gradient=15.0", result)
        self.assertIn(
            "PASS backend=gloo ranks=2 elements=16384 input_bytes_per_rank=65536",
            self.command([*launcher, str(LABS / "backend-check.py"), "--backend", "gloo"], timeout=90),
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--require-cxx", action="store_true", help="fail if a C++17 compiler is missing")
    parser.add_argument("--require-torch", action="store_true", help="require both CPU PyTorch and two-rank Gloo")
    options = parser.parse_args()
    CpuLabs.require_cxx = options.require_cxx
    CpuLabs.require_torch = options.require_torch
    unittest.main(argv=[sys.argv[0]], verbosity=2)
