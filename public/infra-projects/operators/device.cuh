#pragma once
#include <cuda_runtime.h>
#include <stdexcept>
#include <string>

namespace lab {
inline void checked(cudaError_t error,const char* operation) {
    if(error!=cudaSuccess) throw std::runtime_error(std::string(operation)+": "+cudaGetErrorString(error));
}
#define LAB_CUDA(call) ::lab::checked((call),#call)
template<class T> class Buffer {
public:
    T* data=nullptr;
    explicit Buffer(size_t count) {
        if(count) LAB_CUDA(cudaMalloc(&data,count*sizeof(T)));
    }
    ~Buffer(){ if(data) cudaFree(data); }
    Buffer(const Buffer&)=delete;
    Buffer& operator=(const Buffer&)=delete;
};
} // namespace lab
