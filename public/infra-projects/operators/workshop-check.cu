// Compile in the directory created by gemm-workshop.py. Only student.cuh is edited.
#include "student.cuh"
#include "device.cuh"
#include <algorithm>
#include <array>
#include <cmath>
#include <iostream>
#include <random>
#include <string>
#include <vector>

namespace {
enum class Stage { strided, contiguous, shared, registers };
constexpr std::array<const char*, 4> names{"strided", "contiguous", "shared", "register"};
constexpr int guard = 64;
constexpr float canary = -1234567.f;
constexpr int rounds = 9, repeats = 10;

std::string name(Stage s) { return names[static_cast<int>(s)]; }
void require(bool pass, const std::string& message) {
    if (!pass) throw std::runtime_error(message);
}

void check_mapping(Stage stage) {
    if (stage != Stage::strided && stage != Stage::contiguous) return;
    const bool contiguous = stage == Stage::contiguous;
    for (int by = 0; by < 2; ++by) for (int bx = 0; bx < 3; ++bx)
        for (int ty = 0; ty < 16; ++ty) for (int tx = 0; tx < 16; ++tx) {
            int row, col;
            student::owner(contiguous, bx, by, tx, ty, row, col);
            int expected_row = by * 16 + (contiguous ? ty : tx);
            int expected_col = bx * 16 + (contiguous ? tx : ty);
            require(row == expected_row && col == expected_col, "owner for " + name(stage) +
                    " block=(" + std::to_string(bx) + "," + std::to_string(by) +
                    ") thread=(" + std::to_string(tx) + "," + std::to_string(ty) +
                    ") got (" + std::to_string(row) + "," + std::to_string(col) +
                    "), expected (" + std::to_string(expected_row) + "," + std::to_string(expected_col) + ")");
        }
}

struct Problem {
    int m, n, k;
    std::vector<float> a, b, expected, initial;
    lab::Buffer<float> da, db, dc;

    Problem(int rows, int cols, int inner)
        : m(rows), n(cols), k(inner), a(m*k), b(k*n), expected(m*n),
          initial(m*n + 2*guard, canary), da(a.size()), db(b.size()), dc(initial.size()) {
        // Exact binary fractions catch accidental integer arithmetic. With K<=2048,
        // every partial sum is an exactly representable multiple of one eighth.
        std::mt19937 rng(29);
        for (float& v : a) v = (static_cast<int>(rng() % 9) - 4) * 0.25f;
        for (float& v : b) v = (static_cast<int>(rng() % 11) - 5) * 0.5f;
        if (!a.empty()) LAB_CUDA(cudaMemcpy(da.data, a.data(), a.size()*sizeof(float), cudaMemcpyHostToDevice));
        if (!b.empty()) LAB_CUDA(cudaMemcpy(db.data, b.data(), b.size()*sizeof(float), cudaMemcpyHostToDevice));
        for (int r = 0; r < m; ++r) for (int c = 0; c < n; ++c) {
            double sum = 0;
            for (int q = 0; q < k; ++q) sum += static_cast<double>(a[r*k+q]) * b[q*n+c];
            expected[r*n+c] = static_cast<float>(sum);
        }
        std::fill(initial.begin()+guard, initial.begin()+guard+m*n, NAN);
    }

    void launch(Stage stage) {
        if (!m || !n) return;
        dim3 grid((n+15)/16, (m+15)/16);
        float* out = dc.data + guard;
        switch (stage) {
        case Stage::strided: student::dot<false><<<grid, dim3(16,16)>>>(da.data,db.data,out,m,n,k); break;
        case Stage::contiguous: student::dot<true><<<grid, dim3(16,16)>>>(da.data,db.data,out,m,n,k); break;
        case Stage::shared: student::shared<<<grid, dim3(16,16)>>>(da.data,db.data,out,m,n,k); break;
        case Stage::registers: student::registers<<<grid, dim3(8,8)>>>(da.data,db.data,out,m,n,k); break;
        }
        LAB_CUDA(cudaGetLastError());
    }

