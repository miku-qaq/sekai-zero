// Rectangular FP32 transpose. CUDA Toolkit 12.4, C++17.
#include <cuda_runtime.h>
#include <algorithm>
#include <array>
#include <cstdio>
#include <cstdlib>
#include <vector>

#define CUDA(expr) do { cudaError_t e = (expr); if (e != cudaSuccess) { \
    std::fprintf(stderr, "%s:%d %s: %s\n", __FILE__, __LINE__, #expr, cudaGetErrorString(e)); \
    std::exit(EXIT_FAILURE); } } while (false)

constexpr int tile = 32;
constexpr int rowsPerBlock = 8;

__global__ void direct(const float* input, float* output, int rows, int cols) {
    int x = blockIdx.x * tile + threadIdx.x;
    for (int offset = 0; offset < tile; offset += rowsPerBlock) {
        int y = blockIdx.y * tile + threadIdx.y + offset;
        if (x < cols && y < rows) output[x * rows + y] = input[y * cols + x];
    }
}

template<int padding>
__global__ void throughTile(const float* input, float* output, int rows, int cols) {
    __shared__ float block[tile][tile + padding];
    int inputCol = blockIdx.x * tile + threadIdx.x;
    for (int offset = 0; offset < tile; offset += rowsPerBlock) {
        int inputRow = blockIdx.y * tile + threadIdx.y + offset;
        if (inputCol < cols && inputRow < rows)
            block[threadIdx.y + offset][threadIdx.x] = input[inputRow * cols + inputCol];
    }
    __syncthreads();
    int outputCol = blockIdx.y * tile + threadIdx.x;
    for (int offset = 0; offset < tile; offset += rowsPerBlock) {
        int outputRow = blockIdx.x * tile + threadIdx.y + offset;
        if (outputCol < rows && outputRow < cols)
            output[outputRow * rows + outputCol] = block[threadIdx.x][threadIdx.y + offset];
    }
}

void compare(int rows, int cols) {
    const int n = rows * cols;
    const size_t bytes = size_t(n) * sizeof(float);
    std::vector<float> input(n), output(n);
    for (int i = 0; i < n; ++i) input[i] = float(i); // n < 2^24, unique exactly represented values
    float *src, *dst;
    CUDA(cudaMalloc(&src, bytes));
    CUDA(cudaMalloc(&dst, bytes));
    CUDA(cudaMemcpy(src, input.data(), bytes, cudaMemcpyHostToDevice));
    cudaEvent_t begin, end;
    CUDA(cudaEventCreate(&begin));
    CUDA(cudaEventCreate(&end));
    dim3 threads(tile, rowsPerBlock);
    dim3 grid((cols + tile - 1) / tile, (rows + tile - 1) / tile);
    const char* names[] = {"direct", "tile[32][32]", "tile[32][33]"};
    for (int version = 0; version < 3; ++version) {
        auto launch = [&]() {
            if (version == 0) direct<<<grid, threads>>>(src, dst, rows, cols);
            else if (version == 1) throughTile<0><<<grid, threads>>>(src, dst, rows, cols);
            else throughTile<1><<<grid, threads>>>(src, dst, rows, cols);
            CUDA(cudaGetLastError());
        };
        CUDA(cudaMemset(dst, 0xff, bytes));
        launch();
        CUDA(cudaMemcpy(output.data(), dst, bytes, cudaMemcpyDeviceToHost));
        for (int r = 0; r < rows; ++r)
            for (int c = 0; c < cols; ++c)
                if (output[c * rows + r] != input[r * cols + c]) {
                    std::fprintf(stderr, "%s wrong at (%d, %d)\n", names[version], r, c);
                    std::exit(EXIT_FAILURE);
                }
        std::array<float, 7> samples;
        for (float& ms : samples) {
            CUDA(cudaEventRecord(begin));
            launch();
            CUDA(cudaEventRecord(end));
            CUDA(cudaEventSynchronize(end));
            CUDA(cudaEventElapsedTime(&ms, begin, end));
        }
        std::sort(samples.begin(), samples.end());
        const float ms = samples[samples.size() / 2];
        std::printf("PASS %dx%d %-13s %.4f ms, useful %.2f GB/s\n",
                    rows, cols, names[version], ms, (2 * bytes) / (ms * 1e6));
    }
    CUDA(cudaEventDestroy(begin));
    CUDA(cudaEventDestroy(end));
    CUDA(cudaFree(src));
    CUDA(cudaFree(dst));
}

int main() {
    compare(2048, 3072);
    compare(2051, 3075); // both final tiles partial
}
