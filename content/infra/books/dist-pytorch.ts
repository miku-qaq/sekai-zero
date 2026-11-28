import { moduleChapter } from "./dist-bridges.ts";
import type { Book } from "./types.ts";
import { autograd, ddpTrail, doc, lab, projectB, torchDoc } from "./dist-sources.ts";

export const pytorchBook: Book = {
  id: "pytorch",
  title: "PyTorch 原理与框架内部实现",
  domain: "机器学习系统",
  project: "training",
  intro:
    "从一个张量的第六个元素出发，沿一次真实的语言模型更新前进。先把数据、运算、梯度和状态写清楚，最后才让另一进程加入。贯穿本书的模型是 Project B 的单层因果解码器。",
  outcome:
    "能用一张按元素推导的参考表检查训练循环，定位错位的标签、错误的损失分母、覆盖的梯度和过早的通信。",
  parts: [
    {
      title: "张量、执行与求导",
      chapters: [
        {
          id: "storage-and-dispatch",
          title: "从地址到张量运算",
          lead: "神经网络的第一行通常只是创建一块数据。要判断后面的转置为什么有时很便宜，我们先给每个元素找到一个住址。",
          concepts: ["Storage", "strides", "ATen", "dispatch key", "广播"],
          sections: [
            {
              title: "让六个数字拥有形状",
              paragraphs: [
                "假设一段连续 FP32 存储从字节地址 1000 开始，顺次放入 0 到 5。视图给这段存储附上两个轴，形状 [2,3] 表示两行三列。元素步长 [3,1] 指行号加一要跳过三个元素。以零为起点，(1,2) 对应地址 1000+4×(3+2)=1020。存储偏移以元素为单位，可以让一个较小的视图从中间开始。",
                "交换两个维度时，形状变成 [3,2]，步长变成 [1,3]。新视图中的 (2,1) 同样落在 1020。现在可以区分三件事：转置改变索引解释，复制产生独立存储，设备转移在不同设备上建立对应数据。若后续内核要求特定布局，它可能承担连续化的代价。",
              ],
              table: {
                headings: ["操作", "形状、步长", "访问结果"],
                rows: [
                  ["x = arange(6).reshape(2,3)", "[2,3]；[3,1]", "x[1,2]=5"],
                  ["y = x.T", "[3,2]；[1,3]", "y[2,1]=5"],
                  ["z = y.contiguous()", "[3,2]；[2,1]", "值相同，新布局"],
                ],
              },
            },
            {
              title: "一个 Python 加号怎样找到实现",
              paragraphs: [
                "设在 [2,3] 张量每一行加上 [3] 的偏置 b。从最右轴起对齐，缺少的行轴可视作长度 1，逻辑上用相同的 b[j] 服务两行，无须先建出两份 b。相反，给 [2,3] 加 [2] 时最后一轴既不相等也没有 1，程序在生成正确结果前就应报告形状不匹配。",
                "调用 torch.add 时，框架先认出这是哪个算子及其接口类型，调度器结合参数的 dispatch keys 和线程上下文选择注册的实现或包装层。自动微分层可以记录反向所需的信息并继续向下调度。CPU 与 CUDA 可能选择完全不同的内核。x.device、x.dtype 和 x.stride() 是检验路线的观测量，只看 Python 调用名推不出实际 kernel 数量。",
              ],
            },
            {
              title: "区分存储共享和值相等",
              paragraphs: [
                "下面只改 y 的一个位置，同时查看三个张量。再用 y.reshape(-1) 做实验。reshape 会在布局允许时返回视图，必要时复制，因此调用者若依赖别名，必须检查约束或者显式选择所需操作。用 data_ptr 判断包含偏移的子视图是否共享底层存储也容易误判。",
              ],
              code: {
                language: "python",
                source:
                  "import torch\nx = torch.arange(6, dtype=torch.float32).reshape(2, 3)\ny = x.T\nz = y.contiguous()\ny[2, 1] = 41\nassert (x[1, 2].item(), z[2, 1].item()) == (41, 5)\nprint(y.shape, y.stride(), y.storage_offset())",
              },
            },
          ],
          summary:
            "张量由数值存储和解释存储的元数据共同组成。下一章把同一张量送进多条运算路径，检查框架还要记住什么。",
          exercise: {
            question: "对 x[:,1:] 取形状、步长和首元素的字节地址。",
            answer:
              "形状 [2,2]，元素步长 [3,1]，storage_offset=1，首元素地址为 1004。第二行首元素是 1016。",
          },
          task: "运行三行视图构造并打印 stride 和指针。删掉 contiguous 后重做一次写入，预测第三个张量中哪一项改变。",
          lessons: ["tensors", "pointers", "fusion-legality"],
          sources: [
            torchDoc("PyTorch 2.9 · Tensor Views", "tensor_view.html"),
            doc(
              "PyTorch · dispatcher 与后端注册",
              "https://docs.pytorch.org/tutorials/advanced/dispatcher.html",
            ),
          ],
        },
        {
          id: "reverse-graph",
          title: "沿运算图返回每一份梯度",
          lead: "前一章的 tensor 描述在哪里读数据。训练还需要回答另一个问题：若输出误差变化一点，每个输入要分担多少？用一个能手算的分叉图开始。",
          concepts: ["链式法则", "向量雅可比积", "叶子张量", "saved tensor"],
          sections: [
            {
              title: "从一次扰动推回输入",
              paragraphs: [
                "取 x=3，w=2，u=wx，L=u²+x。沿前向依次得到 u=6，L=39。若 u 增加极小的 δ，u² 增量的一阶部分为 2uδ，因此反向的第一封消息是 dL/du=12。乘法对 x 的局部变化率为 w，对 w 为 x。这条路分别给 x 带回 24、给 w 带回 36。还有 x 直接进入 L 的那条边再贡献 1，所以 dL/dx=25。",
                "反向是把下游的梯度按局部雅可比的转置传回。即使输出是一百万维，通常也无须构造完整雅可比矩阵。PyTorch 的 backward 对标量损失默认从 1 出发；非标量需要指定从哪个输出方向传回，例如用指定的上游向量做内积。",
              ],
              formula: "dL/dx = (dL/du)(du/dx) + 1 = 12×2 + 1 = 25",
            },
            {
              title: "谁保存历史，谁得到 grad",
              paragraphs: [
                "带 requires_grad 的叶子参数参与前向时，计算结果可以带有 grad_fn。图是此轮实际执行的 Python 运算建立的，因此条件分支可以在下一轮换路径。乘法反向需要的某些输入会在前向保存。默认情况下 backward 后释放可释放的中间量，叶子的 .grad 保留并在下次反向继续累加。",
                "在本例再次做一次全新的前向再反向，x.grad 将变成 50。用 optimizer.zero_grad(set_to_none=True) 清空所管理参数的梯度；若 x 没被登记为该优化器的参数，它仍需要自己清空。前向后原地改写反向所需的张量，可能触发版本计数检查。主动作 detach 会切断跨边的梯度，不能用来掩盖误改数据。",
              ],
              code: {
                language: "python",
                source:
                  "import torch\nx, w = (torch.tensor(v, requires_grad=True) for v in (3., 2.))\nloss = (x*w).square() + x\nloss.backward()\nassert (x.grad.item(), w.grad.item()) == (25., 36.)",
              },
            },
            {
              title: "一个不依赖反向图的裁判",
              paragraphs: [
                "把纯前向函数 f 写成双精度标量程序，分别代入 x+h 和 x−h，计算中心差分，再与 25 比较。h 太大带来截断误差，太小会使两个接近的浮点数相减丢失精度；尝试 1e−2 到 1e−6。对 ReLU 正好在零点等不可微情况，差分与框架选取的次梯度可以不同。",
                "模型的损失若对所有元素求和，广播参数的梯度会沿被重复使用的维度求和。上一章的 [3] 偏置被两行共同读取；若两行上游梯度为 [1,2,3]、[4,5,6]，偏置取得 [5,7,9]。这与分叉图中把两条边相加是同一个规则。",
              ],
            },
          ],
          summary:
            "导数跟随数据依赖返回，复用意味着累加。接下来把这个局部规则应用到 token、注意力和目标函数。",
          exercise: {
            question: "将 L 改成 u²−2x，给出新的 w.grad 和 x.grad。",
            answer: "w 仍只从 u 的路径收到 36；x 的直接贡献改为 −2，合计 22。",
          },
          task: "重做前向两次观察累积，然后对 x 求中心差分并比较。用中心差分检查 Project B 的一个标量参数。",
          lessons: ["reverse-autograd", "normalization"],
          sources: [
            autograd,
            torchDoc(
              "PyTorch 2.9 · gradcheck",
              "generated/torch.autograd.gradcheck.gradcheck.html",
            ),
          ],
        },
      ],
    },
    {
      title: "从模型的一步到多个梯度副本",
      chapters: [
        moduleChapter,
        {
          id: "decoder-update",
          title: "把一个预测任务写成一次参数更新",
          lead: "局部导数已经可以核验，先暂缓讨论多卡。我们必须先约定所有并行实现最终要等价于哪一个单进程训练目标。",
          concepts: ["因果注意力", "交叉熵", "有效标签", "SGD 动量"],
          sections: [
            {
              title: "从下一个词的标签开始",
              paragraphs: [
                "设输入一行为 [2,3,4]，目标 [3,4,5]，表示三个位置分别预测下一个编号。查表将整数变为长 d 的向量，再加上位置向量。每行查询向量与同一条序列中各位置的键相乘，除以每头宽度的平方根；把未来位置的分数屏蔽后做 softmax，所得非负权重对可见值作加权和。位置 0 只有一个合法键，所以这一行注意力权重必为 [1,0,0]。",
                "Project B 一批 5 条序列，每条长 5，模型宽度 8，有 4 个头，每头宽度 2。q 从 [5,5,8] 重排为 [5,4,5,2]，与 k 的末两轴转置相乘得到 [5,4,5,5]；最后一次与 v 相乘回到 [5,4,5,2]。一个头的权重行绝不跨不同样本的 batch 轴。残差相加把结果仍保存在 [5,5,8]，输出投影才把最后一轴改为 17 个词表分数。",
              ],
            },
            {
              title: "固定分母，才能谈等价",
              paragraphs: [
                "交叉熵对一个正确类别的输出概率 p 记损失 −log p。为了稳定计算，用 logits 先作 log-sum-exp 再减去目标类分数。两个词表分数都为零时 p=1/2，单个目标损失是 log 2。教学数据的 25 个目标中有 3 个被标为 −100；选用 ignore_index=−100 的非加权交叉熵，22 项进入分子和分母。遮住注意力中的未来键和忽略损失里的填充标签是两次不同的操作。",
                "训练循环先清空梯度，再产生 logits，计算损失，反向取得梯度，最后更新参数。SGD 动量把上次的更新方向保存在每个参数旁。假设动量 0.5、学习率 0.1、连续两步梯度为 2 和 4、初始 w=1，得到 v₁=2、w₁=.8，v₂=5、w₂=.3。因此只比较一次更新检不出第二次丢失动量的错误。",
              ],
              formula: "L = Σᵢ有效 CE(logitsᵢ, labelᵢ) / 22",
            },
            {
              title: "用确定结果保护后续重构",
              paragraphs: [
                "在 model.py 中从 Front.forward 读到 Back.forward，再读 reference_step。网络没有 dropout，固定初始权重与样本，所有策略同一个 step 使用同一份数据。首先记录全批输出、有效目标数、两轮更新后的每个同名参数，再检查改变未来 token 不会影响更早的输出。只看 loss 下降不能发现两份实现学的是不同目标。",
                "相同随机种子对不同后端不保证逐位相等；本项目在同一设备上创建完整模型作为裁判，设置数值容限，并用形状、所有权和消息顺序检查那些浮点容限无法检测的错误。",
              ],
            },
          ],
          summary:
            "所有后续训练策略都应保持相同的有效目标、参数初值和优化器语义。下一章允许改变保存内容和计算精度，分别判断能要求什么等价。",
          exercise: {
            question:
              "两组有效 token 数为 2、8，局部损失和为 4、8。直接平均两组 mean 会得到什么？",
            answer: "局部均值 2 和 1，平均为 1.5；全局目标为 (4+8)/(2+8)=1.2。",
          },
          task: "运行 python train.py single 并把第三个忽略标签改成有效标签。确认全局分母随数据变化，再核对更新。",
          lessons: [
            "decoder-block",
            "lm-training-step",
            "optimizer-state",
            "embedding-tie",
          ],
          sources: [
            torchDoc(
              "PyTorch 2.9 · CrossEntropyLoss",
              "generated/torch.nn.CrossEntropyLoss.html",
            ),
            doc("Attention Is All You Need", "https://arxiv.org/abs/1706.03762"),
          ],
          links: [projectB],
        },
        {
          id: "runtime-budget",
          title: "保存、重算与低精度执行",
          lead: "同一模型能在纸上成立却可能在显存中放不下。沿训练步画出张量从创建到最后一次使用，再决定哪些东西可以重算，哪些可以用更小的数表示。",
          concepts: [
            "激活重计算",
            "非重入 checkpoint",
            "autocast",
            "梯度缩放",
            "CUDA stream",
          ],
          sections: [
            {
              title: "为反向付费的两种时间",
              paragraphs: [
                "设连续两段网络 A、B 保存的中间状态各为 12 MiB 和 20 MiB。若忽略其余张量，进入反向前两者同时存活，合计 32 MiB。若 B 只保留 4 MiB 边界输入，前向结束时这部分账降为 16 MiB；在 B 的反向里要再次生成一些内部状态，因此整步峰值还要看重算那一刻的存活集合。这组数字只是生命周期例子。",
                "Project B 对 Back 使用 checkpoint(..., use_reentrant=False)。输入来自 Front，原输出用于目标函数；反向缺少所需的前向中间量时重新执行需要的部分。模型没有随机分支和可变计数器。换成 dropout 或会更新统计量的模块，须审查 RNG 状态恢复和副作用。能比较两轮参数更新，才知道边界是否切对。",
              ],
            },
            {
              title: "低精度改变数值契约",
              paragraphs: [
                "BF16 使用 8 位指数和 7 位显式小数位。同样在 1 到 2 间，相邻 BF16 表示间距是 1/128；1+1/512 舍入到最近 BF16 时变回 1。FP32 可以区分这两个值。某些算子适合低精度乘法加更宽的累加，归一化与缩放等敏感部分需要单独检查。autocast 按设备和算子策略选择执行 dtype，不能假设进入上下文后所有参数与优化器状态都变小。",
                "本项目的 amp 开关以 BF16 自动混精运行前向，以 FP32 计算交叉熵并更新原模型。它与 FP32 裁判比较损失、所有 logits 和两轮参数，容限比普通路径宽。若改用 FP16，乘一个可表示的大尺度再反向，然后在更新和裁剪前还原，溢出时应跳过这次更新。检查非有限数比要求训练曲线看起来平滑更敏感。",
              ],
            },
            {
              title: "先定义计时结束点",
              paragraphs: [
                "CUDA 上 Python 调用返回常表示工作已排入流，主机时钟包围一次调用可能只测到提交。需要确认某段同流 GPU 活动，可在边界记录 event 并等待结束事件；测用户看见的完整训练步，则要包含需要的同步、通信和优化器。用 profiler 的活动轨迹辨认算子，另用关闭 profiler 的多轮采样估计耗时。",
                "Project B 的 --trace-dir 为每个进程留下独立 Chrome Trace，外层 project_b_* 范围包含数值裁判，因此直接从整段范围报训练吞吐会把验证成本也算进去。先从调用树里区分参考路径。要做优化比较，把数值裁判留在独立校验轮，计时轮预热后用同步边界重复采样。",
              ],
            },
          ],
          summary:
            "重计算改变保存与再执行的边界，混精改变部分运算的数值精度。两者都可以先在单进程里建立参考，再用进程组扩展。",
          exercise: {
            question:
              "为什么把前向阶段某处少分配的 16 MiB 当作整步峰值下降 16 MiB 可能出错？",
            answer:
              "峰值取全时间线最大值；其他时刻的梯度、工作区或重算缓冲可能成为新的峰值，存储还可能互为视图。",
          },
          task: "依次运行 python train.py checkpoint 和 python train.py amp。观察两者的断言口径，并用一个新形状重验误差。",
          lessons: [
            "activation-checkpointing",
            "mixed-precision",
            "trace-critical-path",
          ],
          sources: [
            torchDoc("PyTorch 2.9 · Activation checkpoint", "checkpoint.html"),
            torchDoc("PyTorch 2.9 · Automatic mixed precision", "amp.html"),
          ],
          links: [lab("激活保存与重算", "activation-checkpoint"), projectB],
        },
        {
          id: "reducer",
          title: "从叶子梯度进入 DDP Reducer",
          lead: "现在复制两份等价模型，每份只看到一部分样本。问题变为怎样在反向过程中发现一个梯度已经可发送，同时保证对端收到的是同一个参数。",
          concepts: ["Reducer", "梯度桶", "进程组顺序", "通信重叠", "有效 token 加权"],
          sections: [
            {
              title: "先写出同步应当算什么",
              paragraphs: [
                "两个副本的相同参数坐标分别得到本地梯度和 12 与 20，本地有效 token 为 3 与 5。全局均值梯度是 (12+20)/8=4。若本地梯度和改成 12 与 10，全局变成 22/8=2.75，而把局部 mean 求平均得到 (4+2)/2=3。默认 DDP 常用每个 rank 梯度平均，因此可在每个 rank 对局部损失和乘 D/N；随后 DDP 的除以 D 恰好保留全局分母。",
                "已在损失上除以全局 N 的实现也可以用 SUM。Project B 的 dp 就走这条路。它在 backward 返回后同步，以便先看清语义。工业 reducer 会把已完成的参数提早投入集合通信，下章网络教材将解释为何所有参与者必须以兼容的顺序发起操作。",
              ],
            },
            {
              title: "从三个叶子走到一个桶",
              paragraphs: [
                "假设已稳定的两个桶为 B0=[a,b]、B1=[c]，反向就绪顺序是 c、a、b。c 完成让 B1 的待就绪数降为零，但调度器仍在等编号较小的 B0。a 完成只减少 B0 的计数；b 完成后 B0 可以发出，随后已就绪的 B1 才能跟上。若不同 rank 按本地完成顺序直接提交，一个 rank 的 c 可能对上另一 rank 的 a 和 b。",
                "固定版 PyTorch 的 Reducer 在 AccumulateGrad 关联的钩子中观察叶子梯度。读源码时留意 bucket view 是否和 grad 已经别名、默认平均的除法落在哪里、何时将 work/future 交给最终处理。默认路径的结论不能自动推广到自定义 communication hook、梯度累积的 no_sync，或未使用参数的处理模式。",
              ],
              table: {
                headings: ["状态", "B0 待梯度", "B1 待梯度", "本次可提交"],
                rows: [
                  ["初始", "2", "1", "无"],
                  ["c 就绪", "2", "0", "无"],
                  ["a 就绪", "1", "0", "无"],
                  ["b 就绪", "0", "0", "B0 后 B1"],
                ],
              },
            },
            {
              title: "从源码提出可被实验否定的判断",
              paragraphs: [
                "将同样 2 MiB 的参数分成八个小桶，最早一桶可能在反向末端之前就开始归约。但每次提交也有启动成本。阅读固定源码后，在本站 CPU/Gloo 的 DDP 实测中切换 8 桶与 1 桶，分别记录首桶就绪、最后一个梯度完成、最后一个归约结束。GPU 上是否更快，需要相同图、设备和网络的新证据。",
                "若你只读到了 reducer 里调用 allreduce 的地方，继续追下去。ProcessGroup 负责将逻辑组交给后端；设备 kernel 与传输路径由后端决定。要修改桶布局，先让两个 rank 的参数顺序和组成员保持一致，再添加不改变执行顺序的记录点，确认数值参考仍通过。",
              ],
            },
          ],
          summary:
            "DDP 的两个问题已经分清：梯度代表哪个目标，以及缓冲什么时候能发出。网络教材从端点、消息及完成条件出发，解释同一次调用如何在多个进程之间正确结束。",
          exercise: {
            question:
              "B1 的 c 先就绪，为什么既不能推断已经通信，也不能推断一定完全没有重叠？",
            answer:
              "还要看 B0 的状态和一致的启动顺序；B0 就绪后两桶可被提交，其实际执行是否和剩余反向重叠要看依赖、流与资源。",
          },
          task: "用源码阅读器逐行查待就绪计数，写下首个真正触发通信的位置，再对照 DDP/Gloo 的旁路轨迹。",
          lessons: [
            "pytorch-ddp",
            "ddp-buckets",
            "gradient-accumulation",
            "distributed-sampler",
          ],
          sources: [
            torchDoc(
              "PyTorch 2.9 · DistributedDataParallel",
              "generated/torch.nn.parallel.DistributedDataParallel.html",
            ),
            doc("PyTorch Distributed · VLDB 2020", "https://arxiv.org/abs/2006.15704"),
          ],
          links: [
            ddpTrail,
            doc("查看真实 DDP 反向的数据与时间线", "/infra/benchmarks/#ddp-backward"),
          ],
        },
      ],
    },
  ],
};
