"""Scalar-head causal attention. Exchange logical K/V blocks and add their adjoints."""
import math


def dense_loss(q, k, v, dy):
    output = []
    for i, query in enumerate(q):
        raw = [query * key for key in k[:i+1]]
        mass = [math.exp(score - max(raw)) for score in raw]
        output.append(sum(a*b for a, b in zip(mass, v)) / sum(mass))
    return sum(a*b for a, b in zip(output, dy))


def split_attention(q, k, v, dy, ranks):
    n = len(q)
    assert n % ranks == 0
    block = n // ranks
    y, dq, dk, dv = ([0.] * n for _ in range(4))
    for rank in range(ranks):
        # Contributions from this rank's queries, to be summed at the K/V owner.
        local_dk, local_dv = [0.] * n, [0.] * n
        for i in range(rank*block, (rank+1)*block):
            # Visit own K/V first, then remote owners in ring order.
            allowed = []
            for hop in range(ranks):
                owner = (rank - hop) % ranks
                begin = owner * block
                allowed.extend(j for j in range(begin, begin + block) if j <= i)
            scores = [q[i]*k[j] for j in allowed]
            unnormalized = [math.exp(score - max(scores)) for score in scores]
            normalizer = sum(unnormalized)
            probs = [value / normalizer for value in unnormalized]
            y[i] = sum(p*v[j] for p, j in zip(probs, allowed))
            for p, j in zip(probs, allowed):
                ds = dy[i] * p * (v[j] - y[i])
                dq[i] += ds*k[j]
                local_dk[j] += ds*q[i]
                local_dv[j] += dy[i]*p
        dk = [a+b for a, b in zip(dk, local_dk)]
        dv = [a+b for a, b in zip(dv, local_dv)]
    return sum(a*b for a, b in zip(y, dy)), (dq, dk, dv)


def main():
    q = [0.2, -0.4, 0.8, 0.7]
    k = [-0.3, 0.5, 0.1, -0.2]
    v = [1.2, -0.7, 0.3, 0.9]
    dy = [0.4, -0.8, 0.5, 0.7]
    for ranks in (1, 2, 4):
        loss, gradients = split_attention(q, k, v, dy, ranks)
        assert abs(loss - dense_loss(q, k, v, dy)) < 1e-10
        for values, grads in zip((q, k, v), gradients):
            for i, g in enumerate(grads):
                original, h = values[i], 1e-5
                values[i] = original + h
                above = dense_loss(q, k, v, dy)
                values[i] = original - h
                below = dense_loss(q, k, v, dy)
                values[i] = original
                assert abs((above-below)/(2*h) - g) < 1e-8
        print(f"CP={ranks} loss={loss:.8f}; dQ, dK and dV match finite differences")


if __name__ == "__main__":
    main()
