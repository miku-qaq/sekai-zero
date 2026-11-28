"""Trace two kinds of gradient accumulation with PyTorch on CPU."""
import math
import torch


def objective(x):
    a = x * x
    return a * a + a


def mean_loss(weight, inputs):
    return ((weight * inputs) ** 2).mean() / 2


def main():
    x = torch.tensor(2.0, dtype=torch.float64, requires_grad=True)
    a = x * x
    loss = a * a + a
    dx, da = torch.autograd.grad(loss, (x, a))
    assert (loss.item(), da.item(), dx.item()) == (20.0, 9.0, 36.0)
    assert x.grad is None  # autograd.grad returned the derivatives directly.
    for point in (-2.0, 0.0, 2.0):
        t = torch.tensor(point, dtype=torch.float64, requires_grad=True)
        (gradient,) = torch.autograd.grad(objective(t), t)
        h = 1e-5
        difference = (objective(point + h) - objective(point - h)) / (2 * h)
        assert math.isclose(gradient.item(), difference, rel_tol=1e-8, abs_tol=1e-10)
    y = torch.stack((x * x, 3 * x))
    v = torch.tensor([1., -2.], dtype=x.dtype)
    vjp, = torch.autograd.grad(y, x, grad_outputs=v)
    assert vjp.item() == -2.0
    for expected in (36.0, 72.0):
        objective(x).backward()  # A fresh graph each time, same leaf tensor.
        assert x.grad.item() == expected
    x.grad = None
    objective(x).backward()
    assert x.grad.item() == 36.0

    inputs = torch.tensor([1.0, 2.0, 4.0], dtype=torch.float64)
    w = torch.tensor(1.0, dtype=torch.float64, requires_grad=True)
    reference, = torch.autograd.grad(mean_loss(w, inputs), w)
    chunks = [inputs[:2], inputs[2:]]
    for chunk in chunks:
        (mean_loss(w, chunk) * chunk.numel() / inputs.numel()).backward()
    assert math.isclose(reference.item(), 7.0, rel_tol=1e-14)
    assert math.isclose(w.grad.item(), reference.item(), rel_tol=1e-14)
    w.grad = None
    for chunk in chunks:
        (mean_loss(w, chunk) / len(chunks)).backward()
    assert w.grad.item() == 9.25
    print("PASS loss=20 da=9 dx=36; leaf gradients 36,72,36; weighted=7 naive=9.25")


if __name__ == "__main__":
    main()
