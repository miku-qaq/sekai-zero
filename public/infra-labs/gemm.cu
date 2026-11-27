// Row-major C[M,N] = A[M,K] B[K,N]. CUDA Toolkit 12.4, link with -lcublas.
#include <cublas_v2.h>
#include <cuda_runtime.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <vector>

#define CUDA(expr) do { cudaError_t e = (expr); if (e != cudaSuccess) { \
    std::fprintf(stderr, "%s:%d %s: %s\n", __FILE__, __LINE__, #expr, cudaGetErrorString(e)); \
    std::exit(EXIT_FAILURE); } } while (false)

void checkBlas(cublasStatus_t status) {
    if (status != CUBLAS_STATUS_SUCCESS) {
        std::fprintf(stderr, "cuBLAS status %d\n", int(status));
        std::exit(EXIT_FAILURE);
    }
}

constexpr int tile = 16;

__global__ void dotPerThread(const float* a, const float* b, float* c, int m, int n, int k) {
    int row = blockIdx.y * tile + threadIdx.y, col = blockIdx.x * tile + threadIdx.x;
    if (row >= m || col >= n) return;
    float acc = 0;
    for (int q = 0; q < k; ++q) acc = fmaf(a[row*k + q], b[q*n + col], acc);
    c[row*n + col] = acc;
}

__global__ void tiled(const float* a, const float* b, float* c, int m, int n, int k) {
    __shared__ float left[tile][tile], right[tile][tile];
    int x = threadIdx.x, y = threadIdx.y;
    int row = blockIdx.y * tile + y, col = blockIdx.x * tile + x;
    float acc = 0;
    for (int base = 0; base < k; base += tile) {
        left[y][x] = row < m && base+x < k ? a[row*k + base+x] : 0.0f;
        right[y][x] = col < n && base+y < k ? b[(base+y)*n + col] : 0.0f;
        __syncthreads(); // block owns two complete input tiles
        for (int q = 0; q < tile; ++q) acc = fmaf(left[y][q], right[q][x], acc);
        __syncthreads(); // all readers finish before those tiles are reused
    }
    if (row < m && col < n) c[row*n + col] = acc;
}

void compare(cublasHandle_t handle, int m, int n, int k) {
    std::vector<float> a(m*k), b(k*n), got(m*n);
    // Dyadic small values keep the reference exact for these shapes.
    for (int i = 0; i < m*k; ++i) a[i] = ((i * 5 + i / 13) % 23 - 11) / 16.0f;
    for (int i = 0; i < k*n; ++i) b[i] = ((i * 3 + i / 7) % 17 - 8) / 8.0f;
    std::vector<double> expected(m*n);
    for (int r = 0; r < m; ++r)
        for (int q = 0; q < k; ++q)
            for (int c = 0; c < n; ++c)
                expected[r*n + c] += double(a[r*k + q]) * double(b[q*n + c]);
    float *da, *db, *dc;
    CUDA(cudaMalloc(&da, a.size() * sizeof(float)));
    CUDA(cudaMalloc(&db, b.size() * sizeof(float)));
    CUDA(cudaMalloc(&dc, got.size() * sizeof(float)));
    CUDA(cudaMemcpy(da, a.data(), a.size() * sizeof(float), cudaMemcpyHostToDevice));
    CUDA(cudaMemcpy(db, b.data(), b.size() * sizeof(float), cudaMemcpyHostToDevice));
    dim3 block(tile, tile), grid((n + tile - 1)/tile, (m + tile - 1)/tile);
    const float alpha = 1.0f, beta = 0.0f;
    cudaEvent_t begin, end;
    CUDA(cudaEventCreate(&begin));
    CUDA(cudaEventCreate(&end));
    const char* names[] = {"dot", "tiled", "cuBLAS SGEMM pedantic"};
    for (int version = 0; version < 3; ++version) {
        std::array<float, 7> samples;
        for (int run = -1; run < int(samples.size()); ++run) {
            CUDA(cudaMemset(dc, 0xff, got.size() * sizeof(float)));
            CUDA(cudaEventRecord(begin));
            if (version == 0) dotPerThread<<<grid, block>>>(da, db, dc, m, n, k);
            else if (version == 1) tiled<<<grid, block>>>(da, db, dc, m, n, k);
            else {
                // C^T = B^T A^T. The column-major views have shapes NxK and KxM.
                checkBlas(cublasSgemm(handle, CUBLAS_OP_N, CUBLAS_OP_N, n, m, k,
                                     &alpha, db, n, da, k, &beta, dc, n));
            }
            CUDA(cudaGetLastError());
            CUDA(cudaEventRecord(end));
            CUDA(cudaEventSynchronize(end));
            if (run >= 0) CUDA(cudaEventElapsedTime(&samples[run], begin, end));
            CUDA(cudaMemcpy(got.data(), dc, got.size() * sizeof(float), cudaMemcpyDeviceToHost));
            for (size_t i = 0; i < got.size(); ++i)
                if (got[i] != expected[i]) {
                    std::fprintf(stderr, "%s index %zu: %.8g != %.8g\n", names[version], i, got[i], expected[i]);
                    std::exit(EXIT_FAILURE);
                }
        }
        std::sort(samples.begin(), samples.end());
        double work = 2.0 * m * n * k;
        std::printf("PASS M=%d N=%d K=%d %-22s %.4f ms %.2f GFLOP/s\n",
                    m, n, k, names[version], samples[3], work / (samples[3] * 1e6));
    }
    CUDA(cudaEventDestroy(begin));
    CUDA(cudaEventDestroy(end));
    CUDA(cudaFree(da));
    CUDA(cudaFree(db));
    CUDA(cudaFree(dc));
}

int main() {
    cublasHandle_t handle;
    checkBlas(cublasCreate(&handle));
    checkBlas(cublasSetMathMode(handle, CUBLAS_PEDANTIC_MATH));
    compare(handle, 128, 256, 192);
    compare(handle, 259, 269, 263);
    checkBlas(cublasDestroy(handle));
}
