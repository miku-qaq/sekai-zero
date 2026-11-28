#include <cuda_runtime.h>
#include <cstdio>
#include <cstdlib>

void check(cudaError_t status, const char* step) {
    if (status != cudaSuccess) {
        std::fprintf(stderr, "%s: %s\n", step, cudaGetErrorString(status));
        std::exit(EXIT_FAILURE);
    }
}

__global__ void transpose(const float* input, float* output, int rows, int cols) {
    int col = blockIdx.x * blockDim.x + threadIdx.x;
    int row = blockIdx.y * blockDim.y + threadIdx.y;
    if (row < rows && col < cols)
        output[col * rows + row] = input[row * cols + col];
}

int main() {
    constexpr int rows = 3, cols = 5;
    float input[rows * cols], output[cols * rows];
    for (int row = 0; row < rows; ++row)
        for (int col = 0; col < cols; ++col)
            input[row * cols + col] = 10 * row + col;

    float *source = nullptr, *destination = nullptr;
    check(cudaMalloc(&source, sizeof(input)), "allocate input");
    check(cudaMalloc(&destination, sizeof(output)), "allocate output");
    check(cudaMemcpy(source, input, sizeof(input), cudaMemcpyHostToDevice), "upload input");
    // The inputs are nonnegative. An unwritten output will retain this negative sentinel.
    for (float& value : output) value = -1;
    check(cudaMemcpy(destination, output, sizeof(output), cudaMemcpyHostToDevice), "fill sentinel");

    dim3 block(4, 2);
    dim3 grid((cols + block.x - 1) / block.x, (rows + block.y - 1) / block.y);
    transpose<<<grid, block>>>(source, destination, rows, cols);
    check(cudaGetLastError(), "launch");
    check(cudaDeviceSynchronize(), "execute");
    check(cudaMemcpy(output, destination, sizeof(output), cudaMemcpyDeviceToHost), "download");
    check(cudaFree(destination), "free output");
    check(cudaFree(source), "free input");

    for (int row = 0; row < cols; ++row) {
        for (int col = 0; col < rows; ++col) {
            const float actual = output[row * rows + col];
            const float expected = 10 * col + row;
            if (actual != expected) {
                std::fprintf(stderr, "FAIL B[%d,%d] got=%g expected=%g\n", row, col, actual, expected);
                return EXIT_FAILURE;
            }
            std::printf(" %2g", actual);
        }
        std::printf("\n");
    }
    std::printf("PASS %dx%d -> %dx%d grid=(%u,%u) block=(%u,%u)\n",
                rows, cols, cols, rows, grid.x, grid.y, block.x, block.y);
}
