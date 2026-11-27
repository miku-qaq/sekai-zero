// Query one visible GPU and the residency limit of one particular kernel.
#include <cuda_runtime.h>
#include <cstdio>
#include <cstdlib>

void check(cudaError_t status, const char* operation) {
  if (status == cudaSuccess) return;
  std::fprintf(stderr, "%s: %s\n", operation, cudaGetErrorString(status));
  std::exit(EXIT_FAILURE);
}

__global__ void scale(float* data) { data[threadIdx.x] *= 2.0f; }

int main() {
  int device = 0;
  cudaDeviceProp prop{};
  check(cudaGetDevice(&device), "cudaGetDevice");
  check(cudaGetDeviceProperties(&prop, device), "cudaGetDeviceProperties");
  std::printf("%s | CC %d.%d | SM %d | warp %d | L2 %d bytes\n",
              prop.name, prop.major, prop.minor, prop.multiProcessorCount,
              prop.warpSize, prop.l2CacheSize);
  std::printf("threads/SM %d | registers/SM %d | shared/SM %zu bytes\n",
              prop.maxThreadsPerMultiProcessor, prop.regsPerMultiprocessor,
              prop.sharedMemPerMultiprocessor);
  cudaFuncAttributes attributes{};
  check(cudaFuncGetAttributes(&attributes, scale), "cudaFuncGetAttributes");
  std::printf("scale: %d registers/thread | static shared %zu bytes/block\n",
              attributes.numRegs, attributes.sharedSizeBytes);

  const int block_sizes[] = {64, 128, 256};
  for (int threads : block_sizes) {
    if (threads > attributes.maxThreadsPerBlock) continue;
    int blocks = 0;
    check(cudaOccupancyMaxActiveBlocksPerMultiprocessor(&blocks, scale, threads, 0),
          "cudaOccupancyMaxActiveBlocksPerMultiprocessor");
    int warps = blocks * ((threads + prop.warpSize - 1) / prop.warpSize);
    int max_warps = prop.maxThreadsPerMultiProcessor / prop.warpSize;
    if (blocks <= 0 || warps > max_warps) return EXIT_FAILURE;
    std::printf("%d threads/block: up to %d blocks/SM, %d/%d warps/SM\n",
                threads, blocks, warps, max_warps);
  }
}
