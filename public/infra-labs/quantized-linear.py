"""把一行权重打包为 uint4 码、FP16 尺度和零点，再从真实字节流还原点积。"""
import argparse
import math
import struct


def pack_row(row, group):
    if not row or group < 1 or not all(math.isfinite(x) for x in row):
        raise ValueError('a finite, nonempty row and positive group size are required')
    packed = bytearray()
    for start in range(0, len(row), group):
        vals = row[start:start + group]
        low, high = min(0, min(vals)), max(0, max(vals))
        ideal = (high - low) / 15 if high != low else 1.0
        try:
            scale_bytes = struct.pack('<e', ideal)
        except OverflowError as exc:
            raise ValueError('scale overflow in FP16') from exc
        scale, = struct.unpack('<e', scale_bytes)
        if not math.isfinite(scale):
            raise ValueError('scale overflow in FP16')
        if scale == 0:
            raise ValueError('scale underflow in FP16')
        zero = min(15, max(0, round(-low / scale)))
        codes = [min(15, max(0, round(value / scale) + zero)) for value in vals]
        packed.extend(scale_bytes)
        packed.append(zero)
        for i in range(0, len(codes), 2):
            upper = codes[i + 1] if i + 1 < len(codes) else 0
            packed.append(codes[i] | (upper << 4))
    return bytes(packed)


def unpack_row(packed, width, group):
    if min(width, group) < 1:
        raise ValueError('width and group must be positive')
    cursor, row, groups = 0, [], []
    for start in range(0, width, group):
        count = min(group, width - start)
        scale, zero = struct.unpack_from('<eB', packed, cursor)
        cursor += 3
        codes = [(packed[cursor + i // 2] >> (4 * (i % 2))) & 15 for i in range(count)]
        cursor += (count + 1) // 2
        row.extend(scale * (code - zero) for code in codes)
        groups.append((scale, zero, codes))
    if cursor != len(packed):
        raise ValueError('unexpected trailing bytes')
    return row, groups


def storage(rows, width, group):
    if min(rows, width, group) < 1:
        raise ValueError('shape and group size must be positive')
    return rows * sum(3 + (min(group, width - start) + 1) // 2 for start in range(0, width, group))


def dot(a, b):
    return sum(i * j for i, j in zip(a, b))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--group', type=int, default=4, help='沿输入维每行一组的权重个数')
    args = parser.parse_args()
    if args.group < 1:
        parser.error('--group must be positive')
    x, w = [1, 2, -1, .5], [-1, -.1, 1.05, 2.75]
    packed = pack_row(w, 4)
    restored, groups = unpack_row(packed, 4, 4)
    assert packed == bytes.fromhex('00340440f8')
    assert groups == [(.25, 4, [0, 4, 8, 15])]
    assert restored == [-1, 0, 1, 2.75] and math.isclose(dot(x, w), -.875) and dot(x, restored) == -.625
    assert storage(4096, 4096, 128) == 8781824
    for vals, g in [([0, 0, 0], 3), ([-2, -1, 0], 2), ([0, 3, 0, .2, 12], 3)]:
        stream = pack_row(vals, g)
        out, _ = unpack_row(stream, len(vals), g)
        assert len(stream) == storage(1, len(vals), g)
        assert len(out) == len(vals) and all(y == 0 for v, y in zip(vals, out) if v == 0)
    for vals in ([1e-10], [1e7], [-1.79e308, 1.79e308]):
        try:
            pack_row(vals, len(vals))
        except ValueError:
            continue
        raise AssertionError('unrepresentable FP16 scale accepted')
    stream = pack_row(w, args.group)
    restored, groups = unpack_row(stream, len(w), args.group)
    print(f'(scale, zero, codes)={groups}, packed={stream.hex()}, bytes={len(stream)}')
    print(f'float dot={dot(x, w):.6f}, restored dot={dot(x, restored):.6f}, absolute error={abs(dot(x, w)-dot(x, restored)):.6f}')
    print(f'4096 x 4096, group 128: {storage(4096, 4096, 128)} B packed; {2*4096**2} B FP16')


if __name__ == '__main__':
    main()
