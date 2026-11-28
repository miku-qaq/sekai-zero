// Compare a hierarchical inclusive scan and a banked local histogram against CPU counts.
#include "device.cuh"
#include <array>
#include <iostream>
#include <numeric>
#include <vector>

constexpr int B=128;
__global__ void scan_block(const int* in,int* out,int* totals,int n){
    __shared__ int bank[2][B];
    int lane=threadIdx.x,i=blockIdx.x*B+lane;
    bank[0][lane]=i<n?in[i]:0;
    __syncthreads();
    int stage=0;
    for(int step=1;step<B;step*=2){
        int val=bank[stage][lane];
        if(lane>=step) val+=bank[stage][lane-step];
        stage^=1; bank[stage][lane]=val;
        __syncthreads();
    }
    if(i<n) out[i]=bank[stage][lane];
    if(lane==B-1 && totals) totals[blockIdx.x]=bank[stage][lane];
}
__global__ void offset(int* out,const int* sums,int n){
    int i=blockIdx.x*blockDim.x+threadIdx.x;
    if(i<n && blockIdx.x>0) out[i]+=sums[blockIdx.x-1];
}
__global__ void histogram(const int* in,int* counts,int n){
    __shared__ int local[8];
    if(threadIdx.x<8) local[threadIdx.x]=0;
    __syncthreads();
    int i=blockIdx.x*blockDim.x+threadIdx.x;
    if(i<n) atomicAdd(&local[in[i]],1);
    __syncthreads();
    if(threadIdx.x<8) atomicAdd(&counts[threadIdx.x],local[threadIdx.x]);
}
int main(){
    for(int n:{1,127,128,129,259}) {
        std::vector<int> input(n),oracle(n),got(n);
        for(int i=0;i<n;++i) input[i]=(i*i+3*i+2)%8;
        std::partial_sum(input.begin(),input.end(),oracle.begin());
        int blocks=(n+B-1)/B; // Two scan levels cover n <= B*B.
        lab::Buffer<int> d(n),out(n),totals(blocks),prefix(blocks),counts(8);
        LAB_CUDA(cudaMemcpy(d.data,input.data(),n*sizeof(int),cudaMemcpyHostToDevice));
        scan_block<<<blocks,B>>>(d.data,out.data,totals.data,n); LAB_CUDA(cudaGetLastError());
        scan_block<<<1,B>>>(totals.data,prefix.data,nullptr,blocks); LAB_CUDA(cudaGetLastError());
        offset<<<blocks,B>>>(out.data,prefix.data,n); LAB_CUDA(cudaGetLastError());
        LAB_CUDA(cudaMemcpy(got.data(),out.data,n*sizeof(int),cudaMemcpyDeviceToHost));
        if(got!=oracle) return 1;
        std::array<int,8> expected{}, bins{};
        for(int x:input) ++expected[x];
        LAB_CUDA(cudaMemset(counts.data,0,8*sizeof(int)));
        histogram<<<blocks,B>>>(d.data,counts.data,n); LAB_CUDA(cudaGetLastError());
        LAB_CUDA(cudaMemcpy(bins.data(),counts.data,8*sizeof(int),cudaMemcpyDeviceToHost));
        if(bins!=expected) return 1;
        std::cout<<"PASS scan and histogram n="<<n<<" last="<<got.back()<<"\n";
    }
}
