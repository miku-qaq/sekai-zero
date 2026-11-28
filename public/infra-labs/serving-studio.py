"""推理系统练习。选择一个场景，复算合成输入。仅需 Python 3.9+ 标准库。"""
import argparse
import math
from collections import Counter
from fractions import Fraction


class RadixNode:
    def __init__(self, edge=()):
        self.edge, self.children = edge, {}

    def match(self, tokens):
        if not tokens or tokens[0] not in self.children:
            return 0
        child = self.children[tokens[0]]
        common = prefix_length(child.edge, tokens)
        return common + (child.match(tokens[common:]) if common == len(child.edge) else 0)

    def insert(self, tokens):
        if not tokens:
            return
        child = self.children.get(tokens[0])
        if child is None:
            self.children[tokens[0]] = RadixNode(tokens)
            return
        common = prefix_length(tokens, child.edge)
        if common < len(child.edge):
            branch = RadixNode(child.edge[:common])
            self.children[tokens[0]] = branch
            child.edge = child.edge[common:]
            branch.children[child.edge[0]] = child
            child = branch
        child.insert(tokens[common:])


def prefix_length(a, b):
    return next((i for i, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))


def radix():
    root = RadixNode()
    cached = [(7, 8, 9, 3), (7, 8, 4, 2)]
    for ids in cached:
        root.insert(ids)
    queries = [(7, 8, 9, 6), (7, 8, 1), (8, 9, 3), (7,), cached[1]]
    matches = [root.match(ids) for ids in queries]
    assert matches == [3, 2, 0, 1, 4] and root.children[7].edge == (7, 8)
    return f'compressed root edge=(7,8); matched prefix lengths={matches}'


def cow():
    pages = {0: [1, 2, 3, 4], 1: [5, 6], 2: []}
    a, b = [0, 1], [0, 1]
    refs = Counter(a + b)
    if refs[b[-1]] > 1:
        old = b[-1]
        pages[2] = pages[old].copy()
        refs[old] -= 1
        b[-1] = 2
        refs[2] += 1
    pages[b[-1]].append(9)
    pages[a[-1]].append(8)
    assert refs == {0: 2, 1: 1, 2: 1}
    assert pages[a[-1]] == [5, 6, 8] and pages[b[-1]] == [5, 6, 9]
    return f'A={a}, B={b}, physical pages={len(pages)}, independent tails={[pages[1], pages[2]]}'


def budget():
    results = []
    for chunk in (2, 4, 8):
        left, ticks, max_gap = 10, 0, 0
        while left:
            take = min(chunk, left, 8 - 2)
            step = 2 + 2 + take  # synthetic base, two decodes, one unit per prompt token
            left -= take
            ticks += step
            max_gap = max(max_gap, step)
        results.append((chunk, ticks, max_gap))
    assert results == [(2, 30, 6), (4, 22, 8), (8, 18, 10)]
    return f'(chunk, prompt completion, worst decode gap)={results}, synthetic ticks'


def graph_sampling():
    buckets = [1, 2, 4, 8, 16]
    padded = [next(b for b in buckets if b >= n) for n in [3, 7, 8, 10]]
    logits = [0.0, math.log(4)]
    probabilities = []
    for temperature in (1, 2):
        weights = [math.exp(x / temperature) for x in logits]
        probabilities.append(weights[1] / sum(weights))
    assert padded == [4, 8, 8, 16]
    assert math.isclose(probabilities[0], .8) and math.isclose(probabilities[1], 2/3)
    return f'buckets={padded}; P(token 1) at T=1,2 equals {probabilities}'


def diagnostics():
    series = [(0, 0, 0), (5, 8, 2), (10, 18, 7)]  # t, requests arrived, requests completed
    backlog = [arrived - done for _, arrived, done in series]
    assert backlog == [0, 6, 11]
    return f'outstanding={backlog}; final window arrival/s=2, completion/s=1'


