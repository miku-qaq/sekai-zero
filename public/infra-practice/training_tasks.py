"""MIKU AI Infra Lab — implement one function, then run python3 grade.py TASK.

Python 3.9+ standard library. Modify this file in your own local directory.
All input contracts and public cases are in grade.py and on the practice page.
"""


def view_offset(shape, strides, base, coord):
    """Return a storage offset in elements. Reject wrong ranks/indices with ValueError."""
    raise NotImplementedError("view_offset")


def block_tree(values, threads):
    """Return lane partial sums, then every active half after synchronized additions."""
    raise NotImplementedError("block_tree")


def ring_steps(rank, world):
    """Return [('RS', send_chunk, receive_chunk), ... , ('AG', send, receive), ...]."""
    raise NotImplementedError("ring_steps")


def route_plan(topk, owner, world):
    """Return (destination_counts, packed_to_original, original_to_packed)."""
    raise NotImplementedError("route_plan")


def loss_weights(counts):
    """Return weights on each local mean before DDP averages gradients, or None."""
    raise NotImplementedError("loss_weights")


def paired_speedup(baseline_ms, candidate_ms):
    """Return (geometric mean of paired speedups, count of strict speedups)."""
    raise NotImplementedError("paired_speedup")
