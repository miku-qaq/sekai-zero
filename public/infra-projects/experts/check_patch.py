"""在两个真实 Gloo rank 上单测固定上游文件中的 _AllToAll，不需要安装整个框架。"""
import argparse
import ast
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

import torch
import torch.distributed as dist
import torch.multiprocessing as mp


PATCHED_SHA = "c9ce463c7f7397e20e9669c8ec440c32f568b7a69831568197e2c4cb6b07a603"


def load_operator(path):
    source = Path(path).read_bytes()
    if sha256(source).hexdigest() != PATCHED_SHA:
        raise ValueError("请检查固定提交，并先应用 input-device.patch")
    # 仅执行所核对文件中的原始 autograd 类；第三方依赖与 CUDA 初始化不在本单测范围。
    parsed = ast.parse(source)
    definition, = [n for n in parsed.body if isinstance(n, ast.ClassDef) and n.name == "_AllToAll"]
    namespace = {"torch": torch}
    exec(compile(ast.Module(body=[definition], type_ignores=[]), str(path), "exec"), namespace)
    return namespace["_AllToAll"]


def run(rank, rendezvous, path):
    dist.init_process_group("gloo", init_method=rendezvous, rank=rank, world_size=2)
    try:
        op = load_operator(path)
        x = torch.tensor([1., 2., 3.] if rank == 0 else [4.], requires_grad=True)
        send = [1, 2] if rank == 0 else [1, 0]
        recv = [1, 1] if rank == 0 else [2, 0]
        y = op.apply(dist.group.WORLD, x, recv, send)
        torch.testing.assert_close(y, torch.tensor([1., 4.] if rank == 0 else [2., 3.]))
        y.backward(y.detach() * 10)
        torch.testing.assert_close(x.grad, 10 * x.detach())
        if rank == 0:
            print("PASS patched Megatron _AllToAll: Gloo variable splits, empty peer and backward")
    finally:
        dist.destroy_process_group()


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("mappings", type=Path, help="已应用补丁的固定版本 mappings.py")
    args = p.parse_args()
    load_operator(args.mappings)
    with TemporaryDirectory() as tmp:
        mp.spawn(run, args=((Path(tmp) / "store").as_uri(), args.mappings.resolve()), nprocs=2)
