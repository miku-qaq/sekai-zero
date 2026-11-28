import type { CourseReview } from "./review-types.ts";

export const learningAudit: Record<string, CourseReview> = {
  environment: {
    standardTitle: "计算环境、设备可见性与运行时溯源",
    concepts: ["设备枚举", "工具链", "构建复现"],
    check:
      "nvidia-smi 给出驱动支持的最高 CUDA 版本，作业实际调用的 nvcc 和框架运行时可以分别来自其他版本。先记录三者，再用驱动兼容矩阵与设备计算能力核对能否运行目标二进制。",
    boundary:
      "nvidia-smi 成功只验证管理栈的一部分。调度器分配、框架运行时与 NCCL 进程组分别需要证据。",
    source:
      "https://docs.nvidia.com/datacenter/tesla/drivers/latest/cuda-toolkit-driver-and-architecture-matrix.html",
  },
  "cuda-fatbinary": {
    standardTitle: "CUDA 设备代码格式与驱动兼容性",
    concepts: ["虚拟架构", "机器码", "驱动 JIT"],
    check:
      "用 compute_80 编译并仅输出 code=sm_80，与同时输出 compute_80 PTX 的 fatbinary，前端虚拟架构相同，但 cuobjdump 查到的后备表示不同。",
    boundary:
      "即使包内有 PTX，驱动仍需支持该 PTX 版本和目标特性。强制 JIT 还会影响被加载的其他设备库。",
    source: "https://docs.nvidia.com/cuda/cuda-compiler-driver-nvcc/index.html",
  },
  pointers: {
    standardTitle: "C++ 指针、借用语义与对象生命周期",
    concepts: ["指针间接寻址", "对象寿命", "资源所有权"],
    check:
      "在数组 [8,13,21] 中把 p 写成 base+1 后再执行 *p+=2，得到 [8,15,21]。另一份仍指向首元素的 q 未改变，p−q 为 1。",
    boundary:
      "数组存活且两指针落在同一数组的合法范围内，指针相减才具有这层索引意义。尾后指针不能解引用。",
    source: "https://eel.is/c++draft/expr.add",
    extension: [
      {
        depth: "L2",
        title: "用所有者和借用者画出实际释放点",
        paragraphs: [
          "训练输入管线常把缓冲区的地址传给另一个算子。追踪释放时先写清所有者，再写清最后一个消费者，最后去找真正发生释放的位置。下面以 CPU 上的 C++17 连续容器为例，填完三个元素后用一个借用指针读取第二项。",
          "第 2 行得到容器拥有的三个 int。第 3 行只借出地址。第 4 行读取时，容器仍在作用域内、从借用起也没有发生重新分配，所以该读取合法。如果后续要把地址缓存在更长寿命的对象里，需要另行安排所有权。",
        ],
        code: {
          language: "cpp",
          source:
            "#include <vector>\nstd::vector<int> owner{8, 13, 21};\nconst int* view = owner.data();\nint second = view[1];",
        },
        table: {
          headings: ["工程事件", "要检查的关系", "可能影响的对象"],
          rows: [
            [
              "向量扩容并发生重新分配",
              "借用地址是否仍指向原存储",
              "旧 data() 与由它衍生的指针",
            ],
            ["容器析构", "谁还在持有借用", "全部元素及其地址"],
            [
              "异步设备工作尚未结束",
              "最后一次使用是否已经完成",
              "缓冲区和对它有访问权的执行流",
            ],
          ],
        },
      },
    ],
  },
  "cpu-locality": {
    standardTitle: "缓存行、访问步幅与复用距离",
    concepts: ["空间局部性", "LRU", "缓存流量"],
    check:
      "将 4×8 的 FP32 数组首址后移 4 B，按行读取的有效字节仍为 128 B，却跨过 9 个 16 B 缓存行。对齐也是访存模型的输入。",
    boundary:
      "真实 CPU 的组相联映射、预取和 TLB 均可能改变耗时。单层 LRU 的缺失计数只说明给定模型的行为。",
    source: "https://valgrind.org/docs/manual/cg-manual.html",
    extension: [
      {
        depth: "L3",
        title: "把缓存、页和 NUMA 放在三层不同的账本里",
        paragraphs: [
          "设一个冷数组有 1024×1024 个 FP32 元素，按行连续存放。走同一列时地址间隔 4096 B。在 64 B 缓存行、4 KiB 页且页对齐的模型里，前八个元素落入八条不同的缓存行和八个不同的页。按行读取前八个元素只涉及一条缓存行和一页。缓存行描述按块传送的数据，页描述地址翻译与映射的单位。",
          "要区分地址翻译和 NUMA 位置带来的影响，先固定矩阵、访问顺序、解释线程与内存页初始化方式。若系统采用首次触碰分配策略，由别的 NUMA 节点初始化页面可能让后续读取走远端。应在目标机器同时记录页大小、线程绑定、内存放置和可用的硬件事件。4 KiB 与 64 B 是这里选取的教学参数。",
        ],
        table: {
          headings: ["层级", "可独立改变的条件", "本例可检查的量"],
          rows: [
            ["缓存", "按行或按列访问", "前八次读取覆盖的行数"],
            ["地址翻译", "页大小与步幅", "访问过的独立虚拟页数"],
            ["NUMA", "初始化和执行线程的位置", "系统报告的页驻留节点与重复计时"],
          ],
        },
      },
    ],
  },
  tensors: {
    standardTitle: "PyTorch 张量视图、存储与广播反向",
    concepts: ["张量布局", "存储偏移", "广播梯度"],
    check:
      "把整数 0 至 11 排成 [3,4]，裁去第一行第一列再转置，视图偏移 5、步幅 (1,4)。tile[2,1] 读原缓冲下标 11。广播 bias=(1,−1) 后平方求和，两项 bias 梯度为 42、54。",
    boundary:
      "data_ptr() 随视图起点变化。检查共享存储时还需看底层 storage 和偏移。expand 的零步幅让多个逻辑位置重合。",
    source: "https://docs.pytorch.org/docs/2.9/tensor_view.html",
    extension: [
      {
        depth: "L2",
        title: "把 expand 看成一张线性映射，反向就能自己推出来",
        paragraphs: [
          "设 b=[b₀,b₁]，将它广播两行，按行展平后 y=[b₀,b₁,b₀,b₁]。在 y=E b 中，E 的四行依次是 (1,0)、(0,1)、(1,0)、(0,1)。每个前向输出都引用一个输入。反向给任意上游 g，应计算 Eᵀg。",
          "取 g=[1,2,3,4]，得到 db=[1+3,2+4]=[4,6]。这组不对称的探针能抓住把轴 0 和轴 1 搞反的实现。矩阵 E 用于纸笔推导，PyTorch 可以直接按扩展轴求和，无需分配一个稀疏矩阵。",
        ],
        formula: "yᵢⱼ = bⱼ\n∂L/∂bⱼ = Σᵢ ∂L/∂yᵢⱼ",
        code: {
          language: "python",
          source:
            "import torch\nb = torch.tensor([7., 8.], requires_grad=True)\ny = b.expand(2, 2)\ng = torch.tensor([[1., 2.], [3., 4.]])\n(db,) = torch.autograd.grad(y, b, grad_outputs=g)\ntorch.testing.assert_close(db, torch.tensor([4., 6.]))",
        },
      },
      {
        depth: "L3",
        title: "核查 ATen 调用前的视图契约",
        paragraphs: [
          "读线性层或 dispatcher 代码时，先核对地址指向第一个逻辑元素还是底层 storage 的开头，再核对步幅单位以及写入位置是否重叠。仅检查 shape 足以让某些错误通过所有连续输入测试。",
          "最小检查集可以是连续矩阵、非零 storage_offset 的切片、转置以及 stride=0 的广播输入。先逐元素对照一个简单参考，再看实现是否为某些布局创建显式副本。需要修改广播结果的每个位置时，先分配独立存储，例如 clone 后再写。",
        ],
      },
    ],
  },
  "mixed-precision": {
    standardTitle: "混合精度训练、损失缩放与参数更新",
    concepts: ["浮点舍入", "损失缩放", "主权重"],
    check:
      "FP16 在 1 的下侧间距为 2⁻¹¹。每次直接减 2⁻¹⁴ 后舍入会回到 1。FP32 累积 16 次后转换则得到 0.9990234375。",
    boundary:
      "即使能保存缩放后的梯度，低精度参数写回仍可能丢掉小更新。关闭更新与降低动态尺度只针对检测到的非有限梯度。",
    source: "https://arxiv.org/abs/1710.03740",
    extension: [
      {
        depth: "L3",
        title: "梯度裁剪应观察哪个单位",
        paragraphs: [
          "设真实梯度向量为 (3,4)，其 L2 范数为 5，裁剪上限为 1，正确方向为 (0.6,0.8)。若损失放大 8 倍，backward 后暂存在缓冲里的值为 (24,32)。先除以 8 再裁剪才能恢复上面的结果。若对放大后的量直接裁到 1，再除以 8，会得到 (0.075,0.1)，更新额外缩小 8 倍。",
          "一个累积窗口要维持同一尺度。PyTorch 常见顺序是多微批 scale(loss).backward()，窗口结束后对该优化器调用一次 unscale_，执行全局语义要求的梯度裁剪，再 scaler.step 与 scaler.update。若切分参数导致梯度分布在多卡，全局范数还需对不同逻辑分片的平方和进行规约，重复副本不能多算。",
        ],
        formula: "g_clip = g × min(1, τ / ||g||₂)　（g≠0，τ 为裁剪阈值）",
      },
    ],
  },
  "decoder-block": {
    standardTitle: "因果解码器、分组查询注意力与缓存等价",
    concepts: ["因果掩码", "GQA", "张量形状", "权重绑定"],
    check:
      "历史有一个位置时，再送入两枚 token，新查询对三列键的可见行是 [1,1,0]、[1,1,1]。只拿新块内行号作三角掩码会漏掉允许的历史。",
    boundary:
      "此 584 参数示例无额外末端归一化，且只存两个 KV 头。改变模型配置后，参数量与缓存布局须重新计算。",
    source: "https://aclanthology.org/2023.emnlp-main.298/",
    extension: [
      {
        depth: "L3",
        title: "用一行注意力检查反向中的权重竞争",
        paragraphs: [
          "只看一个 query，对两枚可见 token 的 logits 为 (0,ln3)，softmax 权重是 (1/4,3/4)，两个标量 V 为 (2,6)。输出 z=5。取上游 dz=1，可得对两个 value 的梯度分别为 1/4 与 3/4。对第 i 个 logit 的导数则为 pᵢ(vᵢ−z)，得到 (−0.75,+0.75)。",
          "这两项相加为零，因为给所有 logits 同时加常数不会改变 softmax。将第二位置掩掉后，输出恒为 v₀，两个 logit 的梯度都为零。这个反例能检验屏蔽究竟生效在归一化之前还是之后。",
        ],
        formula: "∂pⱼ/∂sᵢ = pⱼ(δᵢⱼ−pᵢ)\n∂z/∂sᵢ = Σⱼ vⱼpⱼ(δᵢⱼ−pᵢ) = pᵢ(vᵢ−z)",
      },
    ],
  },
  "tokenizer-bpe": {
    standardTitle: "字节级 BPE、优先级与可逆解码",
    concepts: ["字节编码", "子词合并", "序列长度"],
    check:
      "依次允许 (a,b)、(ab,a)，输入 ababa 先变为 [ab,ab,a]，再得到 [ab,aba]。完整字节串能恢复原文，单个 token 未必是有效 UTF-8。",
    boundary:
      "两条规则是教学词表。实际模型还有预分词、特殊 token 和正规化约定，不能直接搬用这里的序列长度。",
    source: "https://github.com/openai/gpt-2/blob/master/src/encoder.py",
  },
  "embedding-tie": {
    standardTitle: "词嵌入、输出投影与权重绑定",
    concepts: ["查表", "权重共享", "梯度累加"],
    check:
      "输出侧以 h=(1,2) 和三行 (1,0)、(0,2)、(1,1) 点积，得到 [1,4,3]。共享参数的梯度等于查表路径和输出路径的逐元素和。",
    boundary:
      "两张表即使初始数值相同，也可能是独立可训练参数。需检查同一 Parameter 身份及优化器登记方式。",
    source: "https://aclanthology.org/E17-2025/",
    extension: [
      {
        depth: "L3",
        title: "用两张独立表审计共享梯度",
        paragraphs: [
          "取同一份初值 E，分别构造输入表 A 和输出表 B。以 A 查一个 ID，再用 B 得到 logits，记这条损失对两块参数的梯度为 G_A 和 G_B。在绑定版本中让两个使用点引用同一个 E，链式法则给出 G_E=G_A+G_B。相比只验证两次前向值相等，这个检查能抓住“复制了初值却没有共享参数”的实现。",
          "若词 2 未出现在输入，它在 G_A 的对应行可为零，G_B 的对应行仍会收到 softmax 的负类贡献。比较时要用相同初值、标签、数值类型和 loss reduction。还要固定是否合并重复输入的行。",
        ],
        code: {
          language: "python",
          source:
            "import torch\nimport torch.nn.functional as F\ne = torch.eye(3, dtype=torch.double).requires_grad_()\na = e.detach().clone().requires_grad_()\nb = e.detach().clone().requires_grad_()\ndef objective(source, target):\n    return F.cross_entropy(source[[1]] @ target.T, torch.tensor([0]))\nga, gb = torch.autograd.grad(objective(a, b), (a, b))\n(ge,) = torch.autograd.grad(objective(e, e), e)\ntorch.testing.assert_close(ge, ga + gb)",
        },
      },
    ],
  },
  "rotary-position": {
    standardTitle: "旋转位置编码与缓存位置偏移",
    concepts: ["位置编码", "相对位移", "逻辑位置"],
    check:
      "用每步 90° 的二维例子，位置 2 的查询 (1,0) 旋转为 (−1,0)，位置 1 的键 (0,1) 同样旋至 (−1,0)，点积为 1。重置查询位置会得到 −1。",
    boundary:
      "教学频率固定。实际头维不同坐标对的频率不同。缓存移动、更换物理页时应保留原有逻辑位置。",
    source: "https://arxiv.org/abs/2104.09864",
  },
  "gated-ffn": {
    standardTitle: "门控前馈网络与中间维切分",
    concepts: ["SwiGLU", "参数预算", "张量并行"],
    check:
      "忽略偏置且模型宽 H 不变，两矩阵 FFN 的 2HF 参数与三矩阵 SwiGLU 的 3HFg 匹配时 Fg=2F/3。F=3072 对应 2048，TP=4 可各持 512 个中间特征。",
    boundary:
      "对齐、宽度取整、额外偏置会改变精确预算。gate 与 up 必须在每个分片上选取对应的中间通道。",
    source: "https://arxiv.org/abs/2002.05202",
  },
  "residual-jacobian": {
    standardTitle: "残差连接与 Pre-Norm、Post-Norm 雅可比",
    concepts: ["残差路径", "归一化", "雅可比"],
    check:
      "无归一化的标量例子 y=x−0.5x 给每层 0.5 的导数，三层总导数为 0.125。显式捷径并不固定梯度大小。",
    boundary:
      "对向量网络应保留矩阵乘法顺序，J_N(I+J_F) 与 I+J_FJ_N 的差异不能用标量交换次序解释。",
    source: "https://arxiv.org/abs/2002.04745",
  },
  "attention-variants-mla": {
    standardTitle: "多头、分组查询与潜变量注意力的缓存表示",
    concepts: ["MHA", "GQA", "MLA", "旋转位置编码"],
    check:
      "按示例配置，8 个宽 8 的 KV 头每 token 保存 128 标量，减少为 2 个头后为 32 标量。潜变量宽 12 加共享位置键宽 4 则为 16 个。",
    boundary:
      "最后一种数值依赖指定低秩结构与实际缓存表示。模型投影和位置分量仍需要参与解码。",
    source: "https://arxiv.org/abs/2405.04434",
  },
  "reverse-autograd": {
    standardTitle: "动态图反向模式、VJP 与叶子梯度累积",
    concepts: ["自动微分", "向量雅可比积", "损失归一化"],
    check:
      "L=(x²)²+x² 在 x=2 的导数为 36。重建前向后第二次 backward 得到累积梯度 72。清空 .grad 后重新反向回到 36。",
    boundary:
      "保存前向值、保留非叶梯度和跨步累加叶梯度是三种不同状态。保留图不能代替设计累积窗口的分母。",
    source: "https://docs.pytorch.org/docs/2.9/notes/autograd.html",
    extension: [
      {
        depth: "L3",
        title: "用 autograd.Function 验证你实现的是 VJP",
        paragraphs: [
          "写一个输入在两条输出支路中复用的例子。令 y=(x²,3x)，取 x=2，再让调用者送入上游 v。若只测试 v=(1,1)，调换两个上游分量仍会得到相同结果。用 v=(1,−2) 得到 −2，用 v=(0,1) 则只留下线性支路，得到 3。",
          "下面的自定义算子将两份输出堆为最后一维。forward 保存 x 供反向复用。backward 从 ctx 取出 x，将上游梯度沿最后一维拆开，再把两条路径的贡献加在输入上。gradcheck 使用 double 与有限差分独立校验这个 backward。",
        ],
        code: {
          language: "python",
          source:
            "import torch\nclass Branch(torch.autograd.Function):\n    @staticmethod\n    def forward(ctx, x):\n        ctx.save_for_backward(x)\n        return torch.stack((x.square(), 3*x), dim=-1)\n    @staticmethod\n    def backward(ctx, grad):\n        (x,) = ctx.saved_tensors\n        return 2*x*grad[..., 0] + 3*grad[..., 1]\nx = torch.tensor([2., -1.], dtype=torch.double, requires_grad=True)\nassert torch.autograd.gradcheck(Branch.apply, (x,))",
        },
        table: {
          headings: ["故障", "能暴露它的输入", "检查哪条关系"],
          rows: [
            ["误把反向写成逐元素平方", "非单位上游 v", "VJP 对 v 应线性"],
            ["漏掉第二个输出", "v=(0,1)", "输入梯度应为 3"],
            [
              "把中间值就地改写",
              "检查保存的 x 和版本计数",
              "反向使用的是这轮前向的输入",
            ],
          ],
        },
      },
    ],
  },
  "lm-training-step": {
    standardTitle: "语言建模的标签对齐与交叉熵更新",
    concepts: ["自回归目标", "交叉熵", "优化器更新"],
    check:
      "零权重三词 bigram 模型对四个有效目标的平均损失为 ln3。输入 0 出现两次且两次目标均为 1，第 0 行平均梯度为 (1/6,−1/3,1/6)。",
    boundary:
      "有 padding 或拼接文档时要显式确定有效目标，句尾是否可预测下一句由数据设计决定。",
    source:
      "https://docs.pytorch.org/docs/2.9/generated/torch.nn.CrossEntropyLoss.html",
    extension: [
      {
        depth: "L2",
        title: "从单个标签推导交叉熵对 logits 的梯度",
        paragraphs: [
          "令目标词为 t，单样本损失可写成 L=log Σⱼexp(zⱼ)−zₜ。第一项对 zᵢ 的导数是 softmax(z)ᵢ，第二项给目标位置减 1。故所有词的梯度相加为零。这与 logits 同时平移不改变概率的性质吻合。",
          "三个 logits 都为零、目标为词 1 时，梯度为 (1/3,−2/3,1/3)。若四个有效位置取 mean，每个位置先乘 1/4。随后按查表的上下文 ID 把各位置梯度加回相同行。这个顺序解释了为什么先对每句话单独求均值再平均，会在句长不同的情况下改变学习目标。",
        ],
        formula: "∂L/∂zᵢ = exp(zᵢ) / Σⱼexp(zⱼ) − 1[i=t]",
      },
    ],
  },
  "pytorch-ddp": {
    standardTitle: "PyTorch DDP 的梯度同步与全局 token 均值",
    concepts: ["数据并行", "计数规约", "梯度缩放"],
    check:
      "两 rank 本地梯度和分别为 2 和 58，计数为 1 和 3。全局逐 token 均值为 15，而直接平均局部均值会得到 32/3。",
    boundary:
      "本推导假定全组参与且使用 DDP 默认除数。自定义通信 hook 或 uneven-input join 需重新核对除数和集体操作次序。",
    source:
      "https://docs.pytorch.org/docs/2.9/generated/torch.nn.parallel.DistributedDataParallel.html",
    extension: [
      {
        depth: "L3",
        title: "两个训练进程怎样对一次参数更新达成一致",
        paragraphs: [
          "把一个累积窗口画成下表。两卡两微批的有效数分别是 [[1,3],[0,4]]，总计 C=8。为便于核对，让局部的逐 token 平均梯度为 [[4,2],[0,10]]。全局参考是 (1×4+3×2+0+4×10)/8=6.25。DDP 默认平均两卡，所以每微批局部均值的反向权重须为 2c/8。",
          "rank 0 先积累 0.25×4+0.75×2=2.5，rank 1 积累 0+1×10=10。两卡再取平均回到 6.25。有效数为零的微批先构造连到模型的零损失，避免对空集合求 mean。整组 C=0 时各 rank 应一致跳过更新。",
          "实际使用 no_sync() 时，将此前微批的前向和反向都放入该上下文，最终的微批正常前向、反向再 step。核对默认除数、是否替换通信 hook、是否真的只更新了一次，然后再让 profiler 看分桶时序。",
        ],
        table: {
          headings: ["rank", "微批有效数", "局部均值的反向系数", "该 rank 累积梯度"],
          rows: [
            ["0", "1、3", "0.25、0.75", "2.5"],
            ["1", "0、4", "0、1", "10"],
            ["全组", "8", "DDP 求均值", "6.25"],
          ],
        },
        formula: "g = (1/D) Σᵣ Σₘ (D·cᵣₘ/C) gᵣₘ，C = Σᵣ Σₘ cᵣₘ",
      },
    ],
  },
  "ddp-buckets": {
    standardTitle: "DDP Reducer 分桶、就绪顺序与通信尾部",
    concepts: ["梯度桶", "计算通信重叠", "关键路径"],
    check:
      "四份梯度就绪于 2、4、7、9 ms。速率 1 MiB/ms、每桶启动 1 ms 时，1、2、4 MiB 桶最后完成于 11、12、14 ms。提高启动代价可逆转排序。",
    boundary:
      "真实多 rank 中本地桶就绪只表示本地可发起通信。完成还受最慢参与方和底层资源影响。",
    source: "https://docs.pytorch.org/docs/2.9/notes/ddp.html",
    extension: [
      {
        depth: "L3",
        title: "把 rank 的就绪偏斜加进同一张时间线",
        paragraphs: [
          "两卡训练，桶 A 在两卡分别于 2、5 ms 就绪，桶 B 分别于 4、6 ms 就绪。假定所有 rank 按 A、B 顺序调用、每桶通信时长 3 ms 且只能串行使用一条通信资源。A 的全组最早可算时间为 5 ms，到 8 ms 完成。B 局部早在 6 ms 全部就绪，仍须等至 8 ms 才开始，11 ms 结束。",
          "日志里某个 rank 在 2 ms 发起 collective，和全组在 5 ms 才能完成会合可以同时成立。排查问题要给 ready、enqueue、设备开始与设备完成分别打点。不同主机时间轴需要对齐。仅取每卡独立测量的最长 kernel，不能恢复跨卡依赖。",
        ],
        table: {
          headings: ["桶", "r0/r1 局部就绪", "全组通信区间", "说明"],
          rows: [
            ["A", "2 / 5 ms", "5～8 ms", "等较慢的梯度产生"],
            ["B", "4 / 6 ms", "8～11 ms", "等通信资源腾出"],
          ],
        },
      },
    ],
  },
  "kv-cache": {
    standardTitle: "KV 缓存分页、地址转换与内部碎片",
    concepts: ["分页分配", "逻辑地址", "容量规划"],
    check:
      "32 层、8 个 KV 头、头宽 128、BF16 的每位置 KV 为 128 KiB。17 和 31 两条请求在 16 槽页中合用 4 页，尾部的 16 个空槽共 2 MiB。",
    boundary: "给定字节数不含页表、工作区及分配器预留。前缀共享时应按不同物理页计费。",
    source: "https://arxiv.org/abs/2309.06180",
  },
  "prefill-decode": {
    standardTitle: "预填充、逐词解码与请求时延分解",
    concepts: ["预填充", "算术强度", "首词延迟"],
    check:
      "8→16 的 BF16 线性层一次处理四行是 1024 FLOP，理想流量 448 B。若分四次执行且权重不驻留，则需 1216 B，运算数仍相同。",
    boundary:
      "同一 M 行的线性层形状可在 prefill 与批量 decode 中出现。完整注意力访问历史长度的代价另算。",
    source: "https://arxiv.org/abs/2211.05102",
  },
  "continuous-batching": {
    standardTitle: "迭代级连续批处理与请求准入",
    concepts: ["调度", "迭代级批处理", "KV 预留"],
    check:
      "教学调度中两请求各需 5 行上界，容量为 10 时可同批。容量降为 9 即使 token 预算尚有余量，也必须等待前一请求释放。",
    boundary: "实际引擎可以按需分页、抢占和重算。模拟轮数不能直接换算为真实延迟。",
    source: "https://www.usenix.org/conference/osdi22/presentation/yu",
  },
  "quantized-linear": {
    standardTitle: "分组仿射权重量化与打包存储",
    concepts: ["低比特权重", "量化尺度", "元数据"],
    check:
      "假设每组保存 2 B 尺度与 1 B 零点，独立字节对齐的 3 个和 2 个四位权重需 (3+2)+(3+1)=9 B。",
    boundary:
      "组内奇数个权重会留下半字节填充。零点格式、对齐粒度和后端解包方式都可能改变真实存储。",
    source: "https://onnx.ai/onnx/operators/onnx__QuantizeLinear.html",
  },
  "speculative-decoding": {
    standardTitle: "投机解码的接受、拒绝与保分布采样",
    concepts: ["候选验证", "拒绝采样", "条件接受率"],
    check:
      "共同接受的概率质量为 Σmin(p,q)，拒绝后按 (p−q) 的正部重新归一化。若 p 只支持 C 而 q 只支持 A，验证交付一个 C 后结束本轮。",
    boundary:
      "当接受质量为 1，拒绝分支不可达，无需除以零。有限输出上限与 EOS 也会截断额外候选。",
    source: "https://proceedings.mlr.press/v202/leviathan23a.html",
  },
  "sampling-policy": {
    standardTitle: "温度缩放、核采样与概率归一化",
    concepts: ["softmax", "Top-p", "离散分布"],
    check:
      "原概率 [0.5,0.3,0.2] 在 T=0.5 时先平方再归一化，首项为 25/38。在 T=1、p=0.75 时保留前两项，条件概率为 0.625 和 0.375。",
    boundary:
      "保留达到阈值的整项。并列次序和浮点舍入会影响截断边界。概率为零的项应始终没有抽取质量。",
    source: "https://arxiv.org/abs/1904.09751",
  },
  "inference-tp": {
    standardTitle: "张量并行推理与分片词表决策",
    concepts: ["张量并行", "部分和", "词表切分"],
    check:
      "两个 rank 的部分和 (2,8)、(15,6) 相加为 (17,14)，偏置 (1,−1) 加一次得到 (18,13)。每个 rank 各加偏置会重复。",
    boundary:
      "跨分片取全局最大值足以做有统一 tie-break 的贪心。按概率采样还要合并分片归一化信息。",
    source: "https://arxiv.org/abs/1909.08053",
  },
  "inference-pipeline": {
    standardTitle: "流水线并行推理与自回归依赖",
    concepts: ["流水线", "稳态吞吐", "请求独立性"],
    check:
      "阶段用时 3 和 5 ms，四份独立输入在 8、13、18、23 ms 完成。两阶段改为各 4 ms 后最后一份提前至 20 ms，单份仍需 8 ms。",
    boundary:
      "同一请求下一词依赖本轮最终采样。无其他就绪工作时不能按照独立工作的吞吐公式估时。",
    source: "https://docs.vllm.ai/en/v0.10.2/serving/parallelism_scaling.html",
  },
  "replica-expert-serving": {
    standardTitle: "推理副本、专家并行与缓存亲和性",
    concepts: ["数据副本", "专家路由", "跨节点载荷"],
    check:
      "路由矩阵 [[3,1],[2,2]] 的远端副本为 3，两个目的实际收到 5 和 3 份。隐藏宽 1024 的 BF16 每份 2 KiB，单向 dispatch 净载荷为 6 KiB。",
    boundary:
      "请求入口均衡无法保证每层专家的 token 均衡。combine、索引、padding 和缓存迁移均需另计。",
    source: "https://docs.vllm.ai/en/v0.10.2/serving/data_parallel_deployment.html",
  },
  "multinode-serving": {
    standardTitle: "多节点推理的拓扑映射与阶段边界",
    concepts: ["节点内 TP", "跨节点 PP", "链路共享"],
    check:
      "对 B=8、H=4096 的 BF16 隐藏状态，单份完整激活为 65,536 B。若两发送者各传一半，共享 10 GB/s 有效瓶颈，光载荷至少约 6.55 μs。",
    boundary:
      "若阶段间复制发送完整结果，或两个端口具有独立带宽，发送量与瓶颈均需按实际实现重算。",
    source: "https://docs.vllm.ai/en/v0.10.2/serving/parallelism_scaling.html",
  },
  "deployment-rehearsal": {
    standardTitle: "vLLM 本地服务启动、请求验证与容量检查",
    concepts: ["模型修订", "API 验证", "上下文预算"],
    check:
      "当模型长度上限 1024、实际提示已占 1000 个 token，单请求最多再分配 24 个位置。启动脚本与客户端应在各自终端运行。",
    boundary:
      "聊天模板和特殊 token 可扩大输入，finish_reason 与实际输出长度要一起查。输入的字符数不能代替模型 token 数。",
    source: "https://docs.vllm.ai/en/v0.10.2/serving/openai_compatible_server.html",
  },
  "serving-ablation": {
    standardTitle: "推理加速选项的配对消融与质量评测",
    concepts: ["消融实验", "草稿验证", "AWQ"],
    check:
      "基线 8 ms/词，验证一轮成本 18 ms，平均有效新增词数须大于 2.25 才缩短摊销时间。恰好 2.25 仅持平。",
    boundary:
      "量化可能改变目标模型分布。比较投机方法时应固定对应目标模型、采样、负载和输出口径。",
    source: "https://docs.vllm.ai/en/v0.10.2/features/spec_decode.html",
  },
  "prefix-radix-cache": {
    standardTitle: "前缀缓存与压缩前缀树",
    concepts: ["公共前缀", "压缩树", "缓存复用"],
    check:
      "缓存 (7,8,9,3) 与 (7,8,4,2) 时公共压缩边为 (7,8)，查询 (7,8,9,6) 最长匹配 3，查询 (8,9,3) 匹配 0。",
    boundary:
      "内容相同但位于请求中段的后缀无法直接复用。兼容模型、位置与页块完整性同样影响物理命中。",
    source: "https://arxiv.org/abs/2312.07104",
  },
  "paged-attention-cow": {
    standardTitle: "分页注意力的写时复制与引用计数",
    concepts: ["共享页", "写时复制", "物理页映射"],
    check:
      "两个请求共享部分填满的尾页。一个分支写入前先复制已有有效位置，原页引用从 2 降到 1，新页引用为 1。另一分支随后可原地追加。",
    boundary: "已满共享页只读时无需复制，追加可分配新页。页共享不改变注意力可见位置。",
    source: "https://arxiv.org/abs/2309.06180",
  },
  "prefill-token-budget": {
    standardTitle: "分块预填充与每轮 token 预算",
    concepts: ["调度预算", "解码间隔", "首词延迟"],
    check:
      "每轮固定与 decode 共占 4 tick，单提示 token 增加 1 tick。若相邻输出间隔上限 7，可将 10 个提示位置按 3、3、3、1 处理，累计 26 tick。",
    boundary:
      "块上限同时受可用 token 配额、缓存和延迟要求约束。真实批中的每个 token 耗时不必相同。",
    source: "https://www.usenix.org/conference/osdi24/presentation/agrawal",
  },
  "graph-capture-sampling": {
    standardTitle: "CUDA Graph 重放、批量桶与解码采样",
    concepts: ["图捕获", "静态缓冲", "形状填充"],
    check:
      "捕获桶为 1、2、4、8、16 时，7 条请求可使用 8 桶，9 条则需 16 桶。真实行的槽映射、掩码和输出切片须与本轮元数据相符。",
    boundary:
      "旧图绑定的地址不会随 Python 变量重新赋值而自动替换。重放的算子集合由具体引擎实现决定。",
    source:
      "https://docs.nvidia.com/cuda/cuda-programming-guide/04-special-topics/cuda-graphs.html",
  },
  "vllm-diagnostics": {
    standardTitle: "vLLM 请求生命周期与积压诊断",
    concepts: ["请求队列", "运行指标", "延迟归因"],
    check:
      "在无取消和失败、起点无积压时，累计到达 18、完成 7 表示在途 11。若其中等待 7 且只有等待、执行两种状态，则运行数为 4。",
    boundary: "真实服务应单列失败、取消和其他状态，比较相同时间窗的累计量和瞬时量。",
    source: "https://docs.vllm.ai/en/v0.10.2/design/metrics.html",
  },
  "nano-engine-lifecycle": {
    standardTitle: "nano-vLLM 引擎入口、生成循环与完成顺序",
    concepts: ["引擎循环", "请求编号", "完成重排"],
    check:
      "固定提交中 generate 反复调用 step。两个请求即便按 1、0 顺序完成，最终返回仍按序列编号恢复。step 只收集已终止的序列。",
    boundary: "用离线 generate 的返回时刻无法推断客户端何时看到首个流式 token。",
    source:
      "https://github.com/GeeeekExplorer/nano-vllm/blob/bb823b3e06983d71485a8e1f23715ebd87d98ef8/nanovllm/engine/llm_engine.py#L49",
  },
  "nano-scheduler": {
    standardTitle: "nano-vLLM 调度器的准入、抢占与轮次",
    concepts: ["token 预算", "调度状态", "抢占"],
    check:
      "固定提交的 schedule 对首条可分块的 prefill 与同一轮后续请求采用不同准入分支。若后续请求需要两格而仅余一格，不能只由剩余格数推断必会接纳。",
    boundary:
      "要读该 commit 的 waiting、running 和 free-block 条件。不同 vLLM 实现的同名策略不能互换。",
    source:
      "https://github.com/GeeeekExplorer/nano-vllm/blob/bb823b3e06983d71485a8e1f23715ebd87d98ef8/nanovllm/engine/scheduler.py#L25",
  },
  "nano-block-manager": {
    standardTitle: "nano-vLLM 物理块管理与完整前缀匹配",
    concepts: ["块分配", "引用计数", "前缀哈希"],
    check:
      "固定版 can_allocate 按 range(seq.num_blocks−1) 查可复用前缀。长度 255、块宽 256 时循环为空，因此相同旧请求也不能直接跳过 255 个位置。",
    boundary:
      "空闲页可仍含可匹配内容，直到被覆盖。只看引用计数无法判断是否仍有可复用数据。",
    source:
      "https://github.com/GeeeekExplorer/nano-vllm/blob/bb823b3e06983d71485a8e1f23715ebd87d98ef8/nanovllm/engine/block_manager.py#L58",
  },
  "nano-model-runner": {
    standardTitle: "nano-vLLM 变长批元数据与 KV 槽映射",
    concepts: ["执行器", "累计序列长度", "槽映射"],
    check:
      "块宽 256 时，物理块 7 的第零槽为 1792。替换逻辑页的物理去向只改变槽位数组，逻辑位置和 cu_seqlens_q、cu_seqlens_k 保持不变。",
    boundary:
      "位置、逻辑长度、物理地址分别决定旋转、可见上下文和写入地址。三者误换仍可能得到形状正确的张量。",
    source:
      "https://github.com/GeeeekExplorer/nano-vllm/blob/bb823b3e06983d71485a8e1f23715ebd87d98ef8/nanovllm/engine/model_runner.py#L129",
  },
  "smoothquant-w8a8": {
    standardTitle: "SmoothQuant 的逐通道等价变换与 W8A8",
    concepts: ["通道尺度", "量化误差", "校准分布"],
    check:
      "令 x' = x/s，w' = s·w，缩放非零时每个通道乘积保持不变。x'=[2,2]、w'=[4,4] 在量化前点积仍为 16。",
    boundary: "等价性属于精确算术中的变换。舍入、饱和与校准分布变化可改变低精度输出。",
    source: "https://proceedings.mlr.press/v202/xiao23c.html",
  },
  "quantized-kv-cache": {
    standardTitle: "KV 缓存量化、残余窗口与元数据",
    concepts: ["低比特缓存", "窗口", "量化粒度"],
    check:
      "4096 位置、每位置 65536 标量，全部 FP16 为 512 MiB。前 3968 个位置用 2 bit，后 128 个保留 FP16，纯载荷为 62+16=78 MiB。",
    boundary:
      "再按每 64 标量 4 B 元数据会多 15.5 MiB。假定分组只用于账本，并非 KIVI 的实际打包布局。",
    source: "https://arxiv.org/abs/2402.02750",
  },
  "fp4-fp8-formats": {
    standardTitle: "微缩放浮点格式与分块尺度开销",
    concepts: ["低精度浮点", "E2M1", "块尺度"],
    check:
      "对于 1024 个标量，MXFP4 按每 32 个共享一个尺度得到 512+32=544 B。NVFP4 一维布局每 16 个共享一个尺度，并存储一次全局尺度，共 512+64+4=580 B。",
    boundary:
      "Transformer Engine 的 NVFP4 权重还支持 16×16 二维尺度块，不能套用一维计数。对齐、转置副本和张量边界也会改变实际占用。",
    source:
      "https://docs.nvidia.com/deeplearning/transformer-engine/features/low_precision_training/nvfp4/nvfp4.html",
  },
  "gptq-awq": {
    standardTitle: "GPTQ 与 AWQ 的校准目标及权重误差",
    concepts: ["二阶矩", "激活感知", "分组量化"],
    check:
      "对误差向量 (0.2,0)、(0,0.4)，均匀权重下前者误差平方和更小。用 diag(9,1) 衡量输出误差则分别为 0.36 和 0.16，排序翻转。",
    boundary:
      "XᵀX 是未中心化的二阶量。只有对输入去均值、采用相应归一化时才可称样本协方差。",
    source: "https://arxiv.org/abs/2210.17323",
  },
  "draft-model-families": {
    standardTitle: "草稿模型、无模型提议与多步候选",
    concepts: ["条件接受率", "草稿来源", "期望产出"],
    check:
      "连续三位置的条件通过率为 0.9、0.5、0.2 时，到达概率分别为 0.9、0.45、0.09，含补充词的一轮期望产出为 2.44。",
    boundary:
      "第三位置准确率必须在前两位通过的条件下统计。树形候选需按实际验证路径估算。",
    source: "https://arxiv.org/abs/2401.10774",
  },
  "disaggregated-prefill": {
    standardTitle: "预填充与解码解耦的 KV 传输瓶颈",
    concepts: ["阶段解耦", "跨设备传输", "排队稳定性"],
    check:
      "每请求交付 512 MiB，32 GiB/s 链路只算净载荷用时至少 15.625 ms。持续 80 req/s 要求 40 GiB/s，超过链路给出的能力。",
    boundary:
      "覆盖一次传输时间无法消除长期到达率过高造成的积压。预填充、解码池与链路三个瓶颈要分别测量。",
    source: "https://www.usenix.org/conference/osdi24/presentation/zhong-yinmin",
  },
  "edge-inference": {
    standardTitle: "端侧推理的峰值内存、委托执行与能耗",
    concepts: ["执行分区", "峰值内存", "能量基线"],
    check:
      "20 秒生成 100 token，整机平均 4 W、空闲参考 1 W。总能耗 0.8 J/token，扣空闲增量能耗 0.6 J/token。",
    boundary:
      "空闲状态、设备温度和计量区间需一致。图的委托分区与跨分区复制会改变真实时延。",
    source: "https://docs.pytorch.org/executorch/stable/intro-how-it-works.html",
  },
  "serving-goodput": {
    standardTitle: "联合服务目标与有效请求吞吐",
    concepts: ["服务目标", "有效吞吐", "负载阶梯"],
    check:
      "观察窗 2 s 内到达 5 条、完成 4 条，若其中 2 条同时满足首词与逐词约束，则该窗合格吞吐为 1 req/s，而完成吞吐为 2 req/s。",
    boundary:
      "观测窗口的达标率与持续负载下满足某分位约束的服务容量不同，需交代口径及未完成请求处理。",
    source: "https://www.usenix.org/conference/osdi24/presentation/zhong-yinmin",
  },
};
