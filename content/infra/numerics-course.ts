import type { Lesson } from "./types.ts";

const edition = { updated: "2026-11-28", version: "1.0" };
const quality = { reviewed: true, sources: true, code: true, benchmark: false };
const cpu = "Python 3.9+，标准库，CPU";

export const numericsCourse: Lesson[] = [
  {
    ...edition,
    id: "reverse-autograd",
    module: "06",
    title: "一个张量用三次，梯度怎样回到它身上？",
    english: "Reverse-Mode Autograd and Gradient Accumulation",
    summary:
      "从只有两行的 PyTorch 前向开始，手算共享节点的导数，再验证拆分 microbatch 后的梯度是否仍等于整批结果。",
    level: "基础",
    minutes: 38,
    prerequisites: ["tensors"],
    goals: [
      "沿着每一条计算边追踪梯度",
      "给非标量输出选择上游梯度",
      "验证不等长 microbatch 的损失权重",
    ],
    sections: [
      {
        depth: "L1",
        title: "先算正向，留下反向需要的值",
        paragraphs: [
          "取一个可训练的标量 x=2，先算 a=x×x，再算 L=a×a+a。前向只创建一个 a，它的值为 4，最终 L 为 20。画图时让乘法的两个输入都连向同一个 a，再画出从 a 到加号的那条边。把同一个数写进三个输入位置，会留下三条影响损失的路径。",
          "现在想知道，x 增加很小的 Δx 时，L 会改变多少。把 L 对自身的导数 1 作为反向的起点。局部规则只需知道当前算子的输入，例如乘法 u×v 收到上游量 g 时，沿两侧分别传回 g×v 和 g×u。这也解释了为什么框架有时要保留前向张量。",
        ],
        code: {
          language: "python",
          source:
            "import torch\nx = torch.tensor(2., requires_grad=True)\na = x * x\nloss = a * a + a\ndx, da = torch.autograd.grad(loss, (x, a))\nprint(loss.item(), da.item(), dx.item())  # 20, 9, 36",
        },
      },
      {
        depth: "L2",
        title: "把同一个节点收到的贡献加起来",
        paragraphs: [
          "L 的乘法分支给 a 送来两份 4，加法的直接分支送来 1，因此 dL/da=9。接下来 a=x×x 的左右输入都指向 x，每条边送回 9×2，最后 x 收到 36。若把贡献直接覆盖，结果将随遍历顺序改变。若先前向展开为 L=x⁴+x²，再求导代入 2，也会得到 36。",
          "在张量情形，先说明你想沿哪个输出方向求导。设 y=(x²,3x)，x=2，上游向量 v=(1,−2)。求导的标量等价于 y₁−2y₂，于是得到 4−6=−2。框架可以用向量与局部雅可比的乘积把这个方向一路送回，无需列出完整雅可比矩阵。",
        ],
        formula: "对于输出 y 和输入 x，J[i,j]=∂yᵢ/∂xⱼ。给定上游 v，输入收到 Jᵀv。",
        table: {
          headings: ["从哪里回传", "传给谁", "数值"],
          rows: [
            ["L 中的直接加法项", "a", "1"],
            ["a×a 的两个输入", "a", "4 与 4"],
            ["x×x 的两个输入", "x", "18 与 18"],
          ],
        },
      },
      {
        depth: "L2",
        title: "一次 backward 结束后，哪些东西还在？",
        paragraphs: [
          "torch.autograd.grad 会把指定导数作为返回值交给调用者。改用 loss.backward() 时，这个例子的叶子张量 x 会把梯度写入 x.grad。重新执行一次前向，再对新 loss 调用 backward，旧梯度仍在，x.grad 从 36 变成 72。先把 x.grad 设为 None，再从头执行前向与反向，结果回到 36。",
          "这两次都重新建立了前向图。默认反向完成后，此次求导保存的中间值通常会释放。一次更新中连续处理多个 microbatch，本来就可以各建各的图，共享同一组参数的梯度缓冲区。等累加完成时再执行优化器更新，接下来的更新周期重新清理梯度。",
        ],
      },
      {
        depth: "L3",
        title: "拆分 batch 时，先选对损失的分母",
        paragraphs: [
          "令预测为 w×x，目标全为 0，单个样本的损失为 (w×x)²/2。在 w=1、输入 [1,2,4] 时，三个样本各自贡献梯度 1、4、16，整批平均梯度等于 7。现在前两条样本放在第一批，最后一条单独成批。两个局部均值的梯度为 2.5 和 16。",
          "如果每批都乘 1/2 再反向，最后一条样本就占了总权重的一半，梯度变成 9.25。把两个均值分别乘以 2/3、1/3，会得到 7。语言模型按有效 token 平均时，同样要用参与损失的 token 数作分母。遇到整批都被忽略的情形，应先决定该批零贡献的处理方式，再进行除法。",
        ],
        code: {
          language: "python",
          source:
            "w.grad = None\nfor chunk in (inputs[:2], inputs[2:]):\n    local_mean = ((w * chunk) ** 2).mean() / 2\n    (local_mean * chunk.numel() / inputs.numel()).backward()",
        },
      },
    ],
    mentor:
      "调试梯度时，把一次反向中来自不同边的贡献和多次反向中写入同一缓冲区的贡献分别记在纸上。前者检查链式法则，后者检查更新周期与损失权重。",
    exercise: {
      question:
        "保持 x=2，把损失改成 L=a×a−a。先预测一次 backward 的 x.grad，再对同一参数重新前向并反向一次。怎样用梯度是否翻倍检查自己的解释？",
      answer:
        "dL/da=8−1=7，da/dx=4，一次为 28。保留 x.grad 后再做一轮得到 56，重置为 None 后只得到 28。用中心差分计算两侧损失也可独立核对第一次的 28。",
    },
    references: [
      {
        title: "PyTorch 2.9 · Autograd mechanics 与保存的张量",
        url: "https://docs.pytorch.org/docs/2.9/notes/autograd.html",
      },
      {
        title: "PyTorch 2.9 · Tensor.backward 的累加语义",
        url: "https://docs.pytorch.org/docs/2.9/generated/torch.Tensor.backward.html",
      },
    ],
    lab: {
      file: "reverse-autograd.py",
      environment: "Python 3.12，PyTorch 2.9.0，CPU",
      command: "python3 reverse-autograd.py",
      check:
        "脚本对负数、零和正数检查中心差分，并验证共享节点、跨次累加、整批与不等长分批的梯度。末行显示 weighted=7 naive=9.25。",
      benchmark:
        "只验证梯度数值。若研究保留激活的代价，可再固定输入形状，测量有无重计算时的峰值显存。",
      status: "已运行 PyTorch CPU 自检，未测 GPU",
    },
    quality,
  },
  {
    ...edition,
    id: "mixed-precision",
    module: "02",
    title: "为什么梯度算出来了，权重却没有动？",
    english: "Mixed Precision, Loss Scaling and Master Weights",
    summary:
      "用两个浮点数读懂 FP16 和 BF16 的取舍，再沿一次反向传播追踪小梯度下溢、缩放溢出与小更新被舍入的三个位置。",
    level: "进阶",
    minutes: 36,
    prerequisites: ["tensors"],
    goals: [
      "区分数值范围和相邻浮点数间距",
      "判断 loss scaling 能保护哪一段计算",
      "解释何时跳过更新以及为何保留高精度参数",
    ],
    sections: [
      {
        depth: "L1",
        title: "两个 16 位格式，会丢掉不同的数",
        paragraphs: [
          "浮点数借助指数移动小数点，有效数字决定同一数量级内能分出多近的两个数。FP16 有 5 位指数、10 位显式小数，BF16 有 8 位指数、7 位显式小数。观察恰好位于 [1,2) 的数，就能把这两件事分开。",
          "拿张量 [1, 1+2⁻⁸] 试一试。FP16 在这个区间的相邻间隔为 2⁻¹⁰，第二个值正好跨四格，两个元素可区分。BF16 的格子宽 2⁻⁷，第二个值落在正中。按最接近、平局取偶的舍入规则，它回到 1。再试 102400，FP16 最大有限值只有 65504，而 BF16 可以表示 102400。",
        ],
        table: {
          headings: ["格式", "[1,2) 的间隔", "最小正规正数", "本例用途"],
          rows: [
            ["FP16", "2⁻¹⁰", "2⁻¹⁴", "跟踪小梯度变零"],
            ["BF16", "2⁻⁷", "2⁻¹²⁶", "观察范围与间距的取舍"],
            ["FP32", "2⁻²³", "2⁻¹²⁶", "保留本例的参数更新"],
          ],
        },
      },
      {
        depth: "L2",
        title: "在梯度变成零之前，先缩放损失",
        paragraphs: [
          "取某一参数的真实梯度 g=2⁻²⁶。保留次正规数时，FP16 最小正数仍只有 2⁻²⁴，直接写入会舍入为 0。若在反向前把标量损失 L 乘上常数 S=1024，由链式法则，这个例子的反向梯度变为 Sg=2⁻¹⁶，刚好可表示。之后在较高精度中除以 S，能还原 g。",
          "把已经存成 0 的梯度乘 1024 仍是 0。因此要看舍入究竟发生在哪一步。前向产生的非有限激活，以及低精度输入此前已经丢掉的信息，都需要另外检查。硬件或算子还可能将次正规数冲为零，本实验按保留次正规数的二进制格式演算。",
        ],
        formula: "∂(S·L)/∂w = S·∂L/∂w，其中 S 在本次反向中是常数。",
        math: [
          {
            terms: [
              {
                fraction: [
                  ["∂", "(", "S", "·", "L", ")"],
                  ["∂", "w"],
                ],
              },
              "=",
              "S",
              "·",
              {
                fraction: [
                  ["∂", "L"],
                  ["∂", "w"],
                ],
              },
            ],
            spoken: "缩放损失对于权重的导数，等于缩放因子乘原损失对于权重的导数。",
          },
        ],
      },
      {
        depth: "L2",
        title: "同一个缩放因子也可能太大",
        paragraphs: [
          "换一个梯度 g=100。乘 1024 得 102400，FP16 的舍入结果为正无穷。此时把无穷除以 1024 无法恢复原值。动态缩放会检测非有限梯度，跳过受影响的优化器更新，并降低缩放因子。实验把 S 减为 512，重新计算相同的小例子，51200 在 FP16 内恰好可表示。",
          "在 PyTorch 中，autocast 管理符合条件的算子计算类型；GradScaler 管理缩放、检查和更新。需要对梯度裁剪时，先还原尺度。如果一次优化器更新含多个 microbatch，在这个累加周期使用一致的 S，等全部反向完成后再还原、检查和更新。缩放值发生变化时，直接相加的缓冲区将混有不同单位。",
        ],
      },
      {
        depth: "L3",
        title: "梯度即使存在，直接更新低精度权重仍可能停住",
        paragraphs: [
          "令参数从 1 开始，连续做 16 次减法，每次减 2⁻¹⁴。在 1 的下侧，最近的 FP16 候选是 1−2⁻¹¹。一次更新太小，舍入后仍是 1。重复多少次，每次读回的起点都还是 1。",
          "若累积在 FP32 主权重中，16 次的总变化是 2⁻¹⁰，最后将主权重转换为 FP16 也能读到 0.9990234375。这解释了经典混合精度方案保留高精度更新路径的原因。实际框架可能让模型参数直接保有 FP32，autocast 在指定算子入口转换。检查训练配置时，应分别记录参数存储、算子输入、归约累加和优化器状态的类型。",
        ],
      },
    ],
    mentor:
      "看到训练停滞，先挑一个参数记录前向值、缩放梯度、还原梯度和更新前后的 FP32 值。四处数值能区分信息在哪一步消失。",
    exercise: {
      question:
        "本例同时出现 g₁=2⁻²⁶ 和 g₂=100。S=1024 与 S=512 中，哪个能让两者都通过 FP16 写回？如果先将 g₁ 转成 FP16 再缩放，答案会怎样变？",
      answer:
        "S=512 时两者分别为 2⁻¹⁷ 和 51200，在保留次正规数的本模型里都能表示。1024 会让 g₂ 溢出。若先把 g₁ 转成 FP16，它已经为零，两个 S 都无法恢复它。",
    },
    references: [
      {
        title: "Micikevicius 等 · Mixed Precision Training",
        url: "https://arxiv.org/abs/1710.03740",
      },
      {
        title: "PyTorch 2.9 · Automatic Mixed Precision",
        url: "https://docs.pytorch.org/docs/2.9/amp.html",
      },
      {
        title: "PyTorch 2.9 · 浮点类型与字段宽度",
        url: "https://docs.pytorch.org/docs/2.9/tensor_attributes.html",
      },
    ],
    lab: {
      file: "mixed-precision.py",
      environment: cpu,
      command: "python3 mixed-precision.py",
      check:
        "逐项断言 BF16 中点取偶、FP16 次正规数边界、缩放后溢出跳步与 FP32 更新。末行包含 master=0.9990234375。",
      benchmark:
        "标准库模拟明确的舍入位置与单参数更新，未执行 autocast、GradScaler 或 GPU kernel。",
      status: "已运行 CPU 格式模拟，未测 GPU",
    },
    quality,
  },
  {
    ...edition,
    id: "online-softmax",
    module: "04",
    title: "注意力读完一块 K、V 后，可以留下什么？",
    english: "Online Softmax and Tiled Attention",
    summary:
      "手算一行注意力，把前半行压缩为最大值、分母和加权和，再用稠密实现检查换块、极端分数与掩码。",
    level: "进阶",
    minutes: 42,
    prerequisites: ["tensors", "reduce"],
    goals: [
      "推导最大值改变时的重标定因子",
      "用相同全局位置应用掩码",
      "解释分块注意力节省的中间显存读写",
    ],
    sections: [
      {
        depth: "L1",
        title: "先把一个 query 写成一个加权平均",
        paragraphs: [
          "固定一个 query 向量 q，每个 key 给出一个分数 sᵢ=q·kᵢ/√d，每个 value vᵢ 是一个待加权的向量。输出 o=Σ exp(sᵢ)vᵢ / Σ exp(sᵢ)。分数为 [0, ln 2, ln 4]、一维 value 为 [2,4,8] 时，三个未归一化权重是 [1,2,4]，输出为 (2+8+32)/7=6。多维 value 只会把分子从一个数变成一个向量。",
          "把三个分数都加 1000，理论结果不变，因为分子、分母都会多同一个因子。但直接算 exp(1000) 会超出常见浮点格式。稳定版本先减去本行最大值 m，使每个指数不超过 1。即使某个极小的权重舍入成 0，至少最大分数对应的权重仍是 1。",
        ],
      },
      {
        depth: "L2",
        title: "新的最大值会改变旧权重的刻度",
        paragraphs: [
          "只读前两个元素，记 m=ln 2。减去 m 后权重是 [1/2,1]，分母 ℓ=1.5，未归一化分子 u=0.5×2+1×4=5。第三个分数 ln 4 比旧 m 更大，旧权重必须统一乘 exp(ln 2−ln 4)=1/2。于是 ℓ=1.5/2+1=1.75，u=5/2+8=10.5，输出仍为 6。",
          "可把每个块看成带有自身刻度的部分和。对于旧状态与新块，选 m′ 为两者最大分数。把旧 ℓ 和 u 乘相同的 α=exp(m−m′)，再加上新块里按 m′ 算出的贡献。只保存归一化输出 u/ℓ 会丢掉这个前缀的总权重，无法单独决定下个块应占多少比例。",
        ],
        formula: "α=exp(m−m′)，ℓ′=αℓ+Σ块 exp(sᵢ−m′)，u′=αu+Σ块 exp(sᵢ−m′)vᵢ，o=u′/ℓ′。",
        table: {
          headings: ["已处理的 key", "最大值 m", "分母 ℓ", "分子 u"],
          rows: [
            ["前两个", "ln 2", "1.5", "5"],
            ["只把旧状态换到新刻度", "ln 4", "0.75", "2.5"],
            ["加入第三个", "ln 4", "1.75", "10.5"],
          ],
        },
      },
      {
        depth: "L2",
        title: "空块、全掩码行与最后半块",
        code: {
          language: "python",
          source:
            "active = [i for i in range(start, min(start + block, len(scores))) if keep[i]]\nif not active:\n    continue   # 正在遍历块，留待下个非空块更新状态\nnew_max = max(maximum, max(scores[i] for i in active))\nold_factor = math.exp(maximum - new_max)\ndenominator *= old_factor\nnumerator = [v * old_factor for v in numerator]",
        },
        paragraphs: [
          "因果自注意力中，位置 i 的 query 只看全局位置 j≤i 的 key。块内下标从零重新开始，所以掩码应按全局位置生成。把不允许的配对排除在本块最大值和归约之外；若整个块都被屏蔽，直接保留旧状态。否则在空状态上盲算 −∞−(−∞) 会得到 NaN。",
          "若整行没有任何有效 key，softmax 的分母为零，数学式没有定义。本课脚本明确约定输出零向量，并在稠密参考中采用相同约定。调用库时应核对相应接口的掩码约定。尾块不足指定宽度时，也只处理实际存在的位置；用零分数补齐会平白加入 exp(0) 的权重。",
        ],
      },
      {
        depth: "L3",
        title: "从一行递推走到 FlashAttention",
        paragraphs: [
          "长度 N 的稠密自注意力为每个 query 访问 N 个 key。若先把所有分数写回高带宽显存，再做 softmax 并写回概率，两个中间矩阵的形状都是 [N,N]。分块算法把一片 Q 与一片 K 乘出分数，在片上更新各行统计量，同时读对应的 V 更新分子。完成所有相关块后，才得到该片 query 的最终输出。",
          "FlashAttention 的论文分析了这种组织方式在片上存储容量和显存流量间的关系。对于精确稠密注意力，有效 query-key 配对的数量仍随 N² 增长。反向可利用前向保留的逐行归一化信息重算块内概率，以额外计算换取更少的中间读写。分块导致的求和顺序和浮点舍入差异应通过容差核对。本课实验只检验逐行递推，不测量 GPU 吞吐。",
        ],
      },
    ],
    mentor:
      "调试分块公式时，先用三个 key 的例子在每轮写出 m、ℓ、u。只比较最终 softmax 是否接近 1，无法发现分子忘记换刻度的问题。",
    exercise: {
      question:
        "在本课三个 key 的例子中，故意只给旧分母乘 1/2，漏掉旧分子。预测输出。若把三个 key 装进同一块，错误是否还会暴露？",
      answer:
        "错误输出为 (5+8)/1.75=52/7，约 7.42857。同一块里没有需要换刻度的非空旧状态，仍会输出 6。保留多种块宽，并让较大分数出现在后面的块中，才能捕获这个错误。",
    },
    references: [
      {
        title: "Milakov 与 Gimelshein · Online normalizer calculation for softmax",
        url: "https://arxiv.org/abs/1805.02867",
      },
      {
        title: "Dao 等 · FlashAttention 的分块算法与 IO 分析",
        url: "https://arxiv.org/abs/2205.14135",
      },
    ],
    lab: {
      file: "online-softmax.py",
      environment: cpu,
      command: "python3 online-softmax.py",
      check:
        "用独立稠密实现为参考，比较四种块宽、平移后的极大分数、全相等分数、全空和部分掩码。首个手算样例应输出 row=6。",
      benchmark:
        "脚本输入已算好的分数与 value，未运行 GPU 上的 QKᵀ、反向或 FlashAttention kernel。",
      status: "已运行 CPU 分块与稠密对照，未测 GPU",
    },
    quality,
  },
  {
    ...edition,
    id: "normalization",
    module: "04",
    title: "沿哪一维归一化？从两行张量读懂 LayerNorm 和 RMSNorm",
    english: "LayerNorm and RMSNorm from Forward to Backward",
    summary:
      "给每个 token 分别算统计量，用一个常量行检查反向公式，再判断残差加法与归一化融合时能省掉哪次读写。",
    level: "进阶",
    minutes: 44,
    prerequisites: ["tensors", "reduce", "reverse-autograd"],
    goals: [
      "区分归一化轴和参数梯度的归约轴",
      "从上游梯度算出 LayerNorm 与 RMSNorm 的输入梯度",
      "说明融合、保存与重算之间的约束",
    ],
    sections: [
      {
        depth: "L1",
        title: "先回答谁与谁共享统计量",
        paragraphs: [
          "假设激活形状 [B,T,H]=[1,2,2]，两个 token 分别是 [1,3] 与 [10,10]。调用 LayerNorm(H) 时，把每个 token 的 H 个特征视作一行，独立计算均值与方差。第一行的均值为 2，方差是 ((1−2)²+(3−2)²)/2=1；第二行均值为 10，方差为 0。这里除以 H，采用总体方差。",
          "先令可学习缩放 γ=[1,1]、偏置 β=[0,0]。忽略 ε 只为手算第一行，可得 LayerNorm 输出 [−1,1]。实际实现把正的 ε 加在方差上，再开平方；第二行因此有定义并输出 [0,0]。如果把 T 和 H 一起传入 normalized_shape，两行会共享统计量，第二个 token 改值也会影响第一个 token 的输出。",
        ],
      },
      {
        depth: "L2",
        title: "RMSNorm 为什么保留了整行的偏移",
        paragraphs: [
          "RMSNorm 直接用均方根除原始输入。对于 [1,3]，均方为 (1²+3²)/2=5，暂取 ε=0、γ=1，输出 [1/√5,3/√5]。把整行加 10，LayerNorm 的中心化结果仍为 [−1,1]，而 RMSNorm 使用的新方向为 [11,13]，输出随之改变。",
          "写成同一套记号，LayerNorm 取 c=x−mean(x)，RMSNorm 取 c=x。两者都令 r=1/√(mean(c²)+ε)，z=c·r。LayerNorm 的逐特征仿射变换为 y=γ·z+β；常用 RMSNorm 只有逐特征 γ。ε 会影响很小的信号，若用缩放不变性来写断言，应把 ε 与输入均方的相对大小也考虑进去。",
        ],
        table: {
          headings: ["量", "本例形状", "共享范围"],
          rows: [
            ["均值或均方、倒标准差或倒均方根", "[B,T,1]", "同一 token 的 H 个位置"],
            ["γ（以及启用时的 β）", "[H]", "所有 token 的同列特征"],
            ["归一化结果 z", "[B,T,H]", "逐元素保留"],
          ],
        },
      },
      {
        depth: "L2",
        title: "反向中的两次平均分别来自哪里",
        paragraphs: [
          "上游送来 g=∂L/∂y，先把仿射层的影响合入 a=g·γ。若把 r 当常数，输入梯度只有 r·a。然而一个特征的变化也会影响整行的分母，带来沿 z 方向的修正 −r·z·mean(a·z)。LayerNorm 还需要反传减均值的操作，再减去 r·mean(a)。这里三个向量的乘法均逐元素，每次 mean 都只沿本行 H 个位置。",
          "用常量行 [4,4] 检查公式。设 ε=1/4、γ=[1,1]、g=[2,−1]，则 r=2、z=[0,0]，LayerNorm 的 dx=2×([2,−1]−0.5)=[3,−3]。整行同时平移不改变输出，两个导数之和恰好为零。虽然前向结果为零，单独扰动一个特征仍会改变中心化结果。",
          "γ 和 β 在所有 token 间共享，因此它们的梯度沿 B、T 求和。每行分别贡献 g·z 和 g，形状 [H]。这与计算输入梯度时沿 H 求平均的方向不同。同一套公式足以解释为什么参数梯度需要跨行合并。",
        ],
        formula:
          "LayerNorm：dx=r·[a−mean(a)−z·mean(a·z)]。RMSNorm：dx=r·[a−z·mean(a·z)]。",
      },
      {
        depth: "L3",
        title: "融合残差加法时，哪块数据还得留下？",
        paragraphs: [
          "以 s=x+residual、y=LayerNorm(s) 为例。两个独立算子通常先把 s 写回，再读出 s 计算统计量并归一化。若数据布局和片上容量合适，一个融合 kernel 可在归约期间保留行内数据，省去一轮中间传递。但如果下游其他分支或反向也需要 s，就要给它们保留输入、显式写出 s，或安排之后重算。",
          "反向公式依赖逐行 r 和逐元素 z。前向保留少量逐行统计量，并保留或重算输入，可以还原 z，选择取决于激活显存预算和额外读写。最后一维不连续、H 过宽或线程块之间需额外归约时，实际效果会改变。比较两种实现时，同步核对输出、输入梯度、参数梯度和 kernel 时间，并使用相同 ε、数据类型和布局。",
        ],
      },
    ],
    mentor:
      "如果实现只在 H=1 的测试通过，把上游梯度改成不同的两项，并加入常量行。这个例子会直接测到减均值的反向路径。",
    exercise: {
      question:
        "把常量行例子的上游梯度从 [2,−1] 改为 [1,1]。预测 LayerNorm 的 dx。如果再把两项 γ 改为 [1,2]，会出现什么变化？",
      answer:
        "固定 r=2、z=0。第一次 a=[1,1]，减去均值得到 dx=[0,0]。第二次 a=[1,2]，均值为 1.5，输入梯度变成 [−1,1]。用脚本的中心差分可检验这两个预测。",
    },
    references: [
      {
        title: "Ba、Kiros 与 Hinton · Layer Normalization",
        url: "https://arxiv.org/abs/1607.06450",
      },
      {
        title: "Zhang 与 Sennrich · Root Mean Square Layer Normalization",
        url: "https://arxiv.org/abs/1910.07467",
      },
      {
        title: "PyTorch 2.9 · LayerNorm 的轴与方差",
        url: "https://docs.pytorch.org/docs/2.9/generated/torch.nn.LayerNorm.html",
      },
      {
        title: "PyTorch 2.9 · RMSNorm 的公式与参数",
        url: "https://docs.pytorch.org/docs/2.9/generated/torch.nn.RMSNorm.html",
      },
    ],
    lab: {
      file: "normalization.py",
      environment: cpu,
      command: "python3 normalization.py",
      check:
        "用中心差分核对两种归一化及仿射参数的解析梯度，覆盖普通行、常量行、全零和 H=1。常量行输出 dx=[3,-3]。",
      benchmark:
        "标准库计算每行参考值，并分别核对 LayerNorm 的 γ、β 和 RMSNorm 的 γ。未基准测试融合实现。",
      status: "已运行 CPU 中心差分对照，未测 GPU",
    },
    quality,
  },
];
