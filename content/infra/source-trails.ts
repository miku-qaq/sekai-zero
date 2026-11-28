export interface SourceLine {
  number: number;
  code: string;
  note: string;
}
export interface SourceStep {
  name: string;
  file: string;
  lines: SourceLine[];
  explain: string;
  flow: [string, string, string];
  edge: string;
}
export interface SourceTrail {
  id: string;
  repo: string;
  commit: string;
  revision: string;
  title: string;
  lessons: string[];
  description: string;
  setup: string;
  challenge: string;
  answer: string;
  license: string;
  licensePath: string;
  files: Record<string, string>;
  trace: { headings: string[]; rows: string[][] };
  steps: SourceStep[];
}

export const sourceTrails: SourceTrail[] = [
  {
    id: "ddp-reducer",
    repo: "pytorch/pytorch",
    commit: "0fabc3ba44823f257e70ce397d989c8de5e362c1",
    revision: "v2.9.0",
    title: "PyTorch · 梯度就绪与桶归约",
    lessons: ["reverse-autograd", "pytorch-ddp", "ddp-buckets"],
    description:
      "从叶子参数的累加节点出发，追到各 rank 以一致顺序发出 collective，并找出默认路径在哪一行完成梯度平均。",
    setup:
      "两个 rank，等权本地损失，三个标量参数 a、b、c。设分桶已稳定为 B0=[a,b]、B1=[c]，两个 rank 在本轮都依次得到 c、a、b。两份本地梯度按参数顺序为 [2,4,6]、[8,10,12]。跟读普通稠密梯度、标准 C++ reducer、无自定义通信 hook 的同步迭代。",
    challenge:
      "若 c 最先就绪，B1 能否先发？交换到达顺序后，两个 rank 中 a 的平均梯度会变化吗？",
    answer:
      "只要本例分桶与 reducer 顺序保持不变，B1 即使本地先满也要等 B0 发起，再依桶编号启动。a 的归约结果仍为 (2+8)/2=5。不同的到达顺序可能改变重叠时间。",
    license: "BSD-3-Clause",
    licensePath: "LICENSE",
    files: {
      "torch/csrc/autograd/functions/accumulate_grad.cpp":
        "b8172a560b76c281a89be5c2e5a502c6d69c51602c5c81cbd93f0d5a63fbb30c",
      "torch/csrc/distributed/c10d/reducer.cpp":
        "3eb0a1d23ea6fa8f700b5d5a6a01465fbb193cb559a9e146d14bd1d64d96ea63",
      "torch/csrc/distributed/c10d/default_comm_hooks.cpp":
        "672c76d6da61ce05d581bd457591b7de9a1b8087980af4627a4726e6c8a7d54a",
    },
    trace: {
      headings: ["事件", "rank 0", "rank 1"],
      rows: [
        ["本地反向", "a=2，b=4，c=6", "a=8，b=10，c=12"],
        ["c 先就绪，B1 等待", "B1=[3]", "B1=[6]"],
        ["a、b 就绪，按 B0→B1 提交", "B0=[1,2]", "B0=[4,5]"],
        ["SUM 完成 / 回填", "B0=[5,7]，B1=[9]", "B0=[5,7]，B1=[9]"],
      ],
    },
    steps: [
      {
        name: "叶子参数接收局部梯度",
        file: "torch/csrc/autograd/functions/accumulate_grad.cpp",
        lines: [
          {
            number: 30,
            code: "if (!grads[0].defined())",
            note: "上游未提供有效梯度时短路返回。",
          },
          {
            number: 36,
            code: "at::Tensor new_grad = std::move(grads[0]);",
            note: "移动本次传入的梯度句柄，避免额外持有引用。",
          },
          {
            number: 49,
            code: "AccumulateGrad::accumulateGrad(",
            note: "交给累加逻辑，把此次贡献并入这个叶子参数的梯度。",
          },
        ],
        explain:
          "计算图中参数可以被使用多次。反向引擎把流向叶子的贡献汇集到累加节点；此处处理的是本地梯度。若跨微批继续累积，还须检查何时清空已有的 .grad。",
        flow: ["rank 0 的 c", "AccumulateGrad", "c.grad = 6"],
        edge: "同一参数的多个使用点、多个反向微批、多个 rank 是三个不同的求和范围。",
      },
      {
        name: "把参数编号交给 reducer",
        file: "torch/csrc/distributed/c10d/reducer.cpp",
        lines: [
          {
            number: 191,
            code: "grad_accumulator->add_post_hook(std::make_unique<",
            note: "构造 reducer 时，在每个累加器上登记后置钩子。",
          },
          {
            number: 194,
            code: "[this, variable_index](",
            note: "捕获当前参数的 variable_index，后续凭它查所属桶。",
          },
          {
            number: 201,
            code: "this->autograd_hook(variable_index);",
            note: "本地累加节点执行后，调用 reducer 的 autograd_hook。",
          },
        ],
        explain:
          "这几行建立回调关系。执行 forward 时构造的计算图在 backward 期间触发回调。就绪通知只携带局部参数编号，因此尚不能推断任意另一张卡已经完成相同参数。",
        flow: ["c 的后置钩子", "variable_index → B1", "B1 可以登记一个就绪参数"],
        edge: "no_sync、静态图、未使用参数都有额外控制逻辑，读该路径时要先确定是否执行同步 backward。",
      },
      {
        name: "把梯度写入桶并预除",
        file: "torch/csrc/distributed/c10d/reducer.cpp",
        lines: [
          {
            number: 376,
            code: "if (!grad.is_alias_of(bucket_view)) {",
            note: "当 grad 与桶视图不共享存储时走复制路径。",
          },
          {
            number: 379,
            code: "at::native::wrapped_scalar_tensor(double(1.) / div_factor_);",
            note: "无通信钩子时构造除数的倒数，此例为 1/2。",
          },
          {
            number: 386,
            code: "at::mul_out(bucket_view, grad, wrapped);",
            note: "复制到桶视图时乘上倒数，合并了缩放与写入。",
          },
        ],
        explain:
          "rank 0 的 c=6 在这里成为 3，rank 1 的 12 成为 6。后续对两份缓冲做 SUM 就得到 9。若 grad 与 bucket_view 已共享存储，本版本在另一分支执行就地除法。",
        flow: ["局部 c: 6 / 12", "各自乘 1/2", "B1 局部缓冲: 3 / 6"],
        edge: "自定义通信 hook 对归约尺度负责。join 等配置也会改变除数的选择，不能在用户层再盲除一次。",
      },
      {
        name: "就绪计数触及零",
        file: "torch/csrc/distributed/c10d/reducer.cpp",
        lines: [
          {
            number: 897,
            code: "set_divide_factor();",
            note: "这是调用者的前置动作：先取得除数，再进入上一步展开的稠密梯度写桶分支。",
          },
          {
            number: 912,
            code: "if (--bucket.pending == 0) {",
            note: "每个桶维护尚未登记的梯度数，最后一份到达时减为零。",
          },
          {
            number: 913,
            code: "mark_bucket_ready(bucket_index.bucket_index);",
            note: "将刚满的桶编号交给顺序控制器。",
          },
        ],
        explain:
          "稠密梯度写入返回后，调用者才扣减计数。初始 pending(B0,B1)=(2,1)。本例 c 先到，变为 (2,0)；a 到时为 (1,0)；b 到时为 (0,0)。有了桶级计数，就可以让不同参数的反向计算与已发起的桶通信重叠。",
        flow: ["c、a、b 依次到达", "(2,1) → (2,0) → (1,0)", "最终 (0,0)"],
        edge: "pending 是本进程中桶里尚欠的参数数，与该 collective 尚欠几个远端 rank 无关。",
      },
      {
        name: "按桶编号推进发起游标",
        file: "torch/csrc/distributed/c10d/reducer.cpp",
        lines: [
          {
            number: 1033,
            code: "if (bucket_index > next_bucket_) {",
            note: "已就绪的编号若大于 next_bucket_，先保留其就绪状态。",
          },
          {
            number: 1040,
            code: "for (; next_bucket_ < buckets_.size() && buckets_[next_bucket_].pending == 0;",
            note: "从当前游标连续扫描所有 pending 为零的桶。",
          },
          {
            number: 1048,
            code: "all_reduce_bucket(bucket);",
            note: "当前桶应执行归约时，在这个顺序点发起 all_reduce_bucket。",
          },
        ],
        explain:
          "B1 先满时 next_bucket_=0，不能越过 B0。等 b 到达，B0 与 B1 可由同一趟循环依次发起。这个顺序让各 rank 对同一个通信组执行一致的 collective 序列。",
        flow: ["B1 先满，游标 0", "B0 满，扫描 0 → 1", "依次提交 B0、B1"],
        edge: "观察主机发起次序不足以证明通信已经完成。后端调度、链路争用也可能使重叠程度发生变化。",
      },
      {
        name: "求和的异步句柄",
        file: "torch/csrc/distributed/c10d/default_comm_hooks.cpp",
        lines: [
          {
            number: 46,
            code: "c10::intrusive_ptr<c10::ivalue::Future> _AllReduceBySumCommHook::runHook(",
            note: "默认的 _AllReduceBySumCommHook 负责求和这一半。",
          },
          {
            number: 48,
            code: "std::vector<at::Tensor> tensors = {bucket.getBufferRef()};",
            note: "从 GradBucket 取出底层缓冲并放入张量列表。",
          },
          {
            number: 57,
            code: "return state_->allreduce(tensors)->getFuture();",
            note: "普通构建把张量交给 ProcessGroup，并返回异步 Future。",
          },
        ],
        explain:
          "进入这一步时，两个 rank 的 B0 分别为 [1,2]、[4,5]，B1 分别为 [3]、[6]。按桶求和得到 [5,7] 和 [9]。实际 ProcessGroup 可以是 NCCL 或 Gloo，其执行机制不同。",
        flow: [
          "已预除的两个桶",
          "ProcessGroup.allreduce(SUM)",
          "Future(B0)、Future(B1)",
        ],
        edge: "这里跟读普通构建分支，IS_NCCLX 的稀疏元数据分支另有参数。",
      },
      {
        name: "回到可用的参数梯度",
        file: "torch/csrc/distributed/c10d/reducer.cpp",
        lines: [
          {
            number: 1645,
            code: "for (auto& bucket : buckets_) {",
            note: "在 finalize_backward 中逐桶处理异步结果。",
          },
          {
            number: 1649,
            code: "if (bucket.future_work == nullptr) {",
            note: "跳过的未使用桶可能没有 Future，普通路径应有 Future。",
          },
          {
            number: 1657,
            code: "bucket.future_work->wait();",
            note: "等待当前桶的 future，再解析结果并将分桶结果对应到参数。",
          },
        ],
        explain:
          "跟读结束时应能说明 [5,7,9] 中每个数字从哪两个本地梯度而来，并分别指出两个时间点：桶何时允许提交，reduce 结果何时允许后续消费。",
        flow: ["两个 Future", "等待并回填或复用桶视图", "a,b,c 梯度: [5,7,9]"],
        edge: "GPU 的 future 及后端流依赖有各自语义。若要测端到端时间，应在正确的设备边界设置事件。",
      },
    ],
  },
  {
    id: "nccl-ring",
    repo: "NVIDIA/nccl",
    commit: "178b6b759074597777ce13438efb0e0ba625e429",
    revision: "v2.22.3-1",
    title: "NCCL · Ring/Simple All-Reduce",
    lessons: ["collectives", "collective-cost", "nccl-source"],
    description:
      "沿主机 API、算法 / 协议选择和设备原语追踪一次 All-Reduce，区分逻辑张量字节、各边方向和返回结果。",
    setup:
      "两个 rank，各有 8 个 FP32 元素，rank 0 输入全 1、rank 1 全 10。假设单 channel、该段为 8 个元素、chunkCount=4，环内位置分别为 0、1，最终路径选择 Ring/Simple，且只需一次外层循环。",
    challenge: "为什么两个 rank 的这一轮只执行三个原语，发送量却是每 rank 两个块？",
    answer:
      "首步 send 发送一个原始块；directRecvReduceCopySend 一边接收另一块一边发送已归约块；directRecv 只接收最后一个块。每 rank 发出 4+4 个 FP32，即 32 B，也收到 32 B。",
    license: "BSD-3-Clause",
    licensePath: "LICENSE.txt",
    files: {
      "src/collectives.cc":
        "e64a714a0b3ac3c198aa58ecdea79b8a28bd8099e1d3172cc10ae1151e6e59c1",
      "src/enqueue.cc":
        "422d1c1ff0ac8304c2fb8f590d68f4ef50eb2c5ed9e071693f181cd6eea625e6",
      "src/device/all_reduce.h":
        "276e940013fd947b4c4bd929539c494bcf4480bd223a992a0eb1c3469eb8f0fe",
    },
    trace: {
      headings: ["环上事件", "位置 0", "位置 1"],
      rows: [
        ["首发原块", "向位置 1 发 B=[1]×4", "向位置 0 发 A=[10]×4"],
        ["收到原块，归约并写回", "A=[10+1]×4", "B=[1+10]×4"],
        ["转发已完成块", "向位置 1 发 A=[11]×4", "向位置 0 发 B=[11]×4"],
        ["末收结束", "收到 B，A 与 B 均齐全", "收到 A，A 与 B 均齐全"],
      ],
    },
    steps: [
      {
        name: "从 count 得到本地载荷",
        file: "src/collectives.cc",
        lines: [
          {
            number: 95,
            code: "ncclResult_t ncclAllReduce(const void* sendbuff, void* recvbuff, size_t count,",
            note: "公开 API 接收每 rank 的元素数 count。",
          },
          {
            number: 107,
            code: "NvtxParamsAllReduce payload{count * ncclTypeSize(datatype), op};",
            note: "NVTX 载荷按数据类型将元素数换算为字节。",
          },
          {
            number: 113,
            code: "NCCLCHECK(ncclEnqueueCheck(&info));",
            note: "将本次 collective 的信息交给入队检查。",
          },
        ],
        explain:
          "count=8、FP32 的逻辑载荷为 32 B。入口处还没有按拓扑规定每条链路应该搬多少。调用使用传入的 CUDA stream，设备执行完成需要相应的完成边界。",
        flow: ["8 个 FP32", "8 × 4 B", "本地张量 32 B"],
        edge: "NVTX 的消息字节数没有累加所有 rank 的发送与接收。",
      },
      {
        name: "确定设备端特化",
        file: "src/enqueue.cc",
        lines: [
          {
            number: 452,
            code: "NCCLCHECK(getAlgoInfo(comm, &agg, collNetSupport, nvlsSupport, nTasksPerChannel, simInfo));",
            note: "为聚合任务询问可用算法、协议和相关调度信息。",
          },
          {
            number: 453,
            code: "agg.devFuncId = ncclDevFuncId(agg.func, agg.opDev.op, agg.datatype, agg.algorithm, agg.protocol);",
            note: "将操作、归约类型、数据类型、算法与协议一起编码为设备函数编号。",
          },
        ],
        explain:
          "本例只分析最终选择 Ring/Simple 的分支。设备源码中还能看到其他特化；输入张量的形状本身无法证明设备一定执行了某个特化。",
        flow: ["AllReduce + FP32 + SUM", "算法/协议选择", "本例 Ring / Simple"],
        edge: "性能读数要配套记录 NCCL 版本、拓扑、消息大小和实际算法选择。",
      },
      {
        name: "将 channel 范围划成块",
        file: "src/device/all_reduce.h",
        lines: [
          {
            number: 15,
            code: "int ringIx = ring->index;",
            note: "读此 rank 在本 channel 环上的位置。",
          },
          {
            number: 20,
            code: "ncclCollCbdPart(work, ncclShmem.channelId, Proto::Id, sizeof(T), (ssize_t*)nullptr, &gridOffset, &channelCount, &chunkCount);",
            note: "取得 channel 所辖区间和计划块大小。",
          },
          {
            number: 33,
            code: "if (remCount < loopCount) chunkCount = alignUp(divUp(remCount, nranks), 16/sizeof(T));",
            note: "尾轮不足整圈时，按 16 字节粒度调整每块元素数。",
          },
        ],
        explain:
          "本例每块 4 个 FP32，恰好 16 B，可将位置 0～3 记为块 A、4～7 记为块 B。环中的位置用于算块号；用户可见的 rank 到环位置的映射依赖拓扑。",
        flow: ["8 个本地元素", "A=[0..3]，B=[4..7]", "ringIx 0 / 1"],
        edge: "多个 channel 可覆盖不同的区间；不齐整尾轮不能把每块都按同样的有效字节记账。",
      },
      {
        name: "先推送一块本地输入",
        file: "src/device/all_reduce.h",
        lines: [
          {
            number: 40,
            code: "chunk = modRanks(ringIx + nranks - 1);",
            note: "首块是环位置的前一块，取模得到块编号。",
          },
          {
            number: 43,
            code: "nelem = (int)min(chunkCount, remCount - chunkOffset);",
            note: "按余量截取这次的有效元素数。",
          },
          {
            number: 44,
            code: "prims.send(offset, nelem);",
            note: "把本地块送到环上的下一跳。",
          },
        ],
        explain:
          "环位置 0 将 B 的四个 1 送到位置 1；位置 1 将 A 的四个 10 送到位置 0。这里还没有任何一个跨 rank 的已完成和。",
        flow: [
          "rank 0 的 B / rank 1 的 A",
          "各发送 16 B",
          "相邻 rank 各收到一份局部输入",
        ],
        edge: "nranks=2 时，紧随其后的 recvReduceSend 中间循环执行零次。",
      },
      {
        name: "在负责的块上完成归约并转发",
        file: "src/device/all_reduce.h",
        lines: [
          {
            number: 57,
            code: "chunk = ringIx + 0;",
            note: "本环位置负责完成编号等于 ringIx 的块。",
          },
          {
            number: 61,
            code: "prims.directRecvReduceCopySend(offset, offset, nelem, /*postOp=*/true);",
            note: "接收对端部分和，加上本地输入，写入结果并发送完成值。",
          },
        ],
        explain:
          "rank 0 对 A 做 10+1 并保留四个 11，再把完成的 A 发回 rank 1；rank 1 对 B 做 1+10，再把完成的 B 发回 rank 0。这个原语同时连接归约与分发阶段。",
        flow: ["远端部分和 + 本地块", "A 或 B 中每项 1+10", "保留并转发四个 11"],
        edge: "一次设备原语可能切成多个通信 slice；原语调用次数不能当作物理包数。",
      },
      {
        name: "接收最后缺少的输出块",
        file: "src/device/all_reduce.h",
        lines: [
          {
            number: 73,
            code: "chunk = modRanks(ringIx + 1);",
            note: "本位置还需要环中下一块的完成值。",
          },
          {
            number: 78,
            code: "prims.directRecv(offset, nelem);",
            note: "把收到的末块直接写入输出。",
          },
        ],
        explain:
          "rank 0 补齐 B，rank 1 补齐 A。两端现在都持有八个 11。每个 rank 的发送总量=16+16=32 B，接收量相同。给定这个两卡模型，累计发送量与入口张量恰好相等。",
        flow: ["已有一半完成块", "接收另 16 B", "两端输出均为 [11]×8"],
        edge: "推广到 P 个 rank 时，每个 rank 均匀分块的理想发送数为 2(P−1)N/P；尾部、channel 和协议仍要从实现核对。",
      },
    ],
  },
  {
    id: "megatron-dispatch",
    repo: "NVIDIA/Megatron-LM",
    commit: "c550cf6c41c31cd3ec72e05c25ea0c979f2b6631",
    revision: "core_v0.13.0",
    title: "Megatron-Core · 专家分派与恢复",
    lessons: ["moe-routing", "megatron-dispatch", "expert-placement"],
    description:
      "看清同一批 token 在原顺序、目的地顺序、专家输入顺序之间的变化，并判断反向通信为何交换 splits。",
    setup:
      "EP=2、TP=1，每 rank 一个专家，Top-1、路由权重取 1，不丢弃、不填充。rank 0 有 A=1、B=2，均选 E1；rank 1 有 C=3 选 E0，D=4 选 E1。教学专家 E0(x)=10x、E1(x)=100x，以标量代表每行隐藏向量。",
    challenge:
      "若把 combine 的 input_splits 与 output_splits 和 dispatch 写成同一顺序，会在哪个 rank 的数量上先看出错误？",
    answer:
      "rank 0 的 dispatch 发出 2 行、收到 1 行；专家处理后它应发回 1 行并收回 2 行。沿用 dispatch 的长度会把 2 行发送要求施加在仅有 1 行的缓冲上。",
    license: "上游 BSD 条款，见文件级声明",
    licensePath: "LICENSE",
    files: {
      "megatron/core/transformer/moe/moe_layer.py":
        "69efaa54936699e33f8f65583e1673007f3d89b1d14e6e56208418cbe9aeeab0",
      "megatron/core/transformer/moe/token_dispatcher.py":
        "994f1390b5dc61664aaacf103c8399e4ff399c216b5cb79673a972f3ca28f666",
    },
    trace: {
      headings: ["行的所有者", "rank 0 / E0", "rank 1 / E1"],
      rows: [
        ["源 token", "A=1，B=2", "C=3，D=4"],
        ["派发后，本地专家输入", "[C]", "[A,B,D]"],
        ["专家输出", "[30]", "[100,200,400]"],
        ["返程后，恢复源行序", "A→100，B→200", "C→30，D→400"],
      ],
    },
    steps: [
      {
        name: "路由器给出目的地",
        file: "megatron/core/transformer/moe/moe_layer.py",
        lines: [
          {
            number: 174,
            code: "probs, routing_map = self.router(hidden_states)",
            note: "router 返回权重表与 token 到专家的路由映射。",
          },
          {
            number: 186,
            code: "return self.token_dispatcher.token_dispatch(hidden_states, probs)",
            note: "分派在当前选择的 dispatcher 上执行。",
          },
        ],
        explain:
          "本例两个本地专家被放在不同 rank。原顺序是 rank0:[A,B]、rank1:[C,D]，目的列按 E0、E1 排列。row 表示 token 的归属，不能通过当前缓存位置推断原序号。",
        flow: [
          "源 rank 的本地 token",
          "A→E1,B→E1,C→E0,D→E1",
          "发送计数矩阵 [[0,2],[1,1]]",
        ],
        edge: "源码还有其他 dispatcher 类型；后续仅选择 MoEAlltoAllTokenDispatcher。",
      },
      {
        name: "形成发送与接收的长度表",
        file: "megatron/core/transformer/moe/token_dispatcher.py",
        lines: [
          {
            number: 486,
            code: "self.input_splits = num_local_tokens_per_expert.reshape(",
            note: "把本地每专家计数重排成 [ep_size,num_local_experts]。",
          },
          {
            number: 488,
            code: ").sum(axis=1)",
            note: "沿本地专家轴求和，得到按目的 rank 分段的 input_splits。",
          },
          {
            number: 509,
            code: "self.output_splits = num_global_tokens_per_rank[self.tp_rank]",
            note: "从汇集的计数中取当前 TP 位置的接收长度。",
          },
        ],
        explain:
          "rank0 发往各目的地的长度是 [0,2]，来自各源的长度是 [0,1]；rank1 的这两份长度依次为 [1,1]、[2,1]。对每对源和目的，发送与匹配的接收长度必须相等。",
        flow: ["局部路由计数", "行=发送，列=接收", "rank0 发 2 行、收 1 行"],
        edge: "只有每 rank 一个专家时，按专家与按目的 rank 的计数才能直接一一对应。",
      },
      {
        name: "保留可以反向寻址的映射",
        file: "megatron/core/transformer/moe/token_dispatcher.py",
        lines: [
          {
            number: 591,
            code: "self.reversed_local_input_permutation_mapping,",
            note: "保存分派时的逆映射，供最后恢复原 token 顺序。",
          },
          {
            number: 592,
            code: ") = permute(",
            note: "将激活行和路由概率按专家分组。",
          },
          {
            number: 595,
            code: "probs=probs,",
            note: "概率与同一条路由副本一并重排。",
          },
        ],
        explain:
          "此例 rank1 的 C 去 E0，D 去 E1，目的行恰好与原序一致；若把原输入换成 [D,C]，分派的顺序仍是 [C,D]，最后必须使用逆映射才能恢复 [D,C]。",
        flow: ["源顺序可能为 [D,C]", "目的地排序 → [C,D]", "逆映射保留原位置"],
        edge: "Top-k 大于 1 时同一 token 可出现多份副本，恢复时还要合并多路贡献。",
      },
      {
        name: "两次 all_to_all 传输激活与概率",
        file: "megatron/core/transformer/moe/token_dispatcher.py",
        lines: [
          {
            number: 621,
            code: "global_input_tokens = all_to_all(",
            note: "第一项 all_to_all 处理已重排的隐藏行。",
          },
          {
            number: 622,
            code: "self.ep_group, permutated_local_input_tokens, self.output_splits, self.input_splits",
            note: "本版本参数先写接收长度 output_splits，再写发送长度 input_splits。",
          },
          {
            number: 624,
            code: "global_probs = all_to_all(",
            note: "另一项 collective 传送与这些路由副本对应的概率。",
          },
        ],
        explain:
          "按源 rank 顺序接收，rank 0 的 E0 只得到 C，rank 1 的 E1 得到 A、B、D。矩阵的对角线可以有本地流量；真正跨 rank 的隐藏行数是 2+1=3。若每行宽 H、每项 b 字节，本步跨 rank 激活净载荷为 3Hb，概率另计。",
        flow: [
          "rank 0: A,B；rank 1: C,D",
          "按可变 splits 通信",
          "E0: [C]；E1: [A,B,D]",
        ],
        edge: "TP 大于 1、多个本地专家、固定容量或 FP8 对齐都会再引入收集、排序或填充。",
      },
      {
        name: "执行本地专家",
        file: "megatron/core/transformer/moe/moe_layer.py",
        lines: [
          {
            number: 204,
            code: "self.token_dispatcher.dispatch_postprocess(hidden_states, probs)",
            note: "在当前目的 rank 上组织本地专家所需的输入及分段。",
          },
          {
            number: 206,
            code: "expert_output, mlp_bias = self.experts(dispatched_input, tokens_per_expert, permuted_probs)",
            note: "将每专家行数与已重排的概率同时交给专家实现。",
          },
          {
            number: 208,
            code: "output = self.token_dispatcher.combine_preprocess(expert_output)",
            note: "为返回源 rank 的通信准备输出。",
          },
        ],
        explain:
          "E0 处理 C 得 30，E1 对 A、B、D 分别产生 100、200、400。每 rank 启动了专家计算不意味着它们工作量相同：这里是 1 行对 3 行。",
        flow: ["E0 一行，E1 三行", "F₀=10x，F₁=100x", "E0:[30]；E1:[100,200,400]"],
        edge: "权重具体在哪个算子内应用取决于专家路径。combine_postprocess 中不能未经检查再次乘权。",
      },
      {
        name: "交换 splits 并恢复本地顺序",
        file: "megatron/core/transformer/moe/token_dispatcher.py",
        lines: [
          {
            number: 766,
            code: "self.ep_group, hidden_states, self.input_splits, self.output_splits",
            note: "返程 all_to_all 将前程两份 splits 调换。",
          },
          {
            number: 788,
            code: "output = unpermute(",
            note: "把返回的行恢复到原 token 坐标。",
          },
          {
            number: 790,
            code: "self.reversed_local_input_permutation_mapping,",
            note: "操作使用前向保存的逆映射。",
          },
          {
            number: 798,
            code: "output = output.view(self.hidden_shape)",
            note: "最终恢复外部可见的隐藏张量形状。",
          },
        ],
        explain:
          "rank 0 从 E1 收回 A=100、B=200，rank 1 从 E0 与 E1 收回 C=30、D=400。结果的行序应与两个源输入分别一致；可以给每一行附唯一标记做 round-trip 断言。",
        flow: [
          "专家顺序的结果",
          "逆向 A2A + unpermute",
          "rank0:[100,200]；rank1:[30,400]",
        ],
        edge: "只有 Top-1 且无丢弃时，才能把这条链看成单纯的可逆行置换。",
      },
    ],
  },
  {
    id: "cutlass-mainloop",
    repo: "NVIDIA/cutlass",
    commit: "f7b19de32c5d1f3cedfc735c2849f12b537522ee",
    revision: "v3.5.1",
    title: "CUTLASS · GEMM 的分块与双缓冲",
    lessons: ["gemm-hierarchy", "gemm-pipeline", "mma-precision"],
    description:
      "从矩阵乘 kernel 的 K 循环进入经典两阶段 MmaPipelined，实现级区分全局内存、共享内存、寄存器片段与累加器。",
    setup:
      "跟踪 D=αAB+βC 中一个标量 D[0,0]。A 的一行是 [1,2,3,4,5,6,7,8]，B 的一列全 1，C[0,0]=10，α=2，β=1。纸笔将 K 划为两片，每片宽 4；真实模板的 tile/warp 指令形状依实例化选择。",
    challenge:
      "若第二个 K tile 完成前就执行线性 epilogue，再把两次结果累加，会得到多少？",
    answer:
      "正确值为 2×(10+26)+10=82。若对两段分别加同一份 βC 并直接相加，会得到 (20+10)+(52+10)=92，多计了一份 C。Split-K 需要专门的归约及 epilogue 协议。",
    license: "BSD-3-Clause",
    licensePath: "LICENSE.txt",
    files: {
      "include/cutlass/gemm/kernel/gemm.h":
        "d057c45fadab93b04426f7c98252dea11884d1bc3047aae4bcb0475e50e5e4c7",
      "include/cutlass/gemm/threadblock/mma_pipelined.h":
        "3ebefbd830f265e1cbef6cf492340b5f416dd303514279dcce4b7db7aa44ccf8",
    },
    trace: {
      headings: ["标量算例", "所需输入", "目标坐标的状态"],
      rows: [
        ["初始化", "D[0,0] 的累加器片段", "acc=0"],
        ["K 的前半片", "A=[1,2,3,4]，B 全 1", "acc=10"],
        ["K 的后半片", "A=[5,6,7,8]，B 全 1", "acc=10+26=36"],
        ["无 Split-K 的线性 epilogue", "α=2，β=1，C[0,0]=10", "D[0,0]=82"],
      ],
    },
    steps: [
      {
        name: "确定 K 迭代数并清空累加器",
        file: "include/cutlass/gemm/kernel/gemm.h",
        lines: [
          {
            number: 235,
            code: "int gemm_k_iterations = (problem_size_k - tb_offset_A.column() + Mma::Shape::kK - 1) / Mma::Shape::kK;",
            note: "按当前分片的 K 范围除以 threadblock K tile 宽度，向上取整。",
          },
          {
            number: 271,
            code: "accumulators.clear();",
            note: "初始化该线程所持的输出累加片段。",
          },
          {
            number: 275,
            code: "mma(gemm_k_iterations, accumulators, iterator_A, iterator_B, accumulators);",
            note: "用全局输入迭代器调用选定的 threadblock MMA。",
          },
        ],
        explain:
          "在纸笔形状中 ceil(8/4)=2。两个 K tile 都对同一块输出有贡献。本课跟读所选 Mma 是 MmaPipelined、无串行 Split-K 的路径。",
        flow: ["K=8，示意块宽 4", "2 个 K tile", "累加器初值 0"],
        edge: "K 方向的分片和 M/N 上的输出块不同，增加 K 分片不会产生两个独立的最终输出矩阵。",
      },
      {
        name: "先把第一块搬到共享内存",
        file: "include/cutlass/gemm/threadblock/mma_pipelined.h",
        lines: [
          {
            number: 256,
            code: "iterator_A.load(tb_frag_A);",
            note: "从全局 A 迭代器加载线程负责的片段。",
          },
          {
            number: 262,
            code: "iterator_B.load(tb_frag_B);",
            note: "从全局 B 迭代器加载与当前 K tile 配对的片段。",
          },
          {
            number: 266,
            code: "this->smem_iterator_A_.store(transform_A_(tb_frag_A));",
            note: "将转换过的 A 片段写入当前共享内存 stage。",
          },
          {
            number: 270,
            code: "advance_smem_write_stage();",
            note: "推进下一次写入的位置，让下一块有独立的存放位置。",
          },
        ],
        explain:
          "头一个 tile 在共享内存 stage 0 就绪后，warp 可以重用 A/B 数据。其他线程也要读这些位置，因此生产和消费之间存在跨线程的数据依赖。",
        flow: ["A[0:4] 与 B[0:4]", "每线程全局片段 → shared", "stage 0 持有 tile 0"],
        edge: "本例是普通 load/store 的经典两阶段模板；不能据此断言所有 CUTLASS kernel 都使用 cp.async 或 TMA。",
      },
      {
        name: "在阶段边界建立块内同步",
        file: "include/cutlass/gemm/threadblock/mma_pipelined.h",
        lines: [
          {
            number: 277,
            code: "__syncthreads();",
            note: "这个版本 gmem_wait 的函数体执行 CTA 屏障。",
          },
          {
            number: 419,
            code: "prologue(iterator_A, iterator_B, gemm_k_iterations);",
            note: "operator() 先调用 prologue 发起初始加载和写入。",
          },
          {
            number: 422,
            code: "gmem_wait();",
            note: "进入主循环前由同一 CTA 的参与线程越过同步点。",
          },
        ],
        explain:
          "函数名并不足以判断底层同步机制。这个版本需要本块线程完成第一阶段共享内存写入，后续 warp 读共享时才能见到正确值。",
        flow: ["多线程写 stage 0", "__syncthreads()", "同一 CTA 可消费 tile 0"],
        edge: "CTA 屏障覆盖本块参与线程，无法建立相邻 CTA 之间的生产消费次序。",
      },
      {
        name: "用寄存器片段推进 warp 乘加",
        file: "include/cutlass/gemm/threadblock/mma_pipelined.h",
        lines: [
          {
            number: 349,
            code: "this->warp_tile_iterator_A_.load(warp_frag_A[(warp_mma_k + 1) % 2]);",
            note: "按局部 K 组索引，从共享内存加载下一个 A warp fragment。",
          },
          {
            number: 359,
            code: "iterator_A.load(tb_frag_A);",
            note: "指定循环位置从全局 A 迭代器预取后续 tile 的线程片段。",
          },
          {
            number: 372,
            code: "warp_mma(",
            note: "发出模板选定的 warp 级乘加。",
          },
          {
            number: 374,
            code: "warp_frag_A[warp_mma_k % 2],",
            note: "本次使用当前槽位的寄存器片段，而下一片可以预先装入另一槽。",
          },
        ],
        explain:
          "在教学标量上，tile 0 的部分和为 1+2+3+4=10；tile 1 的贡献为 5+6+7+8=26。寄存器中的 warp fragment 与共享内存的 threadblock stage 属于不同层级的缓冲。",
        flow: [
          "当前片段 + 已有 accum",
          "warp_mma 累加到同一输出",
          "第一片后 10，第二片后 36",
        ],
        edge: "生成哪条 MMA 或 SIMT 指令取决于 Operator、数据类型、架构和编译产物。",
      },
      {
        name: "轮换共享内存的两块槽位",
        file: "include/cutlass/gemm/threadblock/mma_pipelined.h",
        lines: [
          {
            number: 332,
            code: "if (warp_mma_k == Base::kWarpGemmIterations - 1) {",
            note: "在本阶段的最后一个 warp K 组执行阶段交接。",
          },
          {
            number: 335,
            code: "this->smem_iterator_A_.store(transform_A_(tb_frag_A));",
            note: "把预先装入线程寄存器的下一份 A 数据写到可用的 shared stage。",
          },
          {
            number: 340,
            code: "gmem_wait();",
            note: "同步共享阶段，让读取者获得已完成写入的数据。",
          },
          {
            number: 343,
            code: "advance_smem_stages();",
            note: "同步之后推进共享读写迭代器并处理回绕。",
          },
        ],
        explain:
          "按照 prologue 后的游标，写下一块使用另一份共享空间。本模板还保留当前 warp 片段，切换读写游标与最终完成上一片寄存器乘加并非同一个动作。先标出每个变量所在层级，才不会把读写的槽位看反。",
        flow: ["当前读 stage 0", "把 tile 1 写进 stage 1", "越过屏障后推进迭代器"],
        edge: "双缓冲能够隐藏的时间受占用、并发指令和数据到达约束，不能把“有两个槽”换算为两倍速度。",
      },
      {
        name: "把累加结果交给 epilogue",
        file: "include/cutlass/gemm/kernel/gemm.h",
        lines: [
          {
            number: 332,
            code: "Epilogue epilogue(",
            note: "构造负责输出 tile 的 epilogue 对象。",
          },
          {
            number: 351,
            code: "epilogue(output_op, iterator_D, accumulators, iterator_C);",
            note: "将 output_op、输出迭代器、累加器和源 C 交给 epilogue。",
          },
        ],
        explain:
          "选择线性输出操作时，在汇总 K 方向全部贡献后计算 D[0,0]=2×36+10=82。输出转换、布局、偏置或其他融合行为由具体 output_op 决定。",
        flow: ["accum=36，C=10", "α=2，β=1", "D=82"],
        edge: "真实线程只持有部分输出片段；这里选择一个坐标来解释 K 方向的求和与 epilogue 时机。",
      },
    ],
  },
];
