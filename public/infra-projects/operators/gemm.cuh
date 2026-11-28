// Row-major FP32. Each version has the same C = A B contract.
#pragma once
#include <cuda_runtime.h>
#include <cstdint>

namespace lab {
constexpr int T = 16;

template<bool contiguous>
__global__ void dot(const float* a,const float* b,float* c,int m,int n,int k) {
    int r = blockIdx.y*T + (contiguous ? threadIdx.y : threadIdx.x);
    int s = blockIdx.x*T + (contiguous ? threadIdx.x : threadIdx.y);
    if (r>=m || s>=n) return;
    float sum=0;
    for(int q=0;q<k;++q) sum=fmaf(a[r*k+q],b[q*n+s],sum);
    c[r*n+s]=sum;
}

__global__ void tiled(const float* a,const float* b,float* c,int m,int n,int k) {
    __shared__ float left[T][T], right[T][T];
    int x=threadIdx.x,y=threadIdx.y,r=blockIdx.y*T+y,s=blockIdx.x*T+x;
    float sum=0;
    for (int start=0;start<k;start+=T) {
        left[y][x] = r<m && start+x<k ? a[r*k+start+x] : 0;
        right[y][x] = start+y<k && s<n ? b[(start+y)*n+s] : 0;
        __syncthreads();
        for(int q=0;q<T;++q) sum=fmaf(left[y][q],right[q][x],sum);
        __syncthreads();
    }
    if(r<m && s<n) c[r*n+s]=sum;
}

template<bool vectorized>
__device__ float4 load_four(const float* ptr,int row,int col,int rows,int cols) {
    if(row>=rows || col>=cols) return make_float4(0,0,0,0);
    const float* base=ptr+row*cols+col;
    if(vectorized && cols-col>=4 && reinterpret_cast<uintptr_t>(base)%16==0)
        return *reinterpret_cast<const float4*>(base);
    return make_float4(base[0],col+1<cols?base[1]:0,col+2<cols?base[2]:0,col+3<cols?base[3]:0);
}

__device__ void put_four(float* p, float4 v) {
    p[0]=v.x; p[1]=v.y; p[2]=v.z; p[3]=v.w;
}

template<bool vectorized,bool pipelined>
__global__ void micro_tile(const float* a,const float* b,float* c,int m,int n,int k) {
    constexpr int stages=pipelined?2:1;
    __shared__ float left[stages][T][T], right[stages][T][T];
    int lane=threadIdx.y*8+threadIdx.x;
    int row=lane/4, col=4*(lane%4);
    int r0=blockIdx.y*T,s0=blockIdx.x*T;
    int y=2*threadIdx.y, x=2*threadIdx.x;
    float acc[2][2]={{0,0},{0,0}};
    int stage=0;
    if (pipelined && k>0) {
        put_four(&left[0][row][col],load_four<vectorized>(a,r0+row,col,m,k));
        put_four(&right[0][row][col],load_four<vectorized>(b,row,s0+col,k,n));
        __syncthreads();
    }
    for(int start=0; start<k; start+=T){
        float4 next_l{}, next_r{};
        if (!pipelined) {
            put_four(&left[0][row][col],load_four<vectorized>(a,r0+row,start+col,m,k));
            put_four(&right[0][row][col],load_four<vectorized>(b,start+row,s0+col,k,n));
            __syncthreads();
        } else if (start+T<k) {
            next_l=load_four<vectorized>(a,r0+row,start+T+col,m,k);
            next_r=load_four<vectorized>(b,start+T+row,s0+col,k,n);
        }
        for(int q=0;q<T;++q)
            for(int i=0;i<2;++i)
                for(int j=0;j<2;++j)
                    acc[i][j]=fmaf(left[stage][y+i][q],right[stage][q][x+j],acc[i][j]);
        if (pipelined && start+T<k){
            stage=1-stage;
            put_four(&left[stage][row][col],next_l);
            put_four(&right[stage][row][col],next_r);
        }
        __syncthreads();
    }
    for(int i=0;i<2;++i)
        for(int j=0;j<2;++j)
            if(r0+y+i<m && s0+x+j<n) c[(r0+y+i)*n+s0+x+j]=acc[i][j];
}

enum class Gemm { strided, contiguous, shared, registers, vector, pipeline };
inline void multiply(Gemm method,const float* a,const float* b,float* c,int m,int n,int k,cudaStream_t stream=0){
    if(m==0 || n==0) return;
    dim3 grid((n+T-1)/T,(m+T-1)/T);
    dim3 full(T,T), micro(8,8);
    switch(method) {
        case Gemm::strided: dot<false><<<grid,full,0,stream>>>(a,b,c,m,n,k); break;
        case Gemm::contiguous: dot<true><<<grid,full,0,stream>>>(a,b,c,m,n,k); break;
        case Gemm::shared: tiled<<<grid,full,0,stream>>>(a,b,c,m,n,k); break;
        case Gemm::registers: micro_tile<false,false><<<grid,micro,0,stream>>>(a,b,c,m,n,k); break;
        case Gemm::vector: micro_tile<true,false><<<grid,micro,0,stream>>>(a,b,c,m,n,k); break;
        case Gemm::pipeline: micro_tile<true,true><<<grid,micro,0,stream>>>(a,b,c,m,n,k); break;
    }
}
} // namespace lab
