#include "reference.hpp"
#include <iostream>

int main(){
    using namespace reference;
    compare(multiply({1,2,3,4,5,6},{1,0,0,1,2,3},2,2,3),{7,11,16,23});
    compare(multiply({},{},2,3,0),Values(6));
    compare(rows({1000,1000,-2,-2},2,0),{.5,.5,.5,.5});
    compare(rows({4,4},2,1),{0,0});
    compare(rows({0,0},2,2),{0,0});
    compare(attention({0,0,0},{1,2,3},{3,7,11},3,1),{3,5,7});
    std::cout<<"PASS cpu reference: rectangular GEMM, empty K, stable rows, causal attention\n";
}
