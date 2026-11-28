"""One reproducible bigram language-model update and a perplexity check."""
import math
import torch
from torch.nn import functional as F


if __name__ == "__main__":
    ids = torch.tensor([[0, 1, 2], [0, 1, 0]])
    weight = torch.zeros(3, 3, dtype=torch.float64, requires_grad=True)
    optimizer = torch.optim.SGD([weight], lr=1)
    inputs, labels = ids[:, :-1], ids[:, 1:].reshape(-1)
    def loss():
        return F.cross_entropy(weight[inputs].reshape(-1, 3), labels)
    before = loss()
    before.backward()
    torch.testing.assert_close(weight.grad[0], torch.tensor([1/6, -1/3, 1/6], dtype=weight.dtype))
    optimizer.step()
    after = loss()
    assert math.isclose(before.item(), math.log(3)) and after < before
    print(f"PASS targets=4 initial_ppl=3 loss={before.item():.6f}->{after.item():.6f}")