    void verify(Stage stage) {
        LAB_CUDA(cudaMemcpy(dc.data, initial.data(), initial.size()*sizeof(float), cudaMemcpyHostToDevice));
        launch(stage);
        std::vector<float> got(initial.size());
        LAB_CUDA(cudaMemcpy(got.data(), dc.data, got.size()*sizeof(float), cudaMemcpyDeviceToHost));
        const std::string shape = name(stage) + " M=" + std::to_string(m) +
            " N=" + std::to_string(n) + " K=" + std::to_string(k);
        for (int i = 0; i < guard; ++i) {
            if (got[i] != canary || got[guard+m*n+i] != canary) {
                throw std::runtime_error(shape + ": output guard changed, check row/column masks");
            }
        }
        for (int i = 0; i < m*n; ++i) if (got[guard+i] != expected[i]) {
            throw std::runtime_error(shape + ": C[" + std::to_string(i/n) + "," + std::to_string(i%n) +
                "] expected " + std::to_string(expected[i]) + ", got " + std::to_string(got[guard+i]));
        }
        std::cout << "PASS " << shape << " outputs=" << expected.size() << " guards=" << 2*guard << "\n";
    }
};

void grade(Stage stage) {
    check_mapping(stage);
    constexpr std::array<int,3> cases[] = {
        {2,2,3}, {3,5,0}, {1,17,1}, {16,16,16}, {17,31,15}, {19,21,23}, {33,35,37}
    };
    for (auto shape : cases) {
        Problem test(shape[0],shape[1],shape[2]);
        test.verify(stage);
    }
}

void benchmark(int m, int n, int k, const std::vector<Stage>& stages) {
    Problem data(m,n,k);
    for (Stage stage : stages) {
        grade(stage);
        data.verify(stage);
        for (int warm = 0; warm < 4; ++warm) data.launch(stage);
    }
    LAB_CUDA(cudaDeviceSynchronize());
    cudaEvent_t begin, end;
    LAB_CUDA(cudaEventCreate(&begin));
    LAB_CUDA(cudaEventCreate(&end));
    std::array<std::array<float,rounds>,4> timings{};
    for (int round = 0; round < rounds; ++round) for (size_t j = 0; j < stages.size(); ++j) {
        Stage stage = stages[(round + j) % stages.size()];
        int i = static_cast<int>(stage);
        LAB_CUDA(cudaEventRecord(begin));
        for (int repeat = 0; repeat < repeats; ++repeat) data.launch(stage);
        LAB_CUDA(cudaEventRecord(end));
        LAB_CUDA(cudaEventSynchronize(end));
        float ms;
        LAB_CUDA(cudaEventElapsedTime(&ms,begin,end));
        timings[i][round] = ms / repeats;
        std::cout << "SAMPLE " << names[i] << " round=" << round << " ms=" << timings[i][round] << "\n";
    }
    LAB_CUDA(cudaEventDestroy(begin));
    LAB_CUDA(cudaEventDestroy(end));
    for (Stage stage : stages) {
        int i = static_cast<int>(stage);
        std::sort(timings[i].begin(),timings[i].end());
        float median_ms = timings[i][rounds/2];
        std::cout << "MEDIAN " << names[i] << " ms=" << median_ms
                  << " GFLOP/s=" << (2.0*m*n*k / (median_ms*1e6)) << "\n";
    }
}

Stage stage_named(const std::string& text) {
    for (int i = 0; i < 4; ++i) if (text == names[i]) return static_cast<Stage>(i);
    throw std::runtime_error("unknown stage " + text + "; choose strided, contiguous, shared or register");
}

int dimension(const char* arg) {
    std::size_t used;
    const int value = std::stoi(arg, &used);
    require(arg[used] == '\0' && value >= 1 && value <= 2048, "dimensions must be integers in [1,2048]");
    return value;
}
} // namespace

int main(int argc, char** argv) {
    try {
        if (argc == 2) {
            grade(stage_named(argv[1]));
            return 0;
        }
        if (argc >= 5 && std::string(argv[1]) == "bench") {
            int m = dimension(argv[2]), n = dimension(argv[3]), k = dimension(argv[4]);
            require(1LL*m*n*k <= (1LL<<28), "choose a smaller shape for the CPU oracle (MNK limit 2^28)");
            std::vector<Stage> stages;
            for (int i = 5; i < argc; ++i) {
                Stage stage = stage_named(argv[i]);
                require(std::find(stages.begin(), stages.end(), stage) == stages.end(), "duplicate stage");
                stages.push_back(stage);
            }
            if (stages.empty()) stages = {Stage::strided, Stage::contiguous, Stage::shared, Stage::registers};
            std::cout << "BENCH M=" << m << " N=" << n << " K=" << k
                      << " FP32 rotations=" << rounds << " launches/sample=" << repeats << "\n";
            benchmark(m,n,k,stages);
            return 0;
        }
        throw std::runtime_error("use strided | contiguous | shared | register | bench M N K [stages...]");
    } catch (const std::exception& error) {
        std::cerr << "FAIL: " << error.what() << "\n";
        return 1;
    }
}
