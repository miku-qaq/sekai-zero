#include "device.cuh"
#include "ops.cuh"
#include "reference.hpp"
#include <array>
#include <cublas_v2.h>
#include <iomanip>
#include <iostream>
#include <numeric>

using reference::Values;
using lab::Buffer;
void upload(float* d,const Values& v){
    if(!v.empty()) LAB_CUDA(cudaMemcpy(d,v.data(),v.size()*sizeof(float),cudaMemcpyHostToDevice));
}
void expect(float* d,const Values& v){
    LAB_CUDA(cudaGetLastError());
    Values got(v.size());
    if(!v.empty()) LAB_CUDA(cudaMemcpy(got.data(),d,v.size()*sizeof(float),cudaMemcpyDeviceToHost));
    reference::compare(got,v);
}
void blas(cublasStatus_t code) {
    if(code!=CUBLAS_STATUS_SUCCESS) throw std::runtime_error("cuBLAS status "+std::to_string(code));
}
void check_rows(){
    int rows=3,cols=131,n=rows*cols;
    auto a=reference::pattern(n), b=reference::pattern(n,3);
    Buffer<float> da(n),db(n),dc(n);
    upload(da.data,a);upload(db.data,b);
    lab::add<<<(n+127)/128,128>>>(da.data,db.data,dc.data,n);
    Values plus(n);for(int i=0;i<n;++i) plus[i]=a[i]+b[i];expect(dc.data,plus);
    lab::row_sum<<<rows,128>>>(da.data,dc.data,cols);
    Values sums(rows);
    for(int r=0;r<rows;++r) sums[r]=std::accumulate(a.begin()+r*cols,a.begin()+(r+1)*cols,0.0);
    expect(dc.data,sums);
    for(int mode=0;mode<3;++mode){
        lab::row_transform<<<1,32>>>(lab::RowOp(mode),da.data,dc.data,rows,cols);
        expect(dc.data,reference::rows(a,cols,mode));
    }
    int seq=7,d=5;auto q=reference::pattern(seq*d,1),k=reference::pattern(seq*d,2),v=reference::pattern(seq*d,3);
    Buffer<float> dv(seq*d);upload(da.data,q);upload(db.data,k);upload(dv.data,v);
    lab::attention<<<2,32>>>(da.data,db.data,dv.data,dc.data,seq,d);
    expect(dc.data,reference::attention(q,k,v,seq,d));
    std::cout<<"PASS add, reduction, softmax, LayerNorm, RMSNorm, causal attention\n";
}
void check_grouped(){
    std::vector<int> offsets={0,3,3,4};
    int n=9,k=7;auto a=reference::pattern(4*k), w=reference::pattern(3*k*n,5);
    Buffer<float> da(a.size()),dw(w.size()),dc(4*n);Buffer<int> splits(offsets.size());
    upload(da.data,a);upload(dw.data,w);
    LAB_CUDA(cudaMemcpy(splits.data,offsets.data(),offsets.size()*sizeof(int),cudaMemcpyHostToDevice));
    lab::grouped<<<3,128>>>(da.data,dw.data,splits.data,dc.data,n,k);
    Values result;
    for(int g=0;g<3;++g){
        Values input(a.begin()+offsets[g]*k,a.begin()+offsets[g+1]*k);
        Values weight(w.begin()+g*k*n,w.begin()+(g+1)*k*n);
        auto y=reference::multiply(input,weight,offsets[g+1]-offsets[g],n,k);
        result.insert(result.end(),y.begin(),y.end());
    }
    expect(dc.data,result);std::cout<<"PASS grouped GEMM rows=[3,0,1]\n";
}
void check_gemm(int m,int n,int k,bool timing) {
    auto a=reference::pattern(m*k),b=reference::pattern(k*n,6),ref=reference::multiply(a,b,m,n,k);
    Buffer<float> da(a.size()),db(b.size()),dc(m*n);upload(da.data,a);upload(db.data,b);
    cublasHandle_t h;blas(cublasCreate(&h));blas(cublasSetMathMode(h,CUBLAS_PEDANTIC_MATH));
    const float one=1,zero=0;
    auto run=[&](int v){
        if(v<6) lab::multiply(static_cast<lab::Gemm>(v),da.data,db.data,dc.data,m,n,k);
        else blas(cublasSgemm(h,CUBLAS_OP_N,CUBLAS_OP_N,n,m,k,&one,db.data,n,da.data,k,&zero,dc.data,n));
        LAB_CUDA(cudaGetLastError());
    };
    // cuBLAS validity checks for zero K vary with leading dimensions; compare our six kernels only there.
    const int versions=k?7:6;
    for(int v=0;v<versions;++v){
        LAB_CUDA(cudaMemset(dc.data,0xff,m*n*sizeof(float)));
        run(v);expect(dc.data,ref);
    }
    std::cout<<"PASS GEMM m="<<m<<" n="<<n<<" k="<<k<<" versions="<<versions<<"\n";
    if(timing){
        const char* names[]={"strided","contiguous","shared","register","vector","pipeline","cuBLAS"};
        cudaEvent_t begin,end;LAB_CUDA(cudaEventCreate(&begin));LAB_CUDA(cudaEventCreate(&end));
        for(int v=0;v<versions;++v) for(int w=0;w<4;++w) run(v);
        LAB_CUDA(cudaDeviceSynchronize());
        for(int round=0;round<9;++round)for(int j=0;j<versions;++j){
            int v=(j+round)%versions;
            LAB_CUDA(cudaEventRecord(begin));
            for(int i=0;i<10;++i) run(v);
            LAB_CUDA(cudaEventRecord(end));LAB_CUDA(cudaEventSynchronize(end));
            float ms;LAB_CUDA(cudaEventElapsedTime(&ms,begin,end));
            std::cout<<"SAMPLE "<<names[v]<<" "<<round<<" "<<std::setprecision(8)<<ms/10<<"\n";
        }
        LAB_CUDA(cudaEventDestroy(begin));LAB_CUDA(cudaEventDestroy(end));
    }
    blas(cublasDestroy(h));
}
int main(int argc,char** argv){
    try{
        std::string goal=argc==2?argv[1]:"all";
        if(goal=="rows"||goal=="all") check_rows();
        if(goal=="grouped"||goal=="all") check_grouped();
        if(goal=="gemm"||goal=="all"){
            check_gemm(3,5,0,false);check_gemm(19,21,23,false);check_gemm(64,64,64,false);
        }
        if(goal=="bench") check_gemm(256,256,256,true);
        if(goal!="rows" && goal!="grouped" && goal!="all" && goal!="gemm" && goal!="bench")
            throw std::runtime_error("use rows, gemm, grouped, all or bench");
    }catch(const std::exception& err){std::cerr<<err.what()<<"\n";return 1;}
}
