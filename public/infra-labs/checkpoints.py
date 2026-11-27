"""Emulate two rank shards on one local filesystem, with a single coordinator."""
import hashlib
import json
import os
from pathlib import Path
import tempfile
import uuid

WORLD_SIZE = 2


def encode(value):
    return json.dumps(value, sort_keys=True).encode("utf-8")


def publish(root, step, params, fail_after_first=False):
    # Each attempt writes in its own directory. The pointer identifies a generation.
    if len(params) != WORLD_SIZE:
        raise ValueError("expected one shard from each of two ranks")
    name = f"step-{step}-{uuid.uuid4().hex}"
    generation = root / name
    generation.mkdir()
    digests = []
    for rank, state in enumerate(params):
        data = encode(state)
        (generation / f"rank-{rank}.json").write_bytes(data)
        digests.append(hashlib.sha256(data).hexdigest())
        if rank == 0 and fail_after_first:
            raise InterruptedError("injected between rank writes")
    (generation / "manifest.json").write_bytes(encode({"step": step, "hashes": digests}))
    temporary = generation / "pointer.tmp"
    temporary.write_text(name, encoding="utf-8")
    os.replace(temporary, root / "LATEST")


def restore(root):
    generation = root / (root / "LATEST").read_text(encoding="utf-8")
    manifest = json.loads((generation / "manifest.json").read_bytes())
    if not generation.name.startswith(f"step-{manifest['step']}-"):
        raise ValueError("step differs from the selected generation")
    if len(manifest["hashes"]) != WORLD_SIZE:
        raise ValueError("incomplete shard list")
    states = []
    for rank, checksum in enumerate(manifest["hashes"]):
        data = (generation / f"rank-{rank}.json").read_bytes()
        if hashlib.sha256(data).hexdigest() != checksum:
            raise ValueError(f"checksum mismatch on rank {rank}")
        states.append(json.loads(data))
    return manifest["step"], states


def main():
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        first = [{"w": 2}, {"w": 4}]
        second = [{"w": 3}, {"w": 5}]
        publish(root, 9, first)
        try:
            publish(root, 10, second, fail_after_first=True)
        except InterruptedError:
            pass
        assert restore(root) == (9, first)
        publish(root, 10, second)
        assert restore(root) == (10, second)
        selected = root / (root / "LATEST").read_text()
        (selected / "rank-1.json").write_text("{}")
        try:
            restore(root)
        except ValueError as error:
            print(f"interruption recovered step 9; retry recovered step 10; {error}")
        else:
            raise AssertionError("corruption was accepted")


if __name__ == "__main__":
    main()
