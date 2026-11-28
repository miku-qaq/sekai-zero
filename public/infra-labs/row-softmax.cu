// Stable FP32 row softmax for finite, row-major input. All test shapes fit int32.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <limits>
#include <stdexcept>
#include <string>
#include <vector>

#ifndef ROW_SOFTMAX_CPU_ONLY
#include <cuda_runtime.h>
#include <math_constants.h>
#endif

constexpr int threads = 128;
static_assert(threads > 0 && (threads & (threads - 1)) == 0, "tree requires a power of two");
using Matrix = std::vector<float>;

// Independent FP64 reference, with the denominator accumulated serially.
std::vector<double> reference(const Matrix& input, int rows, int width) {
    std::vector<double> result(input.size());
    if (width == 0) return result;
    for (int r = 0; r < rows; ++r) {
        const float* row = input.data() + r * width;
        double maximum = *std::max_element(row, row + width);
        double denominator = 0.0;
        for (int col = 0; col < width; ++col) {
            double value = std::exp(static_cast<double>(row[col]) - maximum);
            result[r * width + col] = value;
            denominator += value;
        }
        for (int col = 0; col < width; ++col) result[r * width + col] /= denominator;
    }
    return result;
}

template<class Combine>
float host_tree(std::array<float, threads>& partial, Combine combine) {
    for (int stride = threads / 2; stride > 0; stride /= 2)
        for (int lane = 0; lane < stride; ++lane)
            partial[lane] = combine(partial[lane], partial[lane + stride]);
    return partial[0];
}

Matrix host_block_model(const Matrix& input, int rows, int width) {
    Matrix result(input.size());
    if (width == 0) return result;
    for (int r = 0; r < rows; ++r) {
        const float* row = input.data() + r * width;
        std::array<float, threads> partial;
        partial.fill(-std::numeric_limits<float>::infinity());
        for (int t = 0; t < threads; ++t)
            for (int col = t; col < width; col += threads)
                partial[t] = std::max(partial[t], row[col]);
        float maximum = host_tree(partial, [](float a, float b) { return std::max(a, b); });
        partial.fill(0.0f);
        for (int t = 0; t < threads; ++t)
            for (int col = t; col < width; col += threads)
                partial[t] += std::exp(row[col] - maximum);
        float denominator = host_tree(partial, [](float a, float b) { return a + b; });
        for (int col = 0; col < width; ++col)
            result[r * width + col] = std::exp(row[col] - maximum) / denominator;
    }
    return result;
}

void verify(const Matrix& result, const std::vector<double>& expected, int rows, int width) {
    if (result.size() != expected.size()) throw std::runtime_error("shape mismatch");
    for (int r = 0; width > 0 && r < rows; ++r) {
        double sum = 0;
        for (int c = 0; c < width; ++c) {
            const int i = r * width + c;
            const double value = result[i];
            if (!std::isfinite(value) || value < 0 || value > 1 ||
                std::abs(value - expected[i]) > 1e-7 + 3e-5 * expected[i])
                throw std::runtime_error("probability mismatch at row " + std::to_string(r) +
                                         " column " + std::to_string(c));
            sum += value;
        }
        if (std::abs(sum - 1.0) > 3e-5) throw std::runtime_error("row does not sum to one");
    }
}

#ifndef ROW_SOFTMAX_CPU_ONLY
// Baseline: one thread owns one row and makes three sequential passes.
__global__ void serial_rows(const float* input, float* output, int rows, int width) {
    const int r = blockIdx.x * blockDim.x + threadIdx.x;
    if (r >= rows) return;
    const float* row = input + r * width;
    float maximum = -CUDART_INF_F;
    for (int c = 0; c < width; ++c) maximum = fmaxf(maximum, row[c]);
    float denominator = 0;
    for (int c = 0; c < width; ++c) denominator += expf(row[c] - maximum);
    for (int c = 0; c < width; ++c)
        output[r * width + c] = expf(row[c] - maximum) / denominator;
}

