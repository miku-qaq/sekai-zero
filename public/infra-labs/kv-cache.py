"""An integer token stands in for all K/V bytes at that token position."""
import math


class Pages:
    def __init__(self, block_size, count):
        self.size = block_size
        self.free = list(reversed(range(count)))
        self.data = [[None] * block_size for _ in range(count)]
        self.tables = {}
        self.lengths = {}

    def append(self, request, value):
        position = self.lengths.get(request, 0)
        page, offset = divmod(position, self.size)
        table = self.tables.setdefault(request, [])
        if offset == 0:
            if not self.free:
                raise MemoryError("page pool exhausted")
            table.append(self.free.pop())
        self.data[table[page]][offset] = value
        self.lengths[request] = position + 1

    def read(self, request):
        table = self.tables[request]
        return [self.data[table[i // self.size]][i % self.size]
                for i in range(self.lengths[request])]

    def release(self, request):
        self.free.extend(self.tables.pop(request))
        del self.lengths[request]


def main():
    pages = Pages(block_size=4, count=4)
    for i in range(9):
        pages.append("A", i)
        if i < 5:
            pages.append("B", 20+i)
        if i == 4:
            assert pages.read("B") == list(range(20, 25))
            pages.release("B")
            pages.append("C", 42)
    assert pages.read("A") == list(range(9))
    assert pages.read("C") == [42]
    used = sum(len(table) for table in pages.tables.values())
    assert used == sum(math.ceil(n / pages.size) for n in pages.lengths.values())
    print(f"tables={pages.tables} live={sum(pages.lengths.values())} slots={used * pages.size}")


if __name__ == "__main__":
    main()
