// Device-wide integer sum, inputs bounded so every intermediate fits int32.
#include <cuda_runtime.h>
#include <cub/device/device_reduce.cuh>
#include <algorithm>
#include <array>
#include <cstdio>
#include <cstdlib>
#include <numeric>
#include <vector>

#define CUDA(expr) do { cudaError_t e = (expr); if (e != cudaSuccess) { \
    std::fprintf(stderr, "%s:%d %s: %s\n", __FILE__, __LINE__, #expr, cudaGetErrorString(e)); \
    std::exit(EXIT_FAILURE); } } while (false)

constexpr int threads = 256;

__global__ void atomicSum(const int* x, int* total, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) atomicAdd(total, x[i]);
}

__device__ int sumWarp(int value) {
    for (int delta = 16; delta > 0; delta /= 2)
        value += __shfl_down_sync(0xffffffffu, value, delta);
    return value; // lane 0 has the sum
}

template<bool shuffle>
__global__ void partialSums(const int* x, int* partial, int n) {
    int t = threadIdx.x;
    int i = blockIdx.x * threads + t;
    int value = i < n ? x[i] : 0;
    if constexpr (shuffle) {
        __shared__ int warpResults[threads / 32];
        const int lane = t % 32, warp = t / 32;
        value = sumWarp(value);
        if (lane == 0) warpResults[warp] = value;
        __syncthreads();
        if (warp == 0) {
            value = lane < threads / 32 ? warpResults[lane] : 0;
            value = sumWarp(value);
            if (lane == 0) partial[blockIdx.x] = value;
        }
    } else {
        __shared__ int scratch[threads];
        scratch[t] = value;
        __syncthreads();
        for (int gap = threads / 2; gap > 0; gap /= 2) {
            if (t < gap) scratch[t] += scratch[t + gap];
            __syncthreads();
        }
        if (t == 0) partial[blockIdx.x] = scratch[0];
    }
}

void compare(int n) {
    std::vector<int> input(n);
    for (int i = 0; i < n; ++i) input[i] = (i % 17) - 5;
    long long expected = std::accumulate(input.begin(), input.end(), 0LL);
    int *src, *partials[2];
    int blocks = (n + threads - 1) / threads;
    CUDA(cudaMalloc(&src, sizeof(int) * n));
    CUDA(cudaMemcpy(src, input.data(), sizeof(int) * n, cudaMemcpyHostToDevice));
    for (auto& p : partials) CUDA(cudaMalloc(&p, sizeof(int) * blocks));
    void* workspace = nullptr;
    size_t workspaceBytes = 0;
    CUDA(cub::DeviceReduce::Sum(workspace, workspaceBytes, src, partials[0], n));
    CUDA(cudaMalloc(&workspace, std::max(size_t(1), workspaceBytes)));
    cudaEvent_t start, end;
    CUDA(cudaEventCreate(&start));
    CUDA(cudaEventCreate(&end));
    const char* names[] = {"atomic", "shared tree", "warp shuffle", "CUB"};
    for (int version = 0; version < 4; ++version) {
        auto launch = [&]() -> const int* {
            if (version == 0) {
                CUDA(cudaMemsetAsync(partials[0], 0, sizeof(int)));
                atomicSum<<<blocks, threads>>>(src, partials[0], n);
                CUDA(cudaGetLastError());
                return partials[0];
            }
            if (version == 3) {
                CUDA(cub::DeviceReduce::Sum(workspace, workspaceBytes, src, partials[0], n));
                return partials[0];
            }
            const int* current = src;
            int pass = 0, count = n;
            // Every variant writes the sum to device output, even for n == 1.
            do {
                int next = (count + threads - 1) / threads;
                int* out = partials[pass % 2];
                if (version == 1) partialSums<false><<<next, threads>>>(current, out, count);
                else partialSums<true><<<next, threads>>>(current, out, count);
                CUDA(cudaGetLastError());
                current = out;
                count = next;
                ++pass;
            } while (count > 1);
            return current;
        };
        std::array<float, 7> samples;
        for (int run = -1; run < int(samples.size()); ++run) {
            // Poison scratch outside the timed interval to catch a missing partial write.
            for (auto p : partials) CUDA(cudaMemset(p, 0xa5, sizeof(int) * blocks));
            CUDA(cudaEventRecord(start));
            const int* sum = launch();
            CUDA(cudaEventRecord(end));
            CUDA(cudaEventSynchronize(end));
            if (run >= 0) CUDA(cudaEventElapsedTime(&samples[run], start, end));
            int actual;
            CUDA(cudaMemcpy(&actual, sum, sizeof(int), cudaMemcpyDeviceToHost));
            if (actual != expected) {
                std::fprintf(stderr, "%s: %d != %lld\n", names[version], actual, expected);
                std::exit(EXIT_FAILURE);
            }
        }
        std::sort(samples.begin(), samples.end());
        std::printf("PASS n=%d %-12s median %.4f ms\n", n, names[version], samples[3]);
    }
    CUDA(cudaEventDestroy(start));
    CUDA(cudaEventDestroy(end));
    CUDA(cudaFree(workspace));
    for (auto p : partials) CUDA(cudaFree(p));
    CUDA(cudaFree(src));
}

int main() {
    for (int n : {1, 31, 256, 257, 1000003}) compare(n);
}