template<bool take_max>
__device__ float block_tree(float local, float* shared) {
    const int t = threadIdx.x;
    shared[t] = local;
    __syncthreads();
    for (int stride = threads / 2; stride > 0; stride /= 2) {
        if (t < stride) {
            const float other = shared[t + stride];
            if constexpr (take_max) shared[t] = fmaxf(shared[t], other);
            else shared[t] += other;
        }
        __syncthreads();
    }
    const float result = shared[0];
    // Every thread must read the result before the same shared array is reused.
    __syncthreads();
    return result;
}

__global__ void block_rows(const float* input, float* output, int width) {
    __shared__ float partial[threads];
    const int r = blockIdx.x, t = threadIdx.x;
    const float* row = input + r * width;
    float local_max = -CUDART_INF_F;
    for (int c = t; c < width; c += threads) local_max = fmaxf(local_max, row[c]);
    float maximum = block_tree<true>(local_max, partial);
    float local_sum = 0;
    for (int c = t; c < width; c += threads) local_sum += expf(row[c] - maximum);
    float denominator = block_tree<false>(local_sum, partial);
    for (int c = t; c < width; c += threads)
        output[r * width + c] = expf(row[c] - maximum) / denominator;
}

void cuda_check(cudaError_t status, const char* what) {
    if (status != cudaSuccess)
        throw std::runtime_error(std::string(what) + ": " + cudaGetErrorString(status));
}

void verify_device(const Matrix& input, int rows, int width, const std::vector<double>& expected) {
    if (rows == 0 || width == 0) return;
    const size_t bytes = input.size() * sizeof(float);
    float *source = nullptr, *destination = nullptr;
    cuda_check(cudaMalloc(&source, bytes), "allocate input");
    try {
        cuda_check(cudaMalloc(&destination, bytes), "allocate output");
        cuda_check(cudaMemcpy(source, input.data(), bytes, cudaMemcpyHostToDevice), "upload");
        Matrix result(input.size());
        for (int version = 0; version < 2; ++version) {
            // Preserve a NaN sentinel wherever a broken kernel forgets to write a lane.
            cuda_check(cudaMemset(destination, 0xff, bytes), "fill output");
            if (version == 0)
                serial_rows<<<(rows + threads - 1) / threads, threads>>>(source, destination, rows, width);
            else
                block_rows<<<rows, threads>>>(source, destination, width);
            cuda_check(cudaGetLastError(), "launch");
            cuda_check(cudaDeviceSynchronize(), "execute");
            cuda_check(cudaMemcpy(result.data(), destination, bytes, cudaMemcpyDeviceToHost), "download");
            verify(result, expected, rows, width);
        }
    } catch (...) {
        if (destination) cudaFree(destination);
        cudaFree(source);
        throw;
    }
    cuda_check(cudaFree(destination), "free output");
    cuda_check(cudaFree(source), "free input");
}
#endif

void run(const Matrix& input, int rows, int width) {
    if (input.size() != static_cast<size_t>(rows) * width)
        throw std::runtime_error("invalid test input shape");
    const auto expected = reference(input, rows, width);
    verify(host_block_model(input, rows, width), expected, rows, width);
#ifndef ROW_SOFTMAX_CPU_ONLY
    verify_device(input, rows, width, expected);
#endif
}

int main() {
    try {
        const float log2 = std::log(2.0f);
        Matrix hand = {0, log2, 0, log2, 0};
        verify(host_block_model(hand, 1, 5), {1./7, 2./7, 1./7, 2./7, 1./7}, 1, 5);
        run(hand, 1, 5);
        run({}, 0, 5);
        run({}, 3, 0);
        for (int width : {1, 3, 127, 128, 129, 257}) {
            Matrix input(3 * width);
            for (int c = 0; c < width; ++c) {
                input[c] = -10000.0f - static_cast<float>((c * 7) % 17);
                input[width + c] = 10000.0f + static_cast<float>((c * 3) % 11);
                input[2 * width + c] = -600.0f;
            }
            run(input, 3, width);
        }
#ifdef ROW_SOFTMAX_CPU_ONLY
        std::puts("PASS row-softmax CPU: FP64 reference, FP32 block tree, 9 shape cases");
#else
        std::puts("PASS row-softmax CUDA: both kernels match CPU on all nonempty cases");
#endif
    } catch (const std::exception& error) {
        std::fprintf(stderr, "FAIL row-softmax: %s\n", error.what());
        return EXIT_FAILURE;
    }
}
