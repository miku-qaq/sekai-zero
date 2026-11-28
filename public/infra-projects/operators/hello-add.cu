#include "device.cuh"

#include <cerrno>
#include <climits>
#include <cstdlib>
#include <iostream>
#include <vector>

__global__ void add(const float* a, const float* b, float* c, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) c[i] = a[i] + b[i];
}

int main(int argc, char** argv) {
    int n = 35;
    if (argc > 2) {
        std::cerr << "Usage: hello-add [positive element count]\n";
        return 2;
    }
    if (argc == 2) {
        char* end = nullptr;
        errno = 0;
        long value = std::strtol(argv[1], &end, 10);
        if (end == argv[1] || *end != '\0' || errno == ERANGE || value < 1 || value > INT_MAX) {
            std::cerr << "N must be an integer from 1 to " << INT_MAX << "\n";
            return 2;
        }
        n = static_cast<int>(value);
    }

    std::vector<float> a(n), b(n, 2.f), answer(n);
    for (int i = 0; i < n; ++i) a[i] = static_cast<float>(i);
    lab::Buffer<float> da(n), db(n), dc(n);
    const size_t bytes = a.size() * sizeof(float);
    LAB_CUDA(cudaMemcpy(da.data, a.data(), bytes, cudaMemcpyHostToDevice));
    LAB_CUDA(cudaMemcpy(db.data, b.data(), bytes, cudaMemcpyHostToDevice));
    // Every expected output is positive. An unwritten element will stay zero.
    LAB_CUDA(cudaMemset(dc.data, 0, bytes));
    const int blocks = 1 + (n - 1) / 32;
    add<<<blocks, 32>>>(da.data, db.data, dc.data, n);
    LAB_CUDA(cudaGetLastError());
    LAB_CUDA(cudaMemcpy(answer.data(), dc.data, bytes, cudaMemcpyDeviceToHost));
    for (int i = 0; i < n; ++i) {
        const float expected = a[i] + b[i];
        if (answer[i] != expected) {
            std::cerr << "FAIL output[" << i << "]=" << answer[i] << ", expected " << expected << "\n";
            return 1;
        }
    }
    std::cout << "PASS all " << n << " elements; output[" << n - 1 << "]=" << answer.back() << "\n";
}
