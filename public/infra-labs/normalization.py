"""Verify row-wise normalization and its vector-Jacobian product on CPU."""
import math


def mean(values):
    return sum(values) / len(values)


def normalize(row, gamma, beta, eps, centered):
    center = mean(row) if centered else 0.0
    residual = [x - center for x in row]
    inverse = 1 / math.sqrt(mean([r * r for r in residual]) + eps)
    z = [r * inverse for r in residual]
    y = [g * value for g, value in zip(gamma, z)]
    if beta is not None:
        y = [v + b for v, b in zip(y, beta)]
    return y, z, inverse


def backward(row, gamma, beta, eps, centered, upstream):
    _, z, inverse = normalize(row, gamma, beta, eps, centered)
    a = [g * dy for g, dy in zip(gamma, upstream)]
    offset = mean(a) if centered else 0.0
    projection = mean([v * t for v, t in zip(a, z)])
    dx = [inverse * (v - offset - t * projection) for v, t in zip(a, z)]
    gradients = [dx, [dy * t for dy, t in zip(upstream, z)]]
    if beta is not None:
        gradients.append(list(upstream))
    return gradients


def close(left, right, tolerance=1e-8):
    return all(math.isclose(a, b, abs_tol=tolerance, rel_tol=tolerance) for a, b in zip(left, right))


def finite_diff(arguments, which, objective, h=1e-5):
    result = []
    for i in range(len(arguments[which])):
        plus, minus = [v.copy() for v in arguments], [v.copy() for v in arguments]
        plus[which][i] += h
        minus[which][i] -= h
        result.append((objective(*plus) - objective(*minus)) / (2 * h))
    return result


def main():
    for centered, expected in [(True, [-1, 1]), (False, [1 / math.sqrt(5), 3 / math.sqrt(5)])]:
        y, _, _ = normalize([1, 3], [1, 1], [0, 0] if centered else None, 0, centered)
        assert close(y, expected)
        for row in ([1.2, -0.7, 3.0], [4.0] * 3, [0.0], [0.0] * 3):
            h = len(row)
            gamma, beta = [1 + j / 4 for j in range(h)], [0.25 * j for j in range(h)]
            upstream = [1.5 - j for j in range(h)]
            parameters = [list(row), gamma, beta] if centered else [list(row), gamma]

            def objective(x, g, b=None):
                out, _, _ = normalize(x, g, b, 0.25, centered)
                return sum(dy * v for dy, v in zip(upstream, out))

            analytic = backward(row, gamma, beta if centered else None, 0.25, centered, upstream)
            for which, gradient in enumerate(analytic):
                assert close(gradient, finite_diff(parameters, which, objective))
    dx, _, _ = backward([4, 4], [1, 1], [0, 0], 0.25, True, [2, -1])
    assert close(dx, [3, -3])
    print("PASS LayerNorm/RMSNorm dx/dgamma, LayerNorm dbeta; constant-row LN dx=[3,-3]; H=1")


if __name__ == "__main__":
    main()
