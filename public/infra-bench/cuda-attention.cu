// FP32 full attention, no mask or dropout. Compare a cuBLAS materialized baseline
// with an educational fused online kernel. Neither path allocates in the timed loop.
#include <cublas_v2.h>
#include <cuda_runtime.h>
#include <math_constants.h>
#include <cuda_profiler_api.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <stdexcept>
#include <string>
#include <vector>

constexpr int D = 32, H = 4, ROWS = 4, TILE = 32;
static void ck(cudaError_t e) {if (e != cudaSuccess) throw std::runtime_error(cudaGetErrorString(e));}
static void ck(cublasStatus_t e) {if (e != CUBLAS_STATUS_SUCCESS) throw std::runtime_error("cuBLAS status " + std::to_string((int)e));}

template<bool Maximum>
__device__ float fold(float x, float* scratch) {
    int t = threadIdx.x;
    scratch[t] = x;
    __syncthreads();
    for (int stride = blockDim.x / 2; stride; stride /= 2) {
        if (t < stride) {
            float b = scratch[t + stride];
            scratch[t] = Maximum ? fmaxf(scratch[t], b) : scratch[t] + b;
        }
        __syncthreads();
    }
    x = scratch[0];
    __syncthreads();
    return x;
}

__global__ void normalize(float* scores, int n) {
    extern __shared__ float scratch[];
    float* row = scores + blockIdx.x * n;
    float m = -CUDART_INF_F;
    for (int j = threadIdx.x; j < n; j += blockDim.x) m = fmaxf(m, row[j]);
    m = fold<true>(m, scratch);
    float sum = 0;
    for (int j = threadIdx.x; j < n; j += blockDim.x) {
        const float v = expf(row[j] - m);
        row[j] = v;
        sum += v;
    }
    sum = fold<false>(sum, scratch);
    for (int j = threadIdx.x; j < n; j += blockDim.x) row[j] /= sum;
}

__global__ void tiled(const float* q, const float* k, const float* v, float* out, int n) {
    // Four query rows share every K/V tile. Each lane accumulates one feature.
    __shared__ float keys[TILE][D], values[TILE][D];
    int lane = threadIdx.x % 32, warp = threadIdx.x / 32;
    int row = blockIdx.x * ROWS + warp;
    int base = blockIdx.y * n * D;
    float query = row < n ? q[base + row * D + lane] : 0.0f;
    float maximum = -CUDART_INF_F, denominator = 0.0f, numerator = 0.0f;
    for (int tile = 0; tile < n; tile += TILE) {
        int used = min(TILE, n - tile);
        for (int j = warp; j < used; j += ROWS) {
            keys[j][lane] = k[base + (tile + j) * D + lane];
            values[j][lane] = v[base + (tile + j) * D + lane];
        }
        __syncthreads();
        if (row < n) {
            for (int j = 0; j < used; ++j) {
                float dot = query * keys[j][lane];
                for (int stride = 16; stride; stride /= 2)
                    dot += __shfl_down_sync(0xffffffff, dot, stride);
                float score = __shfl_sync(0xffffffff, dot, 0) * rsqrtf(float(D));
                float next = fmaxf(maximum, score);
                float rescale = expf(maximum - next);
                float weight = expf(score - next);
                numerator = rescale * numerator + weight * values[j][lane];
                denominator = rescale * denominator + weight;
                maximum = next;
            }
        }
        __syncthreads();  // A fast warp cannot overwrite another warp's tile.
    }
    if (row < n) out[base + row * D + lane] = numerator / denominator;
}

struct Buffer {
    float* data;
    explicit Buffer(size_t count) {ck(cudaMalloc(&data, count * sizeof(float)));}
    ~Buffer() { cudaFree(data); }
    Buffer(const Buffer&) = delete;
};

void baseline(cublasHandle_t handle, const Buffer& q, const Buffer& k, const Buffer& v,
              Buffer& score, Buffer& out, int n) {
    float scale = 1.0f / std::sqrt(float(D)), one = 1, zero = 0;
    // cuBLAS sees the row-major K,Q,V as their column-major transposes.
    ck(cublasSgemmStridedBatched(handle, CUBLAS_OP_T, CUBLAS_OP_N, n, n, D,
           &scale, k.data, D, n*D, q.data, D, n*D, &zero, score.data, n, n*n, H));
    normalize<<<n*H, 128, 128*sizeof(float)>>>(score.data, n);
    ck(cudaGetLastError());
    ck(cublasSgemmStridedBatched(handle, CUBLAS_OP_N, CUBLAS_OP_N, D, n, n,
           &one, v.data, D, n*D, score.data, n, n*n, &zero, out.data, D, n*D, H));
}

std::vector<double> reference(const std::array<std::vector<float>,3>& host, int n) {
    // Full, independent CPU FP64 reference. Include every query row and feature.
    std::vector<double> expected(H*n*D), weights(n);
    for (int h = 0; h < H; ++h) for (int i = 0; i < n; ++i) {
        double maximum = -INFINITY;
        for (int j = 0; j < n; ++j) {
            double dot = 0;
            for (int d = 0; d < D; ++d)
                dot += double(host[0][(h*n+i)*D+d]) * host[1][(h*n+j)*D+d];
            weights[j] = dot / std::sqrt(double(D));
            maximum = std::max(maximum, weights[j]);
        }
        double sum = 0;
        for (double& weight : weights) {weight = std::exp(weight-maximum); sum += weight;}
        for (int j = 0; j < n; ++j) {
            double w = weights[j] / sum;
            for (int d = 0; d < D; ++d) expected[(h*n+i)*D+d] += w * host[2][(h*n+j)*D+d];
        }
    }
    return expected;
}

