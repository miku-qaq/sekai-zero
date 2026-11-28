"""Rewrite a small, pure FX graph with a known dense FP64 matrix/bias signature."""
import operator
import torch
from torch import fx, nn


class Affine(nn.Module):
    def forward(self, x, weight, bias):
        product = torch.mm(x, weight)
        return product + bias


class AlsoUsesProduct(nn.Module):
    def forward(self, x, weight, bias):
        product = torch.mm(x, weight)
        return product + bias, product


def rewrite(module):
    gm = fx.symbolic_trace(module)
    graph = gm.graph
    for add in list(graph.nodes):
        if add.op != "call_function" or add.target is not operator.add:
            continue
        product, bias = add.args
        if not isinstance(product, fx.Node) or product.target is not torch.mm:
            continue
        if len(product.users) != 1:
            continue
        with graph.inserting_before(add):
            new = graph.call_function(torch.addmm, (bias, *product.args))
        add.replace_all_uses_with(new)
        graph.erase_node(add)
        graph.erase_node(product)
    graph.lint()
    gm.recompile()
    return gm


def check(rows, cols, out):
    x = torch.randn(cols, rows, dtype=torch.double).T.requires_grad_()
    weight = torch.randn(cols, out, dtype=torch.double, requires_grad=True)
    bias = torch.randn(out, dtype=torch.double, requires_grad=True)
    inputs = (x, weight, bias)
    before, after = Affine(), rewrite(Affine())
    assert any(n.target is torch.addmm for n in after.graph.nodes)
    a, b = before(*inputs), after(*inputs)
    torch.testing.assert_close(a, b)
    probe = torch.randn_like(a)
    for g, h in zip(torch.autograd.grad(a, inputs, probe), torch.autograd.grad(b, inputs, probe)):
        torch.testing.assert_close(g, h)


if __name__ == "__main__":
    torch.manual_seed(4)
    for shape in [(2, 3, 4), (1, 2, 3), (5, 2, 1)]:
        check(*shape)
    assert all(n.target is not torch.addmm for n in rewrite(AlsoUsesProduct()).graph.nodes)
    print("PASS shapes=3 gradients=3 multi_user=preserved")
