// Build with the CUDA runtime and NCCL 2.x. One process controls two GPUs.
// Every byte in each sum is checked outside the timed section.
#include <cuda_runtime.h>
#include <cuda_profiler_api.h>
#include <nccl.h>
#include <algorithm>
#include <array>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <stdexcept>
#include <string>
#include <vector>

static void check(cudaError_t value) {
    if (value != cudaSuccess) throw std::runtime_error(cudaGetErrorString(value));
}
static void check(ncclResult_t value) {
    if (value != ncclSuccess) throw std::runtime_error(ncclGetErrorString(value));
}

class Pair {
 public:
    static constexpr int ranks = 2;
    ncclComm_t comm[ranks];
    cudaStream_t streams[ranks];
    float* send[ranks];
    float* recv[ranks];

    explicit Pair(size_t capacity) {
        int devices[ranks] = {0, 1};
        check(ncclCommInitAll(comm, ranks, devices));
        for (int rank = 0; rank < ranks; ++rank) {
            check(cudaSetDevice(rank));
            check(cudaStreamCreateWithFlags(&streams[rank], cudaStreamNonBlocking));
            check(cudaMalloc(&send[rank], capacity * sizeof(float)));
            check(cudaMalloc(&recv[rank], capacity * sizeof(float)));
            // A rank-specific value at every position makes a local copy insufficient.
            std::vector<float> input(capacity);
            for (size_t i = 0; i < capacity; ++i) input[i] = float(rank + 1 + i % 13);
            check(cudaMemcpy(send[rank], input.data(), capacity * sizeof(float), cudaMemcpyHostToDevice));
        }
    }
    void run(size_t elements, int buckets) {
        if (elements % buckets != 0) throw std::runtime_error("bucket alignment");
        const size_t chunk = elements / buckets;
        for (int part = 0; part < buckets; ++part) {
            check(ncclGroupStart());
            for (int rank = 0; rank < ranks; ++rank) {
                check(cudaSetDevice(rank));
                const size_t pos = part * chunk;
                check(ncclAllReduce(send[rank] + pos, recv[rank] + pos, chunk, ncclFloat,
                                    ncclSum, comm[rank], streams[rank]));
            }
            check(ncclGroupEnd());
        }
    }
    void sync() {
        for (int rank = 0; rank < ranks; ++rank) {
            check(cudaSetDevice(rank));
            check(cudaStreamSynchronize(streams[rank]));
        }
    }
    void verify(size_t elements) {
        std::vector<float> output(elements);
        for (int rank = 0; rank < ranks; ++rank) {
            check(cudaSetDevice(rank));
            check(cudaMemcpy(output.data(), recv[rank], elements * sizeof(float), cudaMemcpyDeviceToHost));
            for (size_t i = 0; i < elements; ++i) {
                if (output[i] != float(3 + 2 * (i % 13))) throw std::runtime_error("wrong reduced element");
            }
        }
    }
    ~Pair() {
        for (int rank = 0; rank < ranks; ++rank) {
            cudaSetDevice(rank); ncclCommDestroy(comm[rank]); cudaFree(send[rank]);
            cudaFree(recv[rank]); cudaStreamDestroy(streams[rank]);
        }
    }
};

int main(int argc, char** argv) {
    try {
        const bool profile = argc == 2 && std::string(argv[1]) == "--trace";
        if (argc != 1 && !profile) throw std::runtime_error("usage: nccl-buckets [--trace]");
        int visible, driver, runtime, nccl, peer01, peer10;
        check(cudaGetDeviceCount(&visible));
        if (visible != 2) throw std::runtime_error("select exactly two devices with CUDA_VISIBLE_DEVICES");
        check(cudaDriverGetVersion(&driver)); check(cudaRuntimeGetVersion(&runtime));
        check(ncclGetVersion(&nccl));
        check(cudaDeviceCanAccessPeer(&peer01, 0, 1)); check(cudaDeviceCanAccessPeer(&peer10, 1, 0));
        cudaDeviceProp props[2];
        for (int rank = 0; rank < 2; ++rank) check(cudaGetDeviceProperties(&props[rank], rank));
        const std::array<size_t, 3> sizes = {64 * 1024, 1024 * 1024, 16 * 1024 * 1024};
        const std::array<int, 3> buckets = {1, 4, 16};
        constexpr int warmup = 3, rounds = 9, iterations = 5;
        Pair pair(sizes.back() / sizeof(float));
        if (profile) {
            const size_t elements = 1024 * 1024 / sizeof(float);
            for (int i = 0; i < 3; ++i) pair.run(elements, 4);
            pair.sync();
            for (int rank = 0; rank < 2; ++rank) {check(cudaSetDevice(rank)); check(cudaProfilerStart());}
            pair.run(elements, 4); pair.sync();
            for (int rank = 0; rank < 2; ++rank) {check(cudaSetDevice(rank)); check(cudaProfilerStop());}
            pair.verify(elements);
            return 0;
        }
        std::printf("{\"environment\":{\"devices\":[\"%s\",\"%s\"],\"driver_api\":%d,"
                    "\"runtime_api\":%d,\"nccl_version\":%d,\"peer_access\":[%d,%d]},",
                    props[0].name, props[1].name, driver, runtime, nccl, peer01, peer10);
        std::printf("\"timing\":{\"warmup_per_variant\":%d,\"samples_per_variant\":%d,"
                    "\"iterations_per_sample\":%d,\"clock\":\"host steady_clock, both streams synchronized\","
                    "\"order\":\"cyclic bucket-count rotation across rounds\"},\"cases\":[", warmup, rounds, iterations);
        bool first = true;
        for (size_t bytes : sizes) {
            const size_t elements = bytes / sizeof(float);
            std::array<std::vector<double>, 3> samples;
            for (int bucket : buckets) {
                for (int i = 0; i < warmup; ++i) pair.run(elements, bucket);
                pair.sync(); pair.verify(elements);
            }
            for (int turn = 0; turn < rounds; ++turn) {
                for (int offset = 0; offset < 3; ++offset) {
                    const int variant = (turn + offset) % 3;
                    pair.sync();
                    auto start = std::chrono::steady_clock::now();
                    for (int it = 0; it < iterations; ++it) pair.run(elements, buckets[variant]);
                    pair.sync();
                    auto stop = std::chrono::steady_clock::now();
                    samples[variant].push_back(std::chrono::duration<double,std::milli>(stop-start).count() / iterations);
                }
            }
            for (size_t k = 0; k < buckets.size(); ++k) {
                // Poison the full buffer so a skipped subrange cannot reuse a prior correct result.
                for (int rank = 0; rank < 2; ++rank) {
                    check(cudaSetDevice(rank));
                    check(cudaMemsetAsync(pair.recv[rank], 0, bytes, pair.streams[rank]));
                }
                pair.run(elements, buckets[k]); pair.sync(); pair.verify(elements);
                if (!first) std::putchar(',');
                first = false;
                std::printf("{\"bytes_per_rank\":%zu,\"dtype\":\"float32\",\"buckets\":%d,"
                            "\"checked_elements_per_rank\":%zu,\"samples_ms\":[", bytes, buckets[k], elements);
                for (size_t i = 0; i < samples[k].size(); ++i) {
                    if (i) std::putchar(',');
                    std::printf("%.8f", samples[k][i]);
                }
                std::printf("]}");
            }
        }
        std::printf("]}\n");
    } catch (const std::exception& ex) {
        std::fprintf(stderr, "benchmark failed: %s\n", ex.what());
        return 1;
    }
}
