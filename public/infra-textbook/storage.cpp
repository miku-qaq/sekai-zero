// Build with c++ -std=c++17 -O2 storage.cpp -o storage
// CPU-only correctness checks; the cache-line ownership trace is a model.
#include <array>
#include <cassert>
#include <cstddef>
#include <iostream>
#include <map>
#include <memory>
#include <utility>

struct MatrixView {
    int* first;
    std::size_t rows, cols, row_stride, col_stride;

    int& at(std::size_t r, std::size_t c) const {
        assert(r < rows && c < cols);
        return first[r * row_stride + c * col_stride];
    }
    MatrixView transpose() const {
        return {first, cols, rows, col_stride, row_stride};
    }
};

int handoffs(std::size_t separation) {
    // Two cores write distinct counters in strict alternating order.
    // Count when an existing owner changes; skip the initial line acquisition.
    std::map<std::size_t, int> owners;
    int changes = 0;
    for (int i = 0; i < 16; ++i) {
        int core = i % 2;
        std::size_t line = (core * separation) / 64;
        auto last = owners.find(line);
        if (last != owners.end() && last->second != core) ++changes;
        owners[line] = core;
    }
    return changes;
}

int main() {
    auto owner = std::make_unique<int[]>(6);
    for (int i = 0; i < 6; ++i) owner[i] = i;
    MatrixView x{owner.get(), 2, 3, 3, 1};
    MatrixView transposed = x.transpose();
    auto new_owner = std::move(owner);
    assert(!owner && new_owner && &transposed.at(2, 1) == &x.at(1, 2));
    transposed.at(2, 1) = 41;
    assert(new_owner[5] == 41 && x.at(1, 2) == 41);
    assert(handoffs(8) == 15 && handoffs(64) == 0);
    std::cout << "PASS aliased_element=5 updated=41 handoffs_same_line=15 separate_lines=0\n";
}
