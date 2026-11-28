"""Inspect rounding, loss scaling and master weights using the standard library."""
import math
import struct


def fp16(x):
    try:
        return struct.unpack(">e", struct.pack(">e", float(x)))[0]
    except OverflowError:
        return math.copysign(math.inf, x)


def fp32(x):
    return struct.unpack(">f", struct.pack(">f", x))[0]


def bf16(x):
    """Round a finite FP32 input to BF16, nearest with ties to even."""
    word, = struct.unpack(">I", struct.pack(">f", x))
    upper = (word + 0x7fff + ((word >> 16) & 1)) >> 16
    return struct.unpack(">f", struct.pack(">I", upper << 16))[0]


def step(weight, gradient, scale, lr):
    scaled = fp16(gradient * scale)
    if not math.isfinite(scaled):
        return weight, scale / 2, False
    return fp32(weight - lr * (scaled / scale)), scale, True


def main():
    values = [1.0, 1.0 + 2**-8]
    assert list(map(bf16, values)) == [1.0, 1.0]
    assert list(map(fp16, values)) == values
    assert fp16(2**-24) == 2**-24 and fp16(2**-25) == 0
    tiny = 2**-26
    assert fp16(tiny) == 0 and fp16(-tiny) == 0
    assert fp16(tiny * 1024) / 1024 == tiny
    assert fp16(65504) == 65504 and math.isinf(fp16(100 * 1024))
    assert math.isfinite(bf16(100 * 1024))

    low_weight = master = 1.0
    for _ in range(16):
        low_weight = fp16(low_weight - 2**-14)
        master = fp32(master - 2**-14)
    assert low_weight == 1 and master == fp16(master) == 1 - 2**-10
    weight, scale, applied = step(1.0, 100.0, 1024, 1 / 1024)
    assert (weight, scale, applied) == (1.0, 512.0, False)
    weight, scale, applied = step(weight, 100.0, scale, 1 / 1024)
    assert applied and weight == 1 - 100 / 1024
    print("PASS FP16 tiny=0 scaled/restored=2^-26; BF16 tie=1; master=0.9990234375; overflow skipped")


if __name__ == "__main__":
    main()
