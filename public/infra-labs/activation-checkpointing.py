"""Check eager and recomputed output, input gradient and weight gradient on CPU."""
from math import ceil

import torch
from torch.utils.checkpoint import checkpoint


def run(mode, probability):
    torch.manual_seed(173)
    x = torch.linspace(0.2, 1.2, 128, dtype=torch.float64).requires_grad_()
    weight = torch.tensor(0.8, dtype=x.dtype, requires_grad=True)
    entries = []

    def block(inp, scale):
        entries.append(None)  # Only count starts; training output never depends on this list.
        hidden = torch.sin(inp * scale)
        masked = torch.nn.functional.dropout(hidden, p=probability, training=True)
        return masked.square()

    if mode == "eager":
        out = block(x, weight)
    else:
        out = checkpoint(block, x, weight, use_reentrant=False,
                         preserve_rng_state=(mode == "restore"))
    out.sum().backward()
    return out.detach(), x.grad, weight.grad, len(entries)


def boundaries(blocks, span):
    # Scope: equal-sized boundary inputs retained just after forward, before backward.
    if blocks < 1 or span < 1:
        raise ValueError("positive chain length and checkpoint span required")
    return ceil(blocks / span)


if __name__ == "__main__":
    assert [boundaries(6, s) for s in (1, 2, 4, 6, 8)] == [6, 3, 2, 1, 1]
    assert boundaries(1, 1) == 1
    for p in (0.0, 0.5):
        eager = run("eager", p)
        restored = run("restore", p)
        fresh = run("fresh", p)
        for expected, actual in zip(eager[:3], restored[:3]):
            torch.testing.assert_close(actual, expected, rtol=0, atol=0)
        assert eager[3] == 1 and restored[3] == fresh[3] == 2
        torch.testing.assert_close(fresh[0], eager[0], rtol=0, atol=0)
        if p == 0.0:
            for expected, actual in zip(eager[1:3], fresh[1:3]):
                torch.testing.assert_close(actual, expected, rtol=0, atol=0)
        else:
            assert not torch.equal(fresh[1], eager[1])
            assert not torch.equal(fresh[2], eager[2])
        print(f"dropout={p:g}: eager calls={eager[3]}, checkpoint calls={restored[3]}, "
              f"restored gradients match, fresh input gradients match={torch.equal(fresh[1], eager[1])}")
    print("Six-block model: 6 eager inputs vs 3 checkpoint boundaries after forward")
