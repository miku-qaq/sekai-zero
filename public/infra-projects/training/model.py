"""A single-block causal decoder. All paths use the same named parameters."""
import math

import torch
from torch import nn
from torch.nn import functional as F

VOCAB, WIDTH, HEADS, HIDDEN = 17, 8, 4, 16
LR, MOMENTUM = .05, .5


def samples(step, device):
    # Two batches include a short last microbatch and unequal valid-token counts.
    tokens = (torch.arange(25).reshape(5, 5) + 3 * step) % VOCAB
    targets = (tokens + 1) % VOCAB
    targets[0, -2:] = -100
    targets[2, -1] = -100
    return tokens.to(device), targets.to(device)


def summed_loss(logits, targets):
    return F.cross_entropy(logits.flatten(0, 1), targets.flatten(), reduction="sum")


def attention(q, k, v, heads):
    batch, seq, width = q.shape
    def split(x):
        return x.reshape(batch, seq, heads, width // heads).transpose(1, 2)
    scores = split(q) @ split(k).transpose(-1, -2) / math.sqrt(width // heads)
    causal = torch.ones(seq, seq, device=q.device, dtype=torch.bool).triu(1)
    scores = scores.masked_fill(causal, float("-inf"))
    return (scores.softmax(-1) @ split(v)).transpose(1, 2).reshape(batch, seq, width)


class Front(nn.Module):
    def __init__(self):
        super().__init__()
        self.embed = nn.Embedding(VOCAB, WIDTH)
        self.pos = nn.Embedding(5, WIDTH)
        self.norm = nn.LayerNorm(WIDTH)
        self.query = nn.Linear(WIDTH, WIDTH, bias=False)
        self.key = nn.Linear(WIDTH, WIDTH, bias=False)
        self.value = nn.Linear(WIDTH, WIDTH, bias=False)
        self.out = nn.Linear(WIDTH, WIDTH, bias=False)

    def forward(self, tokens):
        x = self.embed(tokens) + self.pos(torch.arange(tokens.size(1), device=tokens.device))
        z = self.norm(x)
        heads = attention(self.query(z), self.key(z), self.value(z), HEADS)
        return x + self.out(heads)


class Back(nn.Module):
    def __init__(self):
        super().__init__()
        self.norm = nn.LayerNorm(WIDTH)
        self.up = nn.Linear(WIDTH, HIDDEN, bias=False)
        self.down = nn.Linear(HIDDEN, WIDTH, bias=False)
        self.head = nn.Linear(WIDTH, VOCAB, bias=False)

    def forward(self, x):
        return self.head(x + self.down(F.gelu(self.up(self.norm(x)))))


class Decoder(nn.Module):
    def __init__(self):
        super().__init__()
        self.front = Front()
        self.back = Back()

    def forward(self, tokens):
        return self.back(self.front(tokens))


def initial(device):
    torch.manual_seed(17)
    return Decoder().to(device)


def optimizer(module):
    return torch.optim.SGD(module.parameters(), lr=LR, momentum=MOMENTUM)


def reference_step(model, optim, step, device):
    tokens, target = samples(step, device)
    optim.zero_grad(set_to_none=True)
    logits = model(tokens)
    loss = summed_loss(logits, target) / (target != -100).sum()
    loss.backward()
    optim.step()
    return logits.detach(), loss.detach()


def compare_state(observed, expected):
    reference = dict(expected.named_parameters())
    pairs = list(observed.named_parameters())
    assert set(reference) == {name for name, _ in pairs}
    for name, value in pairs:
        torch.testing.assert_close(value, reference[name], rtol=3e-5, atol=2e-6, msg=name)


def check_attention(device):
    # Independent reference: one prefix and head at a time, without a causal mask.
    q = torch.arange(12, device=device, dtype=torch.float32).reshape(1, 3, 4) / 7
    k = q.flip(-1)
    v = q.square()
    result = attention(q, k, v, 2)
    expected = torch.empty_like(q)
    for target in range(3):
        for first in (0, 2):
            columns = slice(first, first + 2)
            prefix = k[0, :target + 1, columns]
            weights = ((prefix @ q[0, target, columns]) / math.sqrt(2)).softmax(0)
            expected[0, target, columns] = weights @ v[0, :target + 1, columns]
    torch.testing.assert_close(result, expected)
