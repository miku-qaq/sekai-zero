"""Switch-style routing statistics before capacity limits; checked with plain Python."""
from math import exp, isclose, log


def stats(logits, k):
    if not logits:
        raise ValueError("use only a nonempty population of valid tokens")
    experts = len(logits[0])
    if not 1 <= k <= experts or any(len(row) != experts for row in logits):
        raise ValueError("invalid k or inconsistent expert dimension")
    counts = [0] * experts
    mass = [0.0] * experts
    routes = []
    probabilities = []
    for row in logits:
        nums = [exp(x - max(row)) for x in row]
        probs = [n / sum(nums) for n in nums]
        chosen = sorted(range(experts), key=lambda e: (-row[e], e))[:k]
        for expert in chosen:
            counts[expert] += 1
        for expert, probability in enumerate(probs):
            mass[expert] += probability
        probabilities.append(probs)
        routes.append(chosen)
    f = [n / (len(logits) * k) for n in counts]
    p = [x / len(logits) for x in mass]
    assert isclose(sum(f), 1) and isclose(sum(p), 1)
    return f, p, experts * sum(a * b for a, b in zip(f, p)), routes, probabilities


def remote_assignments(routes, sources, owners):
    return sum(owners[e] != src for row, src in zip(routes, sources) for e in row)


if __name__ == "__main__":
    scores = [[log(p), log(1-p)] for p in (0.9, 0.8, 0.6, 0.4)]
    f, p, loss, routes, probs = stats(scores, 1)
    assert f == [0.75, 0.25] and isclose(p[0], 0.675) and isclose(loss, 1.175)
    # d(loss/alpha)/d(z_00) = E/T * p_00 * (f_0 - dot(p_0, f)).
    row = probs[0]
    analytic = 2 / 4 * row[0] * (f[0] - sum(a * b for a, b in zip(row, f)))
    eps = 1e-5
    def perturbed(delta):
        changed = [[*values] for values in scores]
        changed[0][0] += delta
        return stats(changed, 1)[2]
    numeric = (perturbed(eps) - perturbed(-eps)) / (2 * eps)
    assert isclose(analytic, numeric, rel_tol=1e-6)
    assert isclose(analytic, 0.0225)
    print(f"top-1: f={f}, P0={p[0]:.3f}, L/alpha={loss:.3f}, dL/dz00/alpha={numeric:.4f}")

    f2, _, loss2, _, _ = stats(scores, 2)
    assert f2 == [0.5, 0.5] and isclose(loss2, 1)
    assert stats([[0, 0, 0]], 2)[3] == [[0, 1]]  # Explicit tie convention in this lab.
    for scores_bad, k_bad in (([], 1), (scores, 0), (scores, 3)):
        try:
            stats(scores_bad, k_bad)
        except ValueError:
            continue
        raise AssertionError("invalid input accepted")

    balanced = [[2, -2], [2, -2], [-2, 2], [-2, 2]]
    local = stats(balanced, 1)
    remote = stats(list(reversed(balanced)), 1)
    assert local[:3] == remote[:3] and isclose(local[2], 1)
    sources, owners = [0, 0, 1, 1], [0, 1]
    counts = [remote_assignments(s[3], sources, owners) for s in (local, remote)]
    assert counts == [0, 4]
    print(f"top-2: f={f2}, L/alpha={loss2:g}; balanced top-1 remote counts={counts}")