def smooth():
    x, w, s = [16, 2], [.5, 4], [4, 1]
    y = sum(a*b for a,b in zip(x, w))
    scaled_x = [a / c for a,c in zip(x,s)]
    scaled_w = [b * c for b,c in zip(w,s)]
    assert sum(a*b for a,b in zip(scaled_x, scaled_w)) == y == 16
    return f'x/s={scaled_x}, s*w={scaled_w}, dot={y}'


def kv_bits():
    rows, width, recent = 4096, 128, 128
    dim = 2 * 32 * 8 * width
    full = rows * dim * 2
    mixed = recent * dim * 2 + (rows - recent) * dim // 4
    assert full == 512 * 2**20 and mixed == 78 * 2**20
    return f'FP16 payload={full//2**20} MiB; 2-bit old + FP16 recent={mixed//2**20} MiB before scales'


def fp_formats():
    n = 1024
    mx, nv = n // 2 + n // 32, n // 2 + n // 16 + 4
    assert (mx, nv) == (544, 580)
    levels = [0, .5, 1, 1.5, 2, 3, 4, 6]
    rounded = [min(levels, key=lambda v: abs(x - v)) for x in [1.2, 2.9, 5.9]]
    assert rounded == [1, 3, 6]
    return f'MXFP4={mx} B, NVFP4={nv} B, E2M1 nearest positive levels={rounded}'


def weight_selection():
    errors = ([.2, 0], [0, .4])
    weights = [9, 1]
    scores = [sum(h*d*d for h,d in zip(weights,e)) for e in errors]
    unweighted = [sum(d*d for d in e) for e in errors]
    assert scores[1] < scores[0] and unweighted[0] < unweighted[1]
    return f'weight squared-error sums={[round(v,2) for v in unweighted]}, output squared errors={[round(v,2) for v in scores]}'


def draft():
    ids = [1, 2, 4, 9, 1, 2]
    n = 2
    start = next(i for i in range(len(ids)-n) if ids[i:i+n] == ids[-n:])
    guess = ids[start+n:start+n+2]
    reach = [Fraction(9,10), Fraction(1,2), Fraction(1,5)]
    survival = Fraction(1)
    expected = Fraction(1)
    for prob in reach:
        survival *= prob
        expected += survival
    assert guess == [4, 9] and expected == Fraction(244,100)
    return f'ngram guess={guess}; expected confirmed tokens (bonus included)={float(expected):.2f}'


def disaggregate():
    kv = 4096 * 2 * 32 * 8 * 128 * 2
    transfer = kv / (32 * 2**30) * 1000
    assert transfer == 15.625
    return f'KV={kv//2**20} MiB, transfer lower bound={transfer} ms, with 2 ms setup={transfer+2} ms'


def edge():
    # MiB and synthetic seconds. Idle subtraction is optional and must be reported.
    headroom = 4096 - (2048 + 768 + 512 + 256)
    energy = (4 - 1) * 20 / 100
    assert headroom == 512 and math.isclose(energy, .6)
    return f'headroom={headroom} MiB, incremental energy={energy} J/token, total energy={4*20/100} J/token'


def goodput():
    trace = [(70, 18, True), (90, 25, True), (110, 12, True), (80, 19, True), (0, 0, False)]
    passed = [i for i,(ttft,tpot,ok) in enumerate(trace) if ok and ttft <= 100 and tpot <= 20]
    assert passed == [0,3]
    return f'5 offered, 4 completed, {len(passed)} met both SLOs; goodput={len(passed)/2} req/s in 2 s'


CASES = {'radix':radix, 'cow':cow, 'budget':budget, 'graph':graph_sampling, 'diagnostics':diagnostics,
         'smooth':smooth, 'kv':kv_bits, 'formats':fp_formats, 'weights':weight_selection, 'draft':draft,
         'disaggregate':disaggregate, 'edge':edge, 'goodput':goodput}

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('case', choices=[*CASES, 'all'], nargs='?', default='all')
    selected = parser.parse_args().case
    for name, run in CASES.items():
        if selected == 'all' or name == selected:
            print(f'{name}: {run()}')
