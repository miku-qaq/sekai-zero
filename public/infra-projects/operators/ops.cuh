#pragma once
#include "gemm.cuh"
#include <cmath>

namespace lab {
__global__ void add(const float* a,const float* b,float* c,int n){
    int i=blockIdx.x*blockDim.x+threadIdx.x;
    if(i<n) c[i]=a[i]+b[i];
}
// One block processes one row. The caller launches exactly 128 threads.
__global__ void row_sum(const float* a,float* out,int cols){
    __shared__ float parts[128];
    int lane=threadIdx.x, base=blockIdx.x*cols;
    float val=0;
    for(int j=lane;j<cols;j+=128) val+=a[base+j];
    parts[lane]=val; __syncthreads();
    for(int step=64;step;step/=2) {
        if(lane<step) parts[lane]+=parts[lane+step];
        __syncthreads();
    }
    if(lane==0) out[blockIdx.x]=parts[0];
}
// Serial row formulas intentionally expose the reference order of reductions.
enum class RowOp { softmax, layer_norm, rms_norm };
__global__ void row_transform(RowOp method,const float* in,float* out,int rows,int cols){
    int r=blockIdx.x*blockDim.x+threadIdx.x;
    if(r>=rows || cols==0) return;
    const float* p=in+r*cols;
    float* y=out+r*cols;
    float shift=0,den=0;
    if(method==RowOp::softmax) {
        shift=p[0]; for(int j=1;j<cols;++j) shift=fmaxf(shift,p[j]);
        for(int j=0;j<cols;++j){ y[j]=expf(p[j]-shift); den+=y[j]; }
        for(int j=0;j<cols;++j) y[j]/=den;
    } else {
        if(method==RowOp::layer_norm){
            for(int j=0;j<cols;++j) shift+=p[j];
            shift/=cols;
        }
        for(int j=0;j<cols;++j){float x=p[j]-shift; den+=x*x;}
        float inv=rsqrtf(den/cols+1e-5f);
        for(int j=0;j<cols;++j) y[j]=(p[j]-shift)*inv;
    }
}
// Single-head causal attention. One thread owns one output coordinate.
__global__ void attention(const float* q,const float* k,const float* v,float* out,int seq,int d){
    int i=blockIdx.x*blockDim.x+threadIdx.x;
    if(i>=seq*d) return;
    int row=i/d, col=i%d;
    float mx=-INFINITY, mass=0, numerator=0;
    for(int j=0;j<=row;++j) {
        float score=0;
        for(int f=0;f<d;++f) score=fmaf(q[row*d+f],k[j*d+f],score);
        score*=rsqrtf(float(d));
        float next=fmaxf(mx,score), rescale=expf(mx-next), weight=expf(score-next);
        numerator=numerator*rescale+weight*v[j*d+col];
        mass=mass*rescale+weight; mx=next;
    }
    out[i]=numerator/mass;
}
// Packed rows. Each group uses its own contiguous K x N weight matrix.
__global__ void grouped(const float* a,const float* weights,const int* offsets,float* out,int n,int k) {
    int group=blockIdx.x, lo=offsets[group], hi=offsets[group+1];
    for(int i=threadIdx.x;i<(hi-lo)*n;i+=blockDim.x) {
        int row=lo+i/n,col=i%n;
        float sum=0;
        for(int q=0;q<k;++q) sum=fmaf(a[row*k+q],weights[(group*k+q)*n+col],sum);
        out[row*n+col]=sum;
    }
}
} // namespace lab
