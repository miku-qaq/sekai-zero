// Compare the kind of a CUDA allocation with the processor permitted to access it.
#include <cuda_runtime.h>
#include <cstdio>
#include <cstdlib>

void check(cudaError_t status, const char* operation) {
  if (status == cudaSuccess) return;
  std::fprintf(stderr, "%s: %s\n", operation, cudaGetErrorString(status));
  std::exit(EXIT_FAILURE);
}

void verify_kind(const char* label, const void* pointer, cudaMemoryType expected) {
  cudaPointerAttributes attr{};
  check(cudaPointerGetAttributes(&attr, pointer), "query allocation");
  std::printf("%s address=%p kind=%d\n", label, pointer, int(attr.type));
  if (attr.type != expected) std::exit(EXIT_FAILURE);
}

__global__ void increment(int* data) { data[0] += 1; }

int main() {
  int device = 0;
  cudaDeviceProp prop{};
  check(cudaGetDevice(&device), "get device");
  check(cudaGetDeviceProperties(&prop, device), "get device properties");
  std::printf("%s | UVA=%d | managedMemory=%d\n", prop.name,
              prop.unifiedAddressing, prop.managedMemory);
  if (!prop.unifiedAddressing) {
    std::fprintf(stderr, "This experiment requires unified virtual addressing.\n");
    return EXIT_FAILURE;
  }

  // Use the void** interface directly, then give the address its element type.
  void* allocation = nullptr;
  check(cudaMalloc(&allocation, sizeof(int)), "allocate device int");
  int* d = static_cast<int*>(allocation);
  std::printf("host slot &allocation=%p\n", static_cast<void*>(&allocation));
  verify_kind("cudaMalloc", d, cudaMemoryTypeDevice);

  int* staging = nullptr;
  check(cudaMallocHost(&staging, sizeof(int)), "allocate pinned host int");
  verify_kind("cudaMallocHost", staging, cudaMemoryTypeHost);
  *staging = 41;
  check(cudaMemcpy(d, staging, sizeof(int), cudaMemcpyHostToDevice), "H2D");
  increment<<<1, 1>>>(d);
  check(cudaGetLastError(), "launch increment");
  check(cudaMemcpy(staging, d, sizeof(int), cudaMemcpyDeviceToHost), "D2H");
  if (*staging != 42) return EXIT_FAILURE;
  check(cudaFree(d), "free device int");
  check(cudaFreeHost(staging), "free pinned int");

  if (prop.managedMemory) {
    int* shared = nullptr;
    check(cudaMallocManaged(&shared, sizeof(int)), "allocate managed int");
    verify_kind("cudaMallocManaged", shared, cudaMemoryTypeManaged);
    *shared = 41;
    increment<<<1, 1>>>(shared);
    check(cudaGetLastError(), "launch managed increment");
    check(cudaDeviceSynchronize(), "wait before host reads managed int");
    if (*shared != 42) return EXIT_FAILURE;
    check(cudaFree(shared), "free managed int");
  } else {
    std::puts("Managed allocation skipped: unsupported on this device.");
  }
  std::puts("PASS");
}
