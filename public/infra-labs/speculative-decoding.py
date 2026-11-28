"""用有理数枚举采样路径，在三词词表上验证投机解码的分布与轮数模型。"""
import argparse
from collections import defaultdict
from fractions import Fraction as F
from itertools import product


P = (F(1, 4), F(1, 4), F(1, 2))
Q = (F(1, 2), F(1, 3), F(1, 6))


def split_mass(target, draft):
    if len(target) != len(draft) or sum(target) != 1 or sum(draft) != 1 or min(target + draft) < 0:
        raise ValueError('expected two distributions on the same vocabulary')
    accepted = tuple(min(p, q) for p, q in zip(target, draft))
    # 下式给出拒绝路径的无条件概率质量。条件重采样时再除以拒绝率。
    residual = tuple(p - a for p, a in zip(target, accepted))
    return accepted, residual


def distributions(prefix):
    # 让下一词依赖上一词，以检查算法是否在正确前缀上应用概率。
    offset = (prefix[-1] + 1) % len(P) if prefix else 0
    return P[offset:] + P[:offset], Q[offset:] + Q[:offset]


def target_paths(length):
    joint = {}
    for path in product(range(len(P)), repeat=length):
        mass = F(1)
        for i, token in enumerate(path):
            mass *= distributions(path[:i])[0][token]
        joint[path] = mass
    return joint


def speculative_paths(length, gamma):
    """枚举接受并继续、拒绝并重新开轮、全接受领奖励 token 三种路径。"""
    joint = defaultdict(F)

    def visit(prefix, left, mass):
        if len(prefix) == length:
            joint[prefix] += mass
            return
        target, draft = distributions(prefix)
        if left == 0:
            # 整块接受，大模型已经算好了这个位置的 logits。
            for i, p in enumerate(target):
                if p:
                    visit(prefix + (i,), gamma, mass * p)
            return
        accepted, rejected = split_mass(target, draft)
        for i in range(len(target)):
            if accepted[i]:
                visit(prefix + (i,), left - 1, mass * accepted[i])
            if rejected[i]:
                visit(prefix + (i,), gamma, mass * rejected[i])

    visit((), gamma, F(1))
    return dict(joint)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--gamma', type=int, default=3, help='每轮最多草拟的 token 数')
    parser.add_argument('--accept', type=F, default=F(4, 5), help='耗时模型中的条件接受率')
    parser.add_argument('--draft-cost', type=F, default=F(1, 10), help='一次草拟耗时 / 单步目标耗时')
    parser.add_argument('--verify-cost', type=F, default=F(6, 5), help='一次整块验证耗时 / 单步目标耗时')
    args = parser.parse_args()
    if not 1 <= args.gamma <= 64 or not 0 <= args.accept <= 1 or args.draft_cost < 0 or args.verify_cost <= 0:
        parser.error('require gamma in [1,64], accept in [0,1], draft cost >= 0 and verify cost > 0')
    accepted, residual = split_mass(P, Q)
    assert accepted == (F(1, 4), F(1, 4), F(1, 6)) and residual == (0, 0, F(1, 3))
    assert split_mass(P, P) == (P, (0, 0, 0))
    assert split_mass((F(0), F(1)), (F(1), F(0))) == ((0, 0), (0, 1))
    truth = target_paths(3)
    for gamma in (1, 2, 3, args.gamma):
        assert speculative_paths(3, gamma) == truth and sum(truth.values()) == 1
    expected = sum(args.accept**i for i in range(args.gamma + 1))
    cost = args.verify_cost + args.gamma * args.draft_cost
    print(f'accepted mass={sum(accepted)}, rejection={sum(residual)}, residual given rejection={[str(x / sum(residual)) for x in residual]}')
    print(f'{len(truth)} three-token sequences have exactly matching joint probabilities')
    print(f'model only: E[tokens]={float(expected):.3f}, cost={float(cost):.3f}, speedup={float(expected/cost):.3f}')


if __name__ == '__main__':
    main()
