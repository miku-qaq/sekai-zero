#pragma once
#include <algorithm>
#include <cmath>
#include <stdexcept>
#include <vector>

namespace reference {
using Values=std::vector<float>;
inline Values pattern(int count,int salt=0) {
    Values x(count);
    for(int i=0;i<count;++i) x[i]=float((i*7+i/3+salt)%19-9)/8;
    return x;
}
inline Values multiply(const Values& a,const Values& b,int m,int n,int k){
    Values c(m*n);
    for(int r=0;r<m;++r)
        for(int col=0;col<n;++col){
            double s=0;
            for(int q=0;q<k;++q) s+=double(a[r*k+q])*b[q*n+col];
            c[r*n+col]=float(s);
        }
    return c;
}
inline Values rows(const Values& x,int cols,int method){
    Values out(x.size());
    for(size_t r=0;r<x.size();r+=cols) {
        double shift=0, den=0;
        if(method==0) shift=*std::max_element(x.begin()+r,x.begin()+r+cols);
        if(method==1){
            for(int j=0;j<cols;++j) shift+=x[r+j]; shift/=cols;
        }
        for(int j=0;j<cols;++j){
            double t=x[r+j]-shift;
            den+=method==0?std::exp(t):t*t;
        }
        for(int j=0;j<cols;++j){
            double t=x[r+j]-shift;
            out[r+j]=float(method==0?std::exp(t)/den:t/std::sqrt(den/cols+1e-5));
        }
    }
    return out;
}
inline Values attention(const Values& q,const Values& k,const Values& v,int seq,int d){
    Values y(seq*d);
    for(int i=0;i<seq;++i) {
        std::vector<double> scores(i+1);
        for(int j=0;j<=i;++j){
            for(int f=0;f<d;++f) scores[j]+=double(q[i*d+f])*k[j*d+f];
            scores[j]/=std::sqrt(double(d));
        }
        double maximum=*std::max_element(scores.begin(),scores.end()), total=0;
        for(auto& s:scores){s=std::exp(s-maximum);total+=s;}
        for(int col=0;col<d;++col){
            double acc=0;
            for(int j=0;j<=i;++j) acc+=scores[j]*v[j*d+col]/total;
            y[i*d+col]=float(acc);
        }
    }
    return y;
}
inline void compare(const Values& actual,const Values& expected,float atol=1e-5f) {
    if(actual.size()!=expected.size()) throw std::runtime_error("shape mismatch");
    for(size_t i=0;i<actual.size();++i)
        if(!std::isfinite(actual[i]) || std::abs(actual[i]-expected[i])>atol)
            throw std::runtime_error("mismatch at index "+std::to_string(i)+": "+std::to_string(actual[i])+" vs "+std::to_string(expected[i]));
}
} // namespace reference
