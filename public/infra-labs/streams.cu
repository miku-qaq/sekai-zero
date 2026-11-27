// Compare serial and event-connected H2D -> compute -> D2H stages on identical chunks.
#include <cuda_runtime.h>
#include <algorithm>
#include <array>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <limits>

#define CUDA(expr) do { cudaError_t e = (expr); if (e != cudaSuccess) { \
    std::fprintf(stderr, "%s:%d %s: %s\n", __FILE__, __LINE__, #expr, cudaGetErrorString(e)); \
    std::exit(EXIT_FAILURE); } } while (false)

__global__ void transform(float* data, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) data[i] = 2.0f * data[i] + 1.0f;
}

int main() {
    constexpr int chunk = 1 << 18;
    constexpr int n = 12 * chunk + 37;
    // Three slots allow all three stages to have distinct chunks in flight.
    constexpr int slots = 3;
    cudaStream_t upload, compute, download;
    CUDA(cudaStreamCreateWithFlags(&upload, cudaStreamNonBlocking));
    CUDA(cudaStreamCreateWithFlags(&compute, cudaStreamNonBlocking));
    CUDA(cudaStreamCreateWithFlags(&download, cudaStreamNonBlocking));
    float *input, *output, *device[slots];
    CUDA(cudaMallocHost(&input, sizeof(float) * n));
    CUDA(cudaMallocHost(&output, sizeof(float) * n));
    cudaEvent_t loaded[slots], transformed[slots], finished[slots];
    for (int s = 0; s < slots; ++s) {
        CUDA(cudaMalloc(&device[s], sizeof(float) * chunk));
        CUDA(cudaEventCreateWithFlags(&loaded[s], cudaEventDisableTiming));
        CUDA(cudaEventCreateWithFlags(&transformed[s], cudaEventDisableTiming));
        CUDA(cudaEventCreateWithFlags(&finished[s], cudaEventDisableTiming));
    }
    for (int i = 0; i < n; ++i) input[i] = float(i);
    for (bool pipeline : {false, true}) {
        std::array<double, 7> samples;
        for (int run = -1; run < int(samples.size()); ++run) {
            std::fill(output, output + n, std::numeric_limits<float>::quiet_NaN());
            auto start = std::chrono::steady_clock::now();
            auto exec = pipeline ? compute : upload;
            auto copyBack = pipeline ? download : upload;
            for (int offset = 0, batch = 0; offset < n; offset += chunk, ++batch) {
                const int slot = batch % slots;
                const int count = std::min(chunk, n - offset);
                const size_t bytes = size_t(count) * sizeof(float);
                if (pipeline && batch >= slots)
                    CUDA(cudaStreamWaitEvent(upload, finished[slot], 0));
                CUDA(cudaMemcpyAsync(device[slot], input + offset, bytes, cudaMemcpyHostToDevice, upload));
                if (pipeline) {
                    CUDA(cudaEventRecord(loaded[slot], upload));
                    CUDA(cudaStreamWaitEvent(exec, loaded[slot], 0));
                }
                transform<<<(count + 255) / 256, 256, 0, exec>>>(device[slot], count);
                CUDA(cudaGetLastError());
                if (pipeline) {
                    CUDA(cudaEventRecord(transformed[slot], exec));
                    CUDA(cudaStreamWaitEvent(copyBack, transformed[slot], 0));
                }
                CUDA(cudaMemcpyAsync(output + offset, device[slot], bytes, cudaMemcpyDeviceToHost, copyBack));
                if (pipeline) CUDA(cudaEventRecord(finished[slot], copyBack));
            }
            CUDA(cudaStreamSynchronize(copyBack)); // all work reaches this stream
            const auto stop = std::chrono::steady_clock::now();
            if (run >= 0) samples[run] = std::chrono::duration<double, std::milli>(stop - start).count();
            for (int i = 0; i < n; ++i)
                if (output[i] != 2.0f * input[i] + 1.0f) {
                    std::fprintf(stderr, "incorrect output at %d\n", i);
                    return EXIT_FAILURE;
                }
        }
        std::sort(samples.begin(), samples.end());
        std::printf("PASS %s, wall median %.4f ms, range %.4f..%.4f ms\n",
                    pipeline ? "three streams" : "one stream", samples[3], samples.front(), samples.back());
    }
    for (int s = 0; s < slots; ++s) {
        CUDA(cudaEventDestroy(finished[s]));
        CUDA(cudaEventDestroy(transformed[s]));
        CUDA(cudaEventDestroy(loaded[s]));
        CUDA(cudaFree(device[s]));
    }
    CUDA(cudaStreamDestroy(download));
    CUDA(cudaStreamDestroy(compute));
    CUDA(cudaStreamDestroy(upload));
    CUDA(cudaFreeHost(output));
    CUDA(cudaFreeHost(input));
}
