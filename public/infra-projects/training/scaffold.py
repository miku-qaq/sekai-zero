"""Create a learner-owned working directory. Never overwrite an existing project."""
import argparse
import ast
from pathlib import Path

HERE = Path(__file__).resolve().parent
TASKS = {
    "model.py": {"attention": "Split heads, compute stable masked attention and reassemble [B,S,D]."},
    "ring.py": {"ring_sum": "Pad to equal chunks, reduce-scatter then all-gather via exchange()."},
    "tensor_parallel.py": {
        "Copy.backward": "Return the SUM of incoming TP contributions and None for the group.",
        "Sum.forward": "Sum partial outputs in this TP group without mutating x.",
    },
    "strategies.py": {
        "replicas_step": "Build a mesh, normalize by global valid tokens, reduce each shard in its data group; compare two updates.",
        "pipeline": "Send activations forward, receive gradients in reverse microbatch order and verify both stages.",
        "sharded": "Keep a parameter shard and momentum, gather for compute and reduce-scatter its gradient.",
    },
}


def stub(source, tasks):
    tree = ast.parse(source)
    lines = source.splitlines(keepends=True)
    replacements = []
    def visit(nodes, prefix=""):
        for node in nodes:
            if isinstance(node, ast.ClassDef):
                visit(node.body, prefix + node.name + ".")
            elif isinstance(node, ast.FunctionDef) and prefix + node.name in tasks:
                name = prefix + node.name
                replacements.append((node.body[0].lineno - 1, node.end_lineno,
                                     " " * (node.col_offset + 4)
                                     + f"raise NotImplementedError({tasks[name]!r})\n"))
    visit(tree.body)
    if len(replacements) != len(tasks):
        raise ValueError("reference names have changed")
    for start, stop, body in sorted(replacements, reverse=True):
        lines[start:stop] = [body]
    return "".join(lines)


def main():
    p = argparse.ArgumentParser(__doc__)
    p.add_argument("directory", type=Path)
    output = p.parse_args().directory
    sources = {name: stub((HERE / name).read_text(encoding="utf-8"), tasks)
               for name, tasks in TASKS.items()}
    for name in ("train.py", "verify.py"):
        sources[name] = (HERE / name).read_text(encoding="utf-8")
    output.mkdir(parents=True, exist_ok=False)
    for name, source in sources.items():
        (output / name).write_text(source, encoding="utf-8")
    print(f"Created {output}. Start in model.py:attention, then run python train.py single.")


if __name__ == "__main__":
    main()
