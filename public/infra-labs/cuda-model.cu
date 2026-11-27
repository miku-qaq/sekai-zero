// Bounds and timing are checked separately so a correct non-multiple matters.
#include <cuda_runtime.h>
#include <cstddef>
#include <cstdio>
#include <cstdlib>
#include <vector>

void check(cudaError_t status, const char* operation) {
  if (status == cudaSuccess) return;
  std::fprintf(stderr, "%s: %s\n", operation, cudaGetErrorString(status));
  std::exit(EXIT_FAILURE);
}

__global__ void add(const float* a, const float* b, float* c, std::size_t n) {
  std::size_t i = std::size_t(blockIdx.x) * blockDim.x + threadIdx.x;
  if (i < n) c[i] = a[i] + b[i];
}

void run(std::size_t n) {
  constexpr int threads = 128;
  constexpr int repetitions = 50;
  int blocks = static_cast<int>((n + threads - 1) / threads);
  const std::size_t bytes = n * sizeof(float);
  std::vector<float> a(n), b(n), result(n);
  for (std::size_t i = 0; i < n; ++i) {
    a[i] = float(i % 31);
    b[i] = float(i % 17) + 1.0f;
  }
  float *da = nullptr, *db = nullptr, *dc = nullptr;
  check(cudaMalloc(&da, bytes), "allocate a");
  check(cudaMalloc(&db, bytes), "allocate b");
  check(cudaMalloc(&dc, bytes), "allocate c");
  check(cudaMemcpy(da, a.data(), bytes, cudaMemcpyHostToDevice), "copy a");
  check(cudaMemcpy(db, b.data(), bytes, cudaMemcpyHostToDevice), "copy b");
  check(cudaMemset(dc, 0, bytes), "clear c");
  add<<<blocks, threads>>>(da, db, dc, n);
  check(cudaGetLastError(), "warm-up launch");
  check(cudaDeviceSynchronize(), "warm-up completion");

  cudaEvent_t begin, end;
  check(cudaEventCreate(&begin), "create begin");
  check(cudaEventCreate(&end), "create end");
  check(cudaEventRecord(begin), "record begin");
  for (int i = 0; i < repetitions; ++i) {
    add<<<blocks, threads>>>(da, db, dc, n);
    check(cudaGetLastError(), "launch add");
  }
  check(cudaEventRecord(end), "record end");
  check(cudaEventSynchronize(end), "wait for timed launches");
  float elapsed_ms = 0;
  check(cudaEventElapsedTime(&elapsed_ms, begin, end), "read time");
  check(cudaMemcpy(result.data(), dc, bytes, cudaMemcpyDeviceToHost), "copy c");
  for (std::size_t i = 0; i < n; ++i) {
    if (result[i] != a[i] + b[i]) {
      std::fprintf(stderr, "mismatch at %zu\n", i);
      std::exit(EXIT_FAILURE);
    }
  }
  std::printf("PASS n=%zu blocks=%d mean stream interval=%.5f ms/launch\n",
              n, blocks, elapsed_ms / repetitions);
  check(cudaEventDestroy(begin), "destroy begin");
  check(cudaEventDestroy(end), "destroy end");
  check(cudaFree(da), "free a");
  check(cudaFree(db), "free b");
  check(cudaFree(dc), "free c");
}

int main() {
  for (std::size_t n : {1u, 128u, 129u, 1003u, 1048579u}) run(n);
}
