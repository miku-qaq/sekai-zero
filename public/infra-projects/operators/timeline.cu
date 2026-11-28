// Copy -> event -> captured kernels -> event -> copy. No timing or overlap claim.
#include "device.cuh"
#include <iostream>

__global__ void plus_one(float* data,int n){
    int i=blockIdx.x*blockDim.x+threadIdx.x;
    if(i<n) data[i]+=1;
}
int main(){
    constexpr int n=35;
    lab::Buffer<float> device(n);
    float* host=nullptr; LAB_CUDA(cudaMallocHost(&host,n*sizeof(float)));
    cudaStream_t copy,compute;
    LAB_CUDA(cudaStreamCreateWithFlags(&copy,cudaStreamNonBlocking));
    LAB_CUDA(cudaStreamCreateWithFlags(&compute,cudaStreamNonBlocking));
    cudaEvent_t input_ready,output_ready;
    LAB_CUDA(cudaEventCreateWithFlags(&input_ready,cudaEventDisableTiming));
    LAB_CUDA(cudaEventCreateWithFlags(&output_ready,cudaEventDisableTiming));
    cudaGraph_t graph;cudaGraphExec_t executable;
    LAB_CUDA(cudaStreamBeginCapture(compute,cudaStreamCaptureModeGlobal));
    plus_one<<<2,32,0,compute>>>(device.data,n);
    plus_one<<<2,32,0,compute>>>(device.data,n);
    LAB_CUDA(cudaStreamEndCapture(compute,&graph));
    LAB_CUDA(cudaGraphInstantiate(&executable,graph,nullptr,nullptr,0));
    for(int generation=0;generation<3;++generation){
        for(int i=0;i<n;++i) host[i]=float(i+generation);
        LAB_CUDA(cudaMemcpyAsync(device.data,host,n*sizeof(float),cudaMemcpyHostToDevice,copy));
        LAB_CUDA(cudaEventRecord(input_ready,copy)); LAB_CUDA(cudaStreamWaitEvent(compute,input_ready,0));
        LAB_CUDA(cudaGraphLaunch(executable,compute));
        LAB_CUDA(cudaEventRecord(output_ready,compute)); LAB_CUDA(cudaStreamWaitEvent(copy,output_ready,0));
        LAB_CUDA(cudaMemcpyAsync(host,device.data,n*sizeof(float),cudaMemcpyDeviceToHost,copy));
        LAB_CUDA(cudaStreamSynchronize(copy));
        for(int i=0;i<n;++i) if(host[i]!=i+generation+2) return 1;
    }
    LAB_CUDA(cudaGraphExecDestroy(executable));LAB_CUDA(cudaGraphDestroy(graph));
    LAB_CUDA(cudaEventDestroy(input_ready));LAB_CUDA(cudaEventDestroy(output_ready));
    LAB_CUDA(cudaStreamDestroy(copy));LAB_CUDA(cudaStreamDestroy(compute));LAB_CUDA(cudaFreeHost(host));
    std::cout<<"PASS 3 replays: H2D -> 2 captured kernels -> D2H\n";
}
