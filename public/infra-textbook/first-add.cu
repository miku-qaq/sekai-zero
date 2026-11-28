#include <cuda_runtime.h>
#include <cstdio>
#include <cstdlib>

void check(cudaError_t status, const char* step) {
    if (status != cudaSuccess) {
        std::fprintf(stderr, "%s: %s\n", step, cudaGetErrorString(status));
        std::exit(EXIT_FAILURE);
    }
}

__global__ void add(const float* a, const float* b, float* c, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) c[i] = a[i] + b[i];
}

int main() {
    constexpr int n = 35;
    constexpr int threads = 32;
    const int blocks = 1 + (n - 1) / threads;
    float a[n], b[n], c[n];
    for (int i = 0; i < n; ++i) {
        a[i] = i;
        b[i] = 2;
    }

    float *da = nullptr, *db = nullptr, *dc = nullptr;
    const size_t bytes = n * sizeof(float);
    check(cudaMalloc(&da, bytes), "allocate a");
    check(cudaMalloc(&db, bytes), "allocate b");
    check(cudaMalloc(&dc, bytes), "allocate c");
    check(cudaMemcpy(da, a, bytes, cudaMemcpyHostToDevice), "upload a");
    check(cudaMemcpy(db, b, bytes, cudaMemcpyHostToDevice), "upload b");
    check(cudaMemset(dc, 0, bytes), "clear c");

    add<<<blocks, threads>>>(da, db, dc, n);
    check(cudaGetLastError(), "launch");
    check(cudaDeviceSynchronize(), "execute");
    check(cudaMemcpy(c, dc, bytes, cudaMemcpyDeviceToHost), "download c");
    check(cudaFree(dc), "free c");
    check(cudaFree(db), "free b");
    check(cudaFree(da), "free a");

    for (int i = 0; i < n; ++i) {
        const float expected = a[i] + b[i];
        if (c[i] != expected) {
            std::fprintf(stderr, "FAIL i=%d got=%g expected=%g\n", i, c[i], expected);
            return EXIT_FAILURE;
        }
    }
    std::printf("PASS n=%d blocks=%d threads=%d c[0]=%g c[%d]=%g\n",
                n, blocks, threads, c[0], n - 1, c[n - 1]);
}
