import type { Lesson } from "./types.ts";

const bpe = {
  title: "Sennrich 等 · Subword Units",
  url: "https://aclanthology.org/P16-1162/",
};
const tying = {
  title: "Press 与 Wolf · Using the Output Embedding to Improve Language Models",
  url: "https://aclanthology.org/E17-2025/",
};
const ce = {
  title: "PyTorch 2.9 · CrossEntropyLoss",
  url: "https://docs.pytorch.org/docs/2.9/generated/torch.nn.CrossEntropyLoss.html",
};
const defaults = {
  updated: "2026-11-28",
  version: "1.0",
  module: "02",
  quality: { sources: true, reviewed: true, code: false, benchmark: false },
};
const executed = { ...defaults.quality, code: true };

export const modelWorkbench: Lesson[] = [
  {
    ...defaults,
    id: "tokenizer-bpe",
    title: "把一句话变成几步计算：手做一个分词器",
    english: "Byte-level tokenization and BPE merges",
    level: "基础",
    minutes: 21,
    prerequisites: [],
    summary:
      "用两条合并规则处理英文、汉字和 emoji，再算一遍序列长度怎样进入 KV 缓存账本。",
    goals: [
      "区分字符、UTF-8 字节、token 和词表编号",
      "按训练好的优先级复现分词，并验证解码可逆",
    ],
    sections: [
      {
        depth: "L1",
        title: "先认清字节，再数 token",
        paragraphs: [
          "字符串“图a”有两个 Unicode 码点，用 UTF-8 编码却有四个字节。一个以字节起步的分词器可以用四个符号表示它，再通过学到的规则压短序列。真实分词器还可能指定正规化、特殊编号和预分词规则；模型词表与分词器版本必须配套。",
          "训练 BPE 时从语料统计相邻符号对，按规则迭代合并并记下顺序。编码一条新输入时使用已经学到的顺序。你可以把语料训练和拿到规则表后的编码分别测试。",
        ],
      },
      {
        depth: "L2",
        title: "为什么 abab 和 aba 的切分不同？",
        paragraphs: [
          "只允许两条合并，(a,b) 优先级 0，(ab,a) 优先级 1。abab 先合并两处互不重叠的 a,b，得到 [ab,ab]，没有后续合并。aba 先得到 [ab,a]，再得到 [aba]。替换一轮后要重新检查相邻关系，早早把原来的数对全部存死会漏掉第二条规则。",
        ],
        table: {
          headings: ["输入", "原始字节数", "本例的 token 数"],
          rows: [
            ["abab", "4", "2"],
            ["aba", "3", "1"],
            ["图a", "4", "4"],
            ["🙂ab", "6", "5"],
          ],
        },
      },
      {
        depth: "L3",
        title: "固定文本与固定 token 数是两种实验",
        paragraphs: [
          "换一个词表，文本不变时，prefill 的位置数、KV 缓存和计费 token 都可能变。比较服务吞吐时可同时报告固定文本工作负载、输入输出 token 分布与字节数。若只报告 tokens/s，不同分词器的结果很难解释。",
          "实验用任意字节作为初始词表，因此能把中文和 emoji 原样拼回去。验证时应拼回全部字节后再解码；单个 token 的字节序列可能只占一个汉字的一部分。测试还包括空串，避免假设每个输入总能取出第一个 token。",
        ],
      },
    ],
    mentor:
      "先把“图a”手写成字节数，再看模型实际收到多少个 ID。你做服务容量规划时，真正占用位置的是后一个数。",
    exercise: {
      question:
        "沿用实验的两条合并规则，输入 ababa 最后切成什么？若把单个 token 直接解码为 UTF-8，什么情况下会失败？",
      answer:
        "第一轮得到 [ab,ab,a]，第二轮合并后两个，结果为 [ab,aba]。若 token 只包含一个多字节字符的部分字节，单个 token 无法独立解码。",
    },
    references: [
      bpe,
      {
        title: "OpenAI GPT-2 · 字节映射与 BPE 编码实现",
        url: "https://github.com/openai/gpt-2/blob/master/src/encoder.py",
      },
    ],
    quality: executed,
    lab: {
      file: "tokenizer-bpe.py",
      environment: "Python 3.9+ 标准库",
      command: "python3 tokenizer-bpe.py",
      check: "abab 得到两个 token，aba 得到一个，所有五个输入均按字节还原。",
      benchmark: "教学合并规则用于验证语义。",
      status: "已运行五个 UTF-8 往返测试",
    },
  },
  {
    ...defaults,
    id: "embedding-tie",
    title: "同一张词表为什么既能查词，又能预测词？",
    english: "Embedding lookup, vocabulary projection and weight tying",
    level: "基础",
    minutes: 18,
    prerequisites: ["tensors", "tokenizer-bpe"],
    summary:
      "用一张三行两列的表走一遍查表、输出投影和梯度累加，辨认权重共享带来的变化。",
    goals: [
      "将 embedding 与 one-hot 矩阵乘对应起来",
      "解释共享词表的参数数目和梯度来源",
    ],
    sections: [
      {
        depth: "L1",
        title: "选一行与乘一个稀疏向量",
        paragraphs: [
          "给三个词的向量依次为 (1,0)、(0,2)、(1,1)。输入编号 1，查到第二行 (0,2)。写成一行 one-hot (0,1,0) 乘这张表，结果相同。实际查表无需分配长度为词表大小的稀疏向量。",
        ],
      },
      {
        depth: "L2",
        title: "用点积为每个候选词打分",
        paragraphs: [
          "假设解码层输出隐藏状态 h=(1,2)。用同一张表的每行与 h 点积，三个 logits 为 1、4、3。这里方向正好与查表相反：输入是词表位置、输出是隐藏向量；末层输入隐藏向量、输出各词的分数。仅比较大小时，第二个词胜出；算交叉熵则还需要归一化。",
          "两张独立的 3×2 表原本有 12 个标量。如果张量共享，只需 6 个。初始化成相同数值的两张表仍可能在第一次更新后分开；模型代码应复用同一个参数，并核对优化器里的参数身份。",
        ],
        formula: "logits[v] = Σⱼ h[j] × E[v,j]",
      },
      {
        depth: "L3",
        title: "没出现在输入里的词也会更新吗？",
        paragraphs: [
          "由输出投影这一条路径，交叉熵对第 v 行的贡献为 (p[v]−1[v=标签])h。除非概率刚好为零，几乎每行都会收到贡献。由输入查表这一条路径，只有被查到的行直接收到梯度，重复 ID 会累加两次。共享后这两份梯度落到同一个参数上。",
          "用三个词做一次反向传播，分别保留输入表、输出表的梯度后逐行相加，应与共享实现一致。大词表让末层投影和跨卡取最大值成为系统问题；节省参数并不会自动消除这次投影。",
        ],
      },
    ],
    mentor:
      "碰到形状都是 [V,H] 的两个权重，先核实它们是不是同一个参数，再去算优化器状态需要多少字节。",
    exercise: {
      question:
        "词表 32,000，隐藏宽度 1024，两张 BF16 表绑成一张，仅权重节省多少 MiB？",
      answer:
        "减少 32,000×1024×2 字节，即 62.5 MiB。是否同时节省梯度、主权重和优化器状态，取决于训练配置。",
    },
    references: [tying, ce],
  },
  {
    ...defaults,
    id: "rotary-position",
    title: "给向量转个角度，怎样让注意力识别相对距离？",
    english: "Rotary position embedding and position offsets",
    level: "基础",
    minutes: 20,
    prerequisites: ["tensors"],
    summary:
      "用平面上可画出的旋转解释 RoPE，并构造一个只有开启 KV 缓存才会出现的位置错误。",
    goals: ["推导旋转后点积与相对距离的关系", "区分缓存物理槽位和序列中的逻辑位置"],
    sections: [
      {
        depth: "L1",
        title: "先转一支箭头",
        paragraphs: [
          "把向量 (1,0) 当作平面上的箭头，让位置每增加 1 就逆时针旋转 90°。位置 0、1、2 的箭头依次为 (1,0)、(0,1)、(−1,0)。这只是方便纸笔作图的频率。实际 RoPE 将头维成对分组，不同组可以使用不同频率。",
        ],
      },
      {
        depth: "L2",
        title: "为什么把两支箭一起平移位置不会改分数？",
        paragraphs: [
          "位置 p 的查询作旋转 R(p)，位置 q 的键作旋转 R(q)。旋转矩阵的转置等于反向旋转，因此两者点积等于原查询与 R(q−p)k 的点积。对 q=k=(1,0) 的例子，位置 (0,1) 与 (1,2) 都得到 0，位置 (0,2) 得 −1。内容不同的两支箭会有不同的基础夹角。",
        ],
        formula: "(R(p)u)ᵀ R(q)v = uᵀ R(q−p)v",
      },
      {
        depth: "L3",
        title: "用增量前向抓出 offset 错误",
        paragraphs: [
          "缓存已有两个位置，第三个 token 的查询应使用绝对位置 2，旧键已按位置 0 和 1 旋转过。如果新查询又从 0 开始，第二个旧键与查询的相对位置符号就错了。取不同的 Q、K 做对照，避免余弦的偶对称性把错误遮住。",
          "有些服务会回收和重排物理缓存块。块号与逻辑位置可以完全不同，计算 RoPE 时要从请求的位置元数据恢复逻辑序号。用前缀相同、后缀不同的两条请求检查缓存隔离，用分块与整段 logits 验证位置一致。",
        ],
      },
    ],
    mentor: "调试注意力时把 position_ids、每个请求已处理的长度与物理槽位各打印一列。",
    exercise: {
      question:
        "在 90° 的教学频率下，查询原向量 (1,0)，键原向量 (0,1)。查询在 2，键在 1，点积为几？如果查询误用 0 呢？",
      answer:
        "正确时查询为 (−1,0)，键为 (−1,0)，点积是 1。误用 0 时查询为 (1,0)，点积变成 −1。",
    },
    references: [
      { title: "Su 等 · RoFormer", url: "https://arxiv.org/abs/2104.09864" },
    ],
  },
  {
    ...defaults,
    id: "gated-ffn",
    title: "两条升维支路怎样控制一个 FFN？",
    english: "Gated feed-forward networks and SwiGLU",
    level: "基础",
    minutes: 19,
    prerequisites: ["tensors"],
    summary: "在一个二维输入上手算门控前馈，推导相同参数预算下的中间宽度。",
    goals: ["辨别逐元素门与矩阵乘", "从参数预算推导 FFN 宽度并解释分片条件"],
    sections: [
      {
        depth: "L1",
        title: "每个位置分别处理同一个问题",
        paragraphs: [
          "注意力允许不同位置交换信息；前馈子层对每个位置单独应用同一组权重。设输入 x=(1,2)，两条投影分别给出 gate=(0,1)、up=(3,4)。对 gate 施加 SiLU(t)=t·sigmoid(t)，再对应相乘，得到约 (0,2.924)。某一中间坐标可以被门控压低，即使 up 在该坐标很大。",
        ],
      },
      {
        depth: "L2",
        title: "多一条升维投影，通常要调中间宽度",
        paragraphs: [
          "忽略偏置，传统两矩阵 FFN 从 H 到 F 再到 H，共 2HF 个参数。SwiGLU 有 gate、up、down 三个矩阵，共 3HFg 个参数。若希望保持参数量，Fg 应近似取 2F/3。H=12、传统 F=48 时，Fg=32，两者都是 1152 个参数。实际部署还会将宽度对齐到硬件或分片所需的倍数。",
        ],
        formula: "SwiGLU(x) = Down(SiLU(Gate(x)) ⊙ Up(x))",
      },
      {
        depth: "L3",
        title: "切张量时两条门控支路要切在同一处",
        paragraphs: [
          "若按中间维把 gate 的前 16 维放在卡 0，up 的前 16 维也应在卡 0，本地才能逐元素相乘。down 在每张卡上算一份对完整输出的部分贡献，再将两份相加。若误把不同编号的 gate 与 up 配对，维度检查仍会通过，数值却已改变。",
          "用固定小矩阵分别跑完整计算与切片计算，调换一份 up 的切片顺序以测试检查能否抓错。算参数量时别把两份升维输出误当成同一张张量；训练激活存储还受重计算与算子融合影响。",
        ],
      },
    ],
    mentor:
      "两份张量相乘时，除了形状，问一问第 j 维在两边是不是同一个 hidden feature。",
    exercise: {
      question:
        "H=768，传统中间宽度 3072，忽略对齐与偏置。参数相等的 SwiGLU 中间宽度是多少？TP=4 时每卡负责多少中间维？",
      answer:
        "Fg=2×3072/3=2048。均匀切成四份，每份 512 维；gate 和 up 都按这套边界切分。",
    },
    references: [
      {
        title: "Shazeer · GLU Variants Improve Transformer",
        url: "https://arxiv.org/abs/2002.05202",
      },
    ],
  },
  {
    ...defaults,
    id: "residual-jacobian",
    title: "一条残差捷径怎样改变梯度？",
    english: "Residual connections, pre-norm and post-norm",
    level: "进阶",
    minutes: 18,
    prerequisites: ["normalization", "reverse-autograd"],
    summary: "用一维函数跟踪残差的两条梯度路径，再回到 Transformer 中归一化的位置。",
    goals: [
      "说明残差反向中的恒等项",
      "识别 pre-norm 与 post-norm 的计算顺序及结论边界",
    ],
    sections: [
      {
        depth: "L1",
        title: "把输入抄一份直接送到输出",
        paragraphs: [
          "令子层 F(x)=0.1x，输入 x=2。直接串两层 F，得到 0.02，对输入的导数为 0.01。每层改成 y=x+F(x)，两层后的值为 2.42，导数为 1.21。这个例子只演示梯度有两条路径，尚未加入任何归一化。",
        ],
      },
      {
        depth: "L2",
        title: "归一化放在加法的哪一边？",
        paragraphs: [
          "pre-norm 的一层是 y=x+F(N(x))，其雅可比为 I+J_F J_N。post-norm 写成 y=N(x+F(x))，其雅可比为 J_N(I+J_F)。对前者，跳过子层时仍有显式恒等通路；对后者，从输出回到输入的梯度先经过归一化。这给出可检验的结构差异。",
          "不要把式子中的矩阵当成普通标量交换顺序。想做数值验证，可以固定输入、随机向量 v 与参数，以中心差分估计 Jv，再与框架的 JVP 比较。",
        ],
      },
      {
        depth: "L3",
        title: "恒等项能被另一条路径抵消",
        paragraphs: [
          "若某一子层恰有 F(x)=−x，在无归一化的例子中 y 恒为零，导数也为零。显式恒等项绝不保证梯度永远为 1 或永不消失。深层网络的初始化、残差尺度、学习率和规范化都会影响训练过程。",
          "比较 pre-norm 与 post-norm 时固定深度、数据与初始化协议，记录各层残差 RMS、参数梯度范数和收敛曲线。要复现论文里的优化现象，还应检查是否使用了相同的学习率预热。",
        ],
      },
    ],
    mentor:
      "比较两篇模型代码，先把归一化、加法和主支路处理器各画成一个节点，再谈梯度稳定性。",
    exercise: {
      question: "标量残差层 y=x+c·x。若堆三层，c=−0.5，上游梯度为 1，输入梯度是多少？",
      answer: "每层导数为 1+c=0.5，三层相乘得 0.125。捷径的存在并未固定梯度的大小。",
    },
    references: [
      {
        title: "Xiong 等 · On Layer Normalization in the Transformer Architecture",
        url: "https://arxiv.org/abs/2002.04745",
      },
    ],
  },
  {
    ...defaults,
    id: "attention-variants-mla",
    title: "MHA、GQA、MLA 分别把什么留在缓存里？",
    english: "KV heads, low-rank latent attention and cache geometry",
    level: "进阶",
    minutes: 27,
    prerequisites: ["decoder-block", "kv-cache"],
    summary: "用每层每个 token 的标量数对照三种设计，单独记下解耦旋转位置编码的键。",
    goals: [
      "计算标准 KV、共享 KV 和压缩潜变量的存储",
      "区分减少历史缓存和减少每步运算",
    ],
    sections: [
      {
        depth: "L1",
        title: "逐词生成时，过去的状态一直留着",
        paragraphs: [
          "生成第 100 个 token 时需要与之前位置交互。MHA 通常给每个查询头存自己的 K、V；GQA 让多个查询头共享同一组 K、V。每头宽度 8，查询头 8 个时，MHA 每层每位置需 2×8×8＝128 个标量；若只有两个 KV 头，则只需 32 个。",
        ],
      },
      {
        depth: "L2",
        title: "把历史表示压缩，再决定怎样做点积",
        paragraphs: [
          "DeepSeek-V2 的 MLA 联合压缩每位置的键值内容，用低维潜变量保留与历史相关的信息，并单独处理旋转位置编码的键。以教学形状举例，潜变量宽度 12，另缓存一个宽度 4 的共享位置键，每层每 token 共 16 个标量。这个数字由给定架构与缓存布局决定。",
          "读论文的矩阵吸收推导时，先看线性投影能否移到查询或输出侧。若历史键上还带着随各位置变化的旋转，矩阵不一定能直接跨过旋转；解耦的位置分量正用于单独处理这部分。只删去普通 KV 缓存而无对应模型权重，无法把一个 MHA 模型变成 MLA。",
        ],
        table: {
          headings: ["假设均为 BF16", "1 个 token、1 层", "100 个 token、1 层"],
          rows: [
            ["MHA", "256 B", "25,600 B"],
            ["GQA", "64 B", "6,400 B"],
            ["示例 MLA 潜变量与位置键", "32 B", "3,200 B"],
          ],
        },
      },
      {
        depth: "L3",
        title: "先核实引擎到底缓存了哪种表示",
        paragraphs: [
          "有的实现为了通用内核先展开键值，有的实现直接在压缩表示上处理历史。调试时分别检查 cache tensor 的轴、dtype 与分配的 page 数，再对照框架的峰值显存。排除临时工作区后，看看随着历史长度增长，缓存斜率是否与账本一致。",
          "比较 decode 时把批量、序列长度、量化类型、并行策略与输出质量对齐。减少缓存字节有利于容量，在给定设备上仍可能增加投影、布局转换或特殊内核的开销。",
        ],
      },
    ],
    mentor:
      "对每个缓存轴各写一句“这个数为什么随历史位置增加”。参数、临时 Q 和 KV page 很容易被混算。",
    exercise: {
      question:
        "按表中示例 MLA，32 层、4 条序列、每条 1000 token，忽略页填充，BF16 缓存是多少？",
      answer: "每层每 token 32 B，总量为 32×32×4×1000＝4,096,000 B，约 3.90625 MiB。",
    },
    references: [
      {
        title: "DeepSeek-AI · DeepSeek-V2 技术报告",
        url: "https://arxiv.org/abs/2405.04434",
      },
      {
        title: "Ainslie 等 · GQA",
        url: "https://aclanthology.org/2023.emnlp-main.298/",
      },
    ],
  },
  {
    ...defaults,
    id: "sampling-policy",
    simulator: "nucleus-sampling",
    module: "12",
    title: "同一组 logits，为什么能生成不同的下一个词？",
    english: "Temperature, nucleus sampling and normalized support",
    level: "基础",
    minutes: 19,
    prerequisites: ["decoder-block"],
    quality: executed,
    summary: "用三个候选词算清 temperature 与 top-p 的顺序，再写出实际抽样所用的概率。",
    goals: ["正确归一化截断后的概率", "用分布对照代替只看一次生成的结果"],
    sections: [
      {
        depth: "L1",
        title: "模型给出分数，策略决定怎样从中选一个",
        paragraphs: [
          "若三个词的概率为 0.5、0.3、0.2，贪心总选第一个。按概率采样时前两个词都有可能出现。相同权重并不要求两次随机生成的文本完全一致，比较算法时先约定采样策略和随机条件。",
        ],
      },
      {
        depth: "L2",
        title: "从大到小，保留刚够的质量",
        paragraphs: [
          "top-p=0.75 时，第一个词的 0.5 不够，把第二个加上后累计为 0.8，已过阈值。保留整项，再归一化，得到 0.625、0.375、0。若阈值是 0.49，只保留第一个。top-k 则规定项数，当分布形状变化时保留的概率质量也会变。",
          "先调整 temperature 再选 nucleus 可能改变保留集合。若温度为 0.5，相当于先将原概率平方再归一化，得到 (25,9,4)/38。低温使最高概率更集中。贪心模式可单独实现；直接将分数除以零会产生非法数值。",
        ],
        formula: "pᵢ(T) = exp(zᵢ/T) / Σⱼ exp(zⱼ/T)，T > 0",
      },
      {
        depth: "L3",
        title: "实现时让边界和随机性可检查",
        paragraphs: [
          "相同 logits 一旦出现并列，排序以及阈值处的并列处理需要约定；重复实验还受随机数实现、并行调用次序与后端影响。脚本跳过零概率项，以原编号稳定处理并列，拒绝全零分布，直接对概率向量做断言，比看一次恰好采到了哪个词更能定位分布问题。",
          "做 speculative decoding 时，目标分布应当是应用约定温度、惩罚和截断后的目标策略。若错把另一个温度的概率放进接受率，输出仍可能看起来流畅，却难以保持目标分布。",
        ],
      },
    ],
    mentor: "先算清楚阈值最后保留了谁，再看随机种子。",
    exercise: {
      question: "概率为 (0.6,0.25,0.15)，T=1，top-p=0.8。第二个词的最终概率是多少？",
      answer: "保留前两个，保留质量 0.85，因此概率为 0.25/0.85＝5/17，约 0.2941。",
    },
    references: [
      {
        title: "Holtzman 等 · The Curious Case of Neural Text Degeneration",
        url: "https://arxiv.org/abs/1904.09751",
      },
    ],
    lab: {
      file: "sampling-policy.py",
      environment: "Python 3.9+ 标准库",
      command: "python3 sampling-policy.py",
      check: "截断得到 [.625,.375,0]；T=.5 时第一个词的概率为 25/38。",
      benchmark: "只对照分布，不评判生成质量。",
      status: "已运行温度与阈值边界检查",
    },
  },
  {
    ...defaults,
    id: "lm-training-step",
    module: "06",
    title: "让三词模型真的学一步",
    english: "A minimal language model training step",
    level: "基础",
    minutes: 24,
    prerequisites: ["embedding-tie", "reverse-autograd"],
    quality: executed,
    summary: "从四个监督位置推导第一行权重的梯度，实际运行 SGD，比较更新前后的交叉熵。",
    goals: ["对齐输入、标签和平均损失的分母", "从一次手算梯度检查训练代码"],
    sections: [
      {
        depth: "L1",
        title: "先把完整训练循环缩到一张表",
        paragraphs: [
          "取一个只有三个词的 bigram 模型，参数 W[i,j] 表示读到词 i 后预测词 j 的分数。两句训练数据为 [0,1,2]、[0,1,0]。去掉每句最后一个输入，将标签左移，得到四组样本：0→1、1→2、0→1、1→0。这个模型的条件只包含前一个词，但查表、损失和反向正是语言模型训练中的操作。",
        ],
      },
      {
        depth: "L2",
        title: "更新前先算出一个能核对的梯度",
        paragraphs: [
          "将 3×3 的 W 初始化为零，那么三个候选等概率，平均损失为 ln 3。看到输入 0 的两个样本目标都是 1。单个样本对这一行的导数为 (1/3,−2/3,1/3)，两个样本相加再除以全部四个标签，得到 (1/6,−1/3,1/6)。输入 2 从未作为上下文出现，最后一行没有梯度贡献。",
        ],
        code: {
          language: "Python",
          source:
            "logits = weight[ids[:, :-1]].reshape(-1, 3)\nlabels = ids[:, 1:].reshape(-1)\nloss = F.cross_entropy(logits, labels)\nloss.backward()\noptimizer.step()",
        },
      },
      {
        depth: "L3",
        title: "用一个更新查出移位和分母错误",
        paragraphs: [
          "学习率取 1，SGD 会将第 0 行更新到 (−1/6,1/3,−1/6)，所以再次读到 0 后目标 1 的概率上升。运行脚本先检查这一行的梯度，再检查同一批的平均损失下降。若梯度强了两倍，先找出是否把分母写成了句子数。",
          "扩展到真实 decoder 时要补上因果掩码、文档边界和 padding 掩码；多个 step 还要在适当的窗口清梯度。固定同一小批看到训练损失下降可以排查流水线连线，要评估泛化还需保留独立验证文本。",
        ],
      },
    ],
    mentor:
      "训练可能跑一小时都没有报错，却一直在预测当前词。用纸笔写下第一个预测位置和它的标签，是成本最低的一项检查。",
    exercise: {
      question:
        "若删掉第二句话，剩下 0→1 和 1→2 两个标签。零初始化时第 0 行的平均梯度变化吗？",
      answer:
        "保持 (1/6,−1/3,1/6)。贡献从两份变一份，分母也从四个变为两个。第 1 行梯度会变，因为其目标分布变了。",
    },
    references: [
      ce,
      {
        title: "PyTorch 2.9 · SGD",
        url: "https://docs.pytorch.org/docs/2.9/generated/torch.optim.SGD.html",
      },
    ],
    lab: {
      file: "lm-training-step.py",
      environment: "Python 3.10+，PyTorch 2.9 CPU",
      command: "python3 lm-training-step.py",
      check: "targets=4、initial_ppl=3，手算梯度一致且一次更新后损失下降。",
      benchmark: "固定小批的正确性检查。",
      status: "已运行 FP64 反向与 SGD 更新",
    },
  },
  {
    ...defaults,
    id: "ppl-evaluation",
    module: "14",
    title: "两份困惑度为什么不能直接放在一起比？",
    english: "Perplexity, token weighting and sliding windows",
    level: "进阶",
    minutes: 21,
    prerequisites: ["lm-training-step"],
    summary: "为两个不同长度的样本算全局困惑度，纠正重复计分和按句平均引起的偏差。",
    goals: [
      "用总负对数似然与有效 token 数汇总 PPL",
      "在滑动窗口中区别上下文位置与新评分位置",
    ],
    sections: [
      {
        depth: "L1",
        title: "先问模型给正确答案分配了多大概率",
        paragraphs: [
          "模型对两个目标词给出概率 1/2、1/8。平均负对数似然为 (ln 2+ln 8)/2=ln 4，困惑度是 4。直觉上，可以把它读成模型面对该样本时有效候选数的几何平均。比较时必须注明语料、tokenizer 和计分规则。",
        ],
      },
      {
        depth: "L2",
        title: "分母取有效标签数，别把句子当成同样长",
        paragraphs: [
          "文档 A 有一个目标，其概率为 1/2；文档 B 有三个目标，每个概率为 1/8。合并后 PPL=exp((ln2+3ln8)/4)=2^2.5，约 5.657。若把两份 PPL 直接平均则会报 5；若先平均两句的平均损失再求指数又变成 4。它们给文档的权重都与逐 token 汇总不同。",
        ],
        formula: "PPL = exp(Σ 有效位置负对数概率 / 有效目标总数)",
      },
      {
        depth: "L3",
        title: "重叠窗口给上下文，不重复发分",
        paragraphs: [
          "序列有位置 0～5，模型上下文窗口为 4。先用窗口 [0,1,2,3] 给目标 1、2、3 计分，再用 [2,3,4,5] 只给新目标 4、5 计分。第二窗口中的 2、3 提供上下文。若把两窗内所有移位标签都算一遍，位置 3 会重复，统计量也会偏。",
          "改变 stride 会改变每个目标得到的历史长度。若分词方案改变，分母的 token 含义也变了；可以在相同原始字节和边界条件下另报每字节负对数似然。只有当文本、正规化和计分目标一致，这种比较才可解释。",
        ],
      },
    ],
    mentor:
      "保存 sum_nll 和 num_scored 两列原始统计。半个月后换批量，也能重新算出正确的全局指标。",
    exercise: {
      question:
        "四个 worker 分别计了 0、1、3、0 个有效标签，有效两组的平均损失分别为 ln2、ln8。全局 PPL 是多少？",
      answer:
        "先汇总损失和与数量；空分片贡献零份总损失和零个目标，无需计算局部平均。全局仍为 exp((ln2+3ln8)/4)≈5.657。",
    },
    references: [
      {
        title: "Hugging Face Transformers · Perplexity of fixed-length models",
        url: "https://huggingface.co/docs/transformers/perplexity",
      },
      ce,
    ],
  },
];
