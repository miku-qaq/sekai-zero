"""Follow one all-gather, one reduce-scatter and a sharded SGD step."""
import math


def update(weight_shards, samples, lr):
    world = len(weight_shards)
    width = len(weight_shards[0])
    gathered = [w for shard in weight_shards for w in shard]
    # rank local loss = 0.5 * (x dot w)^2 for one example x on each rank
    grads = []
    for x in samples:
        prediction = sum(w * xi for w, xi in zip(gathered, x))
        grads.append([prediction*xi for xi in x])
    updated = []
    for rank, shard in enumerate(weight_shards):
        start = rank*width
        grad = [sum(row[i] for row in grads)/world for i in range(start, start+width)]
        updated.append([w - lr*g for w, g in zip(shard, grad)])
    return [w for shard in updated for w in shard]


if __name__ == "__main__":
    weights = [[1., 2.], [-1., 0.]]
    samples = [[1., 0., 1., 2.], [0., 2., 1., -1.]]
    actual = update(weights, samples, 0.1)
    # Predictions 0 and 3 -> global gradient [0,3,1.5,-1.5].
    assert all(math.isclose(a,b) for a,b in zip(actual, [1.,1.7,-1.15,0.15]))
    print("updated shards", actual[:2], actual[2:])
