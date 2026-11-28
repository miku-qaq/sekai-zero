"""读取本地 torch.profiler 导出的两个 Chrome trace，并核对异步启动的先后关系。"""
import argparse
from collections import Counter
import json
from pathlib import Path


def read(path):
    events = json.loads(path.read_text())["traceEvents"]
    names = {"dispatch-0", "dispatch-1", "wait-dispatch-0", "wait-dispatch-1",
             "expert-0", "expert-1", "combine-0", "combine-1", "backward"}
    return sorted((event for event in events if event.get("name") in names and event.get("ph") == "X"),
                  key=lambda event: event["ts"])


def inspect(path, schedule):
    chunks = []
    current = []
    for event in read(path):
        current.append(event)
        if event["name"] == "backward":
            chunks.append(current)
            current = []
    assert len(chunks) == 2 and not current, "使用单一 schedule 记录普通/偏斜两种输入"
    for n, events in enumerate(chunks):
        sequence = [e["name"] for e in events]
        assert len(set(sequence)) == 9 and all(v == 1 for v in Counter(sequence).values()), sequence
        early = sequence.index("dispatch-1") < sequence.index("expert-0")
        assert early == (schedule == "async"), sequence
        print(path.name, "skew" if n else "normal", " -> ".join(sequence))
    print("PASS host ordering; an enqueue interval alone does not measure link utilization")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("directory", type=Path)
    p.add_argument("--schedule", required=True, choices=["serial", "async"])
    args = p.parse_args()
    for rank in range(2):
        inspect(args.directory / f"rank-{rank}.json", args.schedule)
