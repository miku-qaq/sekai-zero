// c++ -std=c++17 -O2 -Wall -Wextra -pedantic systems-lab.cpp -o systems-lab
#include <array>
#include <cstdint>
#include <iostream>
#include <stdexcept>
#include <string_view>
#include <vector>

struct View {
    std::vector<std::int32_t>& storage;
    std::size_t rows, cols, offset, row_stride, col_stride;
    std::int32_t& at(std::size_t r, std::size_t c) const {
        if (r >= rows || c >= cols) throw std::out_of_range("logical index");
        return storage.at(offset + r * row_stride + c * col_stride);
    }
    View transpose() const { return {storage, cols, rows, offset, col_stride, row_stride}; }
};
void select(std::int32_t** destination, View view, std::size_t r, std::size_t c) {
    *destination = &view.at(r,c);
}
int main(int argc, char** argv) {
    std::vector<std::int32_t> owner{90,10,20,30,40,50,60,91};
    View a{owner, 2, 3, 1, 3, 1};
    if (argc > 1 && std::string_view(argv[1]) == "--bounds") {
        try { a.at(0,3); } catch (const std::out_of_range&) {
            std::cout << "caught logical index before reading storage\n"; return 0;
        }
        return 1;
    }
    auto b = a.transpose();
    std::int32_t* p = nullptr;
    select(&p,b,2,1);
    if (p != &a.at(1,2) || *p != 60) return 1;
    std::cout << "offset_elements=" << (p-owner.data()) << " offset_bytes="
              << (p-owner.data()) * sizeof(*p) << " original=" << *p << '\n';
    *p += 7;
    if (a.at(1,2)!=67 || b.at(2,1)!=67 || owner.front()!=90 || owner.back()!=91) return 1;
    std::int64_t total=0;
    for(std::size_t r=0; r<b.rows; ++r)
        for(std::size_t c=0; c<b.cols; ++c) total+=b.at(r,c);
    if(total!=217) return 1;
    std::cout << "PASS alias=67 transposed_sum=217 guards=90,91\n";
}