int main(int argc, char** argv) {
  try {
    const bool profiling = argc == 2 && std::string(argv[1]) == "--trace";
    if (argc != 1 && !profiling) throw std::runtime_error("usage: cuda-attention [--trace]");
    cublasHandle_t handle; ck(cublasCreate(&handle));
    ck(cublasSetMathMode(handle, CUBLAS_PEDANTIC_MATH));
    cudaDeviceProp prop; ck(cudaGetDeviceProperties(&prop,0));
    int driver,runtime,blas; ck(cudaDriverGetVersion(&driver)); ck(cudaRuntimeGetVersion(&runtime));
    ck(cublasGetVersion(handle,&blas));
    if (!profiling) std::printf("{\"environment\":{\"gpu\":\"%s\",\"driver_api\":%d,\"runtime_api\":%d,\"cublas\":%d},"
                "\"timing\":{\"warmup_per_variant\":3,\"samples_per_variant\":9,\"iterations_per_sample\":5,"
                "\"clock\":\"CUDA events on common default stream\",\"order\":\"alternating dense/tiled order\"},\"cases\":[",
                prop.name, driver, runtime, blas);
    bool first = true;
    for (int n : {127, 512, 1024}) {
        if (profiling && n != 1024) continue;
        int count = n*D*H;
        Buffer q(count), k(count), v(count), score(H*n*n), out(count);
        std::array<std::vector<float>,3> host;
        float* dest[] = {q.data,k.data,v.data};
        unsigned state = 19u;
        for (int t = 0; t < 3; ++t) {
            for (int i = 0; i < count; ++i) {
                state = 1664525u*state + 1013904223u;
                host[t].push_back(float((state >> 8) * (1.0 / 16777216.0) * 2 - 1));
            }
            ck(cudaMemcpy(dest[t], host[t].data(), count*sizeof(float),cudaMemcpyHostToDevice));
        }
        auto expected = reference(host,n);
        std::array<double,2> errors = {};
        std::array<std::vector<float>,2> times;
        auto run = [&](int impl) {
            if (impl == 0) baseline(handle,q,k,v,score,out,n);
            else {tiled<<<dim3((n+ROWS-1)/ROWS,H), ROWS*32>>>(q.data,k.data,v.data,out.data,n); ck(cudaGetLastError());}
        };
        for (int impl=0; impl<2; ++impl) {
            ck(cudaMemset(out.data, 0xff, count*sizeof(float)));
            run(impl); ck(cudaDeviceSynchronize());
            std::vector<float> actual(count);
            ck(cudaMemcpy(actual.data(),out.data,count*sizeof(float),cudaMemcpyDeviceToHost));
            for (int i=0; i<count; ++i) {
                double error = std::abs(expected[i]-actual[i]);
                if (!(error <= 1e-5)) throw std::runtime_error("FP64 reference mismatch");
                errors[impl] = std::max(errors[impl],error);
            }
            for (int i=0;i<3;++i) run(impl);
            ck(cudaDeviceSynchronize());
        }
        if (profiling) {
            ck(cudaProfilerStart());
            run(0); run(1); ck(cudaDeviceSynchronize());
            ck(cudaProfilerStop()); ck(cublasDestroy(handle));
            return 0;
        }
        cudaEvent_t start,stop;
        ck(cudaEventCreate(&start)); ck(cudaEventCreate(&stop));
        for (int turn=0;turn<9;++turn) for (int offset=0;offset<2;++offset) {
            int impl = (turn+offset)%2;
            ck(cudaEventRecord(start)); for (int rep=0;rep<5;++rep) run(impl);
            ck(cudaEventRecord(stop)); ck(cudaEventSynchronize(stop));
            float elapsed; ck(cudaEventElapsedTime(&elapsed,start,stop)); times[impl].push_back(elapsed/5);
        }
        ck(cudaEventDestroy(start)); ck(cudaEventDestroy(stop));
        if (!first) std::putchar(',');
        first = false;
        std::printf("{\"length\":%d,\"batch\":1,\"heads\":%d,\"head_dim\":%d,\"dtype\":\"float32\","
                    "\"tile_q\":%d,\"tile_k\":%d,\"explicit_score_buffer_bytes\":{\"dense\":%zu,\"tiled\":0},"
                    "\"shared_kv_tile_bytes_per_block\":%zu,\"max_abs_error\":{\"dense\":%.12g,\"tiled\":%.12g},\"samples_ms\":{",
                    n,H,D,ROWS,TILE,size_t(H)*n*n*4,2*sizeof(float)*D*TILE,errors[0],errors[1]);
        for (int impl=0;impl<2;++impl) {
            std::printf("%s\"%s\":[",impl?",":"",impl?"tiled":"dense");
            for(size_t i=0;i<times[impl].size();++i) std::printf("%s%.8f",i?",":"",times[impl][i]);
            std::putchar(']');
        }
        std::printf("}}");
    }
    std::printf("]}\n"); ck(cublasDestroy(handle));
  } catch (const std::exception& ex) {std::fprintf(stderr,"benchmark failed: %s\n",ex.what());return 1;}
}
