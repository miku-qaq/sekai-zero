"""Count cold-cache misses for two loop orders in a fully associative LRU model."""
from collections import OrderedDict


def scan(rows, cols, capacity, by_column=False, start=0):
    cache = OrderedDict()
    by_row = ((r, c) for r in range(rows) for c in range(cols))
    by_col = ((r, c) for c in range(cols) for r in range(rows))
    misses = 0
    for row, col in by_col if by_column else by_row:
        line = (start + 4 * (row * cols + col)) // 16
        if line in cache:
            cache.move_to_end(line)
        else:
            misses += 1
            cache[line] = None
            if len(cache) > capacity:
                cache.popitem(last=False)
    return misses


if __name__ == "__main__":
    for slots in (1, 2, 3, 4, 8):
        row, col = scan(4, 8, slots), scan(4, 8, slots, by_column=True)
        assert row == 8 and col == (32 if slots < 4 else 8)
        print(f"slots={slots} row_misses={row} col_misses={col}")
    assert scan(4, 8, 2, start=4) == 9
    print("PASS useful_bytes=128 line_bytes=16")
