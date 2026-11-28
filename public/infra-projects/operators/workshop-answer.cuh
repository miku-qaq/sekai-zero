#pragma once
#include <cuda_runtime.h>

namespace student {
constexpr int tile = 16;

// Both dot kernels call owner. Give each active thread exactly one output.
__host__ __device__ inline void owner(bool contiguous, int bx, int by, int tx, int ty,
                                      int& row, int& col) {
    row = col = -1;
    // TODO 1: move to the block origin, then add local row and column.
    // BEGIN learner
    row = by * tile + (contiguous ? ty : tx);
    col = bx * tile + (contiguous ? tx : ty);
    // END learner
}

template<bool contiguous>
__global__ void dot(const float* a, const float* b, float* c, int m, int n, int k) {
    int row, col;
    owner(contiguous, blockIdx.x, blockIdx.y, threadIdx.x, threadIdx.y, row, col);
    if (row < 0 || col < 0 || row >= m || col >= n) return;
    // TODO 2: reduce along K, then write one C element (also when K=0).
    // BEGIN learner
    float sum = 0;
    for (int q = 0; q < k; ++q)
        sum = fmaf(a[row * k + q], b[q * n + col], sum);
    c[row * n + col] = sum;
    // END learner
}

__global__ void shared(const float* a, const float* b, float* c, int m, int n, int k) {
    __shared__ float left[tile][tile], right[tile][tile];
    int tx = threadIdx.x, ty = threadIdx.y;
    int row = blockIdx.y * tile + ty, col = blockIdx.x * tile + tx;
    // TODO 3: load A and B separately with zero-fill, rendezvous, accumulate,
    // rendezvous before reusing shared storage, write only legal coordinates.
    // BEGIN learner
    float sum = 0;
    for (int start = 0; start < k; start += tile) {
        left[ty][tx] = row < m && start + tx < k ? a[row * k + start + tx] : 0;
        right[ty][tx] = start + ty < k && col < n ? b[(start + ty) * n + col] : 0;
        __syncthreads();
        for (int q = 0; q < tile; ++q)
            sum = fmaf(left[ty][q], right[q][tx], sum);
        __syncthreads();
    }
    if (row < m && col < n) c[row * n + col] = sum;
    // END learner
}

__global__ void registers(const float* a, const float* b, float* c, int m, int n, int k) {
    __shared__ float left[tile][tile], right[tile][tile];
    int tx = threadIdx.x, ty = threadIdx.y;
    int row0 = blockIdx.y * tile, col0 = blockIdx.x * tile;
    // TODO 4: 8x8 threads still own a 16x16 tile. Cooperatively load all
    // 256 slots of each input tile; accumulate an adjacent 2x2 per thread.
    // BEGIN learner
    float acc[2][2] = {};
    for (int start = 0; start < k; start += tile) {
        // Each thread fills one slot in each 8x8 quadrant of A and B.
        for (int y = ty; y < tile; y += 8) {
            for (int x = tx; x < tile; x += 8) {
                int ar = row0 + y, aq = start + x, bq = start + y, bc = col0 + x;
                left[y][x] = ar < m && aq < k ? a[ar * k + aq] : 0;
                right[y][x] = bq < k && bc < n ? b[bq * n + bc] : 0;
            }
        }
        __syncthreads();
        for (int q = 0; q < tile; ++q) {
            for (int i = 0; i < 2; ++i) {
                for (int j = 0; j < 2; ++j) {
                    acc[i][j] = fmaf(left[2 * ty + i][q], right[q][2 * tx + j], acc[i][j]);
                }
            }
        }
        __syncthreads();
    }
    for (int i = 0; i < 2; ++i) {
        for (int j = 0; j < 2; ++j) {
            int row = row0 + 2 * ty + i, col = col0 + 2 * tx + j;
            if (row < m && col < n) c[row * n + col] = acc[i][j];
        }
    }
    // END learner
}
} // namespace student
