// Compile for a Tensor Core device: nvcc -O3 -std=c++17 -arch=sm_70 wmma.cu -o wmma
#include "device.cuh"
#include "reference.hpp"
#include <cuda_fp16.h>
#include <mma.h>
#include <iostream>

__global__ void single_tile(const half* a,const half* b,float* c){
    using namespace nvcuda;
    wmma::fragment<wmma::matrix_a,16,16,16,half,wmma::row_major> af;
    wmma::fragment<wmma::matrix_b,16,16,16,half,wmma::row_major> bf;
    wmma::fragment<wmma::accumulator,16,16,16,float> cf;
    wmma::fill_fragment(cf,0.0f);
    wmma::load_matrix_sync(af,a,16); wmma::load_matrix_sync(bf,b,16);
    wmma::mma_sync(cf,af,bf,cf);
    wmma::store_matrix_sync(c,cf,16,wmma::mem_row_major);
}

int main(){
    cudaDeviceProp prop{};LAB_CUDA(cudaGetDeviceProperties(&prop,0));
    if(prop.major<7){std::cout<<"SKIP: requires SM70+ and a matching binary\n";return 77;}
    auto a=reference::pattern(256),b=reference::pattern(256,4);
    std::vector<half> ah(256),bh(256);reference::Values c(256);
    for(int i=0;i<256;++i){ah[i]=__float2half(a[i]);bh[i]=__float2half(b[i]);}
    lab::Buffer<half> da(256),db(256);lab::Buffer<float> dc(256);
    LAB_CUDA(cudaMemcpy(da.data,ah.data(),512,cudaMemcpyHostToDevice));
    LAB_CUDA(cudaMemcpy(db.data,bh.data(),512,cudaMemcpyHostToDevice));
    single_tile<<<1,32>>>(da.data,db.data,dc.data);LAB_CUDA(cudaGetLastError());
    LAB_CUDA(cudaMemcpy(c.data(),dc.data,1024,cudaMemcpyDeviceToHost));
    reference::compare(c,reference::multiply(a,b,16,16,16));
    std::cout<<"PASS FP16 inputs, FP32 accumulate, 16 x 16 x 16\n";
}
