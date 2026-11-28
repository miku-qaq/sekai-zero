import type { Chapter } from "./types.ts";

const attention = {
  title: "Attention Is All You Need 原论文",
  url: "https://arxiv.org/abs/1706.03762",
};
const loss = {
  title: "PyTorch · CrossEntropyLoss 的目标与归约",
  url: "https://docs.pytorch.org/docs/stable/generated/torch.nn.CrossEntropyLoss.html",
};
export const modelBridge: Chapter[] = [
  {
    id: "tokens-to-block",
    title: "从一段文本到解码器的隐藏状态",
    lead: "前面在数组上练过地址与行列。训练框架接受的输入也有行列，但它必须先把符号变成数，再让每一行在模型中保持可追踪的身份。",
    concepts: ["token id", "嵌入", "因果注意力", "位置编码", "残差", "前馈网络"],
    lessons: [
      "tokenizer-bpe",
      "decoder-block",
      "embedding-tie",
      "rotary-position",
      "gated-ffn",
      "residual-jacobian",
      "attention-variants-mla",
    ],
    sources: [
      attention,
      { title: "RoFormer · 旋转位置嵌入", url: "https://arxiv.org/abs/2104.09864" },
    ],
    links: [
      { title: "运行完整 decoder 对照实验", url: "/infra-labs/decoder-block.py" },
    ],
    sections: [
      {
        title: "查表改变末轴，保留样本与位置",
        paragraphs: [
          "分词器把字节或字符序列分解，再映为词表中的整数。例如把某条输入表示为 [2,0,2]，整数 2 的大小本身并不表示词义。设词表 V=3，隐藏宽度 H=2，嵌入表三行分别是 [1,0]、[0,1]、[2,3]。查表的结果为 [[2,3],[1,0],[2,3]]。同一个 id 在两个位置共享参数行，反向时来自这两个位置的贡献会加到同一行。",
          "多条序列放在一起时，隐藏状态可记为 [B,S,H]，分别表示样本、位置与特征。若末尾有 padding，要在注意力和训练标签各自的语义中处理它。真实 BPE 的合并规则、词表与文本规范化属于模型输入契约，换了分词器，相同一段文字对应的序列和模型输入成本都可能变化。",
        ],
      },
      {
        title: "一个位置为什么能看到过去",
        paragraphs: [
          "用隐藏行乘不同权重得到查询 Q、键 K、值 V。为当前位置，把它的查询分别与允许的键作点积，按头宽的平方根缩放，再用 softmax 得到权重。若两个允许位置的分数同为 0，值分别是 [2,0]、[0,4]，合成的上下文为 [1,2]。自回归模型在位置 0 只许看它自己，第二个值不会贡献到位置 0。",
          "位置编码为相同内容的不同位置提供区分。RoPE 对成对特征按位置旋转，内积因此可以携带相对位置信息。随后把注意力输出经投影加回输入，再经过逐位置前馈层与另一条残差。若把输入复制到四个专家中的两个去计算，就得到后面 MoE 层要解决的数据流问题。",
        ],
        table: {
          headings: ["站点", "典型形状", "每行保存的内容"],
          rows: [
            ["分词后", "[B,S]", "词表 id"],
            ["嵌入后", "[B,S,H]", "一个 token 的特征向量"],
            ["多头注意力的 Q", "[B,头数,S,头宽]", "供比较的查询特征"],
            ["注意力输出投影后", "[B,S,H]", "隐藏宽度对齐残差，可以与块输入逐项相加"],
            [
              "最终词表投影（LM head）后",
              "[B,S,V]",
              "各位置对词表中每个词的未归一化分数",
            ],
          ],
        },
      },
    ],
    summary:
      "模型前向是一系列改变或保留某些轴的变换。通过行身份能理解共享参数、因果可见域和后面的路由。",
    exercise: {
      question:
        "词表中 id=2 在两个位置出现。若这两次对该嵌入行的局部梯度为 [1,2]、[3,−1]，这一行应收到多少？",
      answer:
        "对同一参数行相加得到 [4,1]。样本平均或 token 平均的系数应来自已定义的损失。",
    },
    task: "运行 decoder-block.py，观察分块推理和整段前向的 logits 对照。只修改未来位置的输入，检查更早位置的输出保持不变。",
  },
  {
    id: "batch-to-update",
    title: "从一个预测错误到一次可以重放的更新",
    lead: "现在一个 token 的隐藏状态可以产生词表分数。怎样让模型以后更愿意选择正确词？这需要一个标量目标、沿计算图的导数以及明确的一次更新所消费的有效数据。",
    concepts: ["logits", "交叉熵", "导数", "SGD", "有效 token", "随机状态与恢复"],
    lessons: [
      "lm-training-step",
      "mixed-precision",
      "gradient-accumulation",
      "distributed-sampler",
      "optimizer-state",
      "checkpoints",
      "packed-resume",
      "ppl-evaluation",
    ],
    sources: [loss],
    links: [
      { title: "核对一次完整语言模型训练步", url: "/infra-labs/lm-training-step.py" },
    ],
    sections: [
      {
        title: "把一个二维分数变成损失",
        paragraphs: [
          "设词表只有两个词，模型分数 z=[0,0]。用指数除以指数和得到概率 [0.5,0.5]。若目标是第一个词，负对数似然为 −log(0.5)≈0.6931。对 z 的梯度为概率减去目标的独热向量，即 [−0.5,0.5]。直观上，提高正确词的分数会降低损失。",
          "为了单独看到方向，暂把两个分数当作可学习参数。学习率 0.2 做一步 SGD，z 变为 [0.1,−0.1]，正确词概率上升到约 0.5498。真实模型将这份梯度继续沿输出投影、解码器与嵌入传回。单个导数描述输入微小改变时输出的变化率；复合函数的链式法则让每层只需把上游导数乘以本层的局部变化率。",
        ],
      },
      {
        title: "用同一个分母，才能比较两次训练",
        paragraphs: [
          "两条样本分别提供 1 个和 3 个有效目标。如果各自的未归约损失和为 2 与 3，全局 token 均值是 (2+3)/4=1.25。先各自平均再取平均会得到 (2+1)/2=1.5。不同卡或微批提供不同 token 数时，必须先选好要优化哪个目标。",
          "优化器可能还保存动量，混合精度可能有缩放状态。恢复后要接着更新，应同时恢复参数、相关优化器与调度器状态，以及数据与随机性所在的位置。检验恢复最直接的办法是同时跑一条不中断路径，对照下一批有效 token 和下一次更新。",
        ],
      },
    ],
    summary:
      "一个可复核的训练步同时定义输入、有效目标、归约分母和更新规则。并行机制要保留这些语义，才能比较性能。",
    exercise: {
      question:
        "若第二条样本全部是 padding，只剩第一条的一个有效目标，损失是多少？如果整批都无有效目标呢？",
      answer:
        "只余第一条时为 2/1。整批分母为零时普通均值无定义，训练程序要明确所有 rank 一致跳过或采用预先约定的处理。",
    },
    task: "手算两个分数的一次更新，再运行 lm-training-step.py。记录其实际词表、有效位置数与每步归约方式，解释为什么脚本的 loss 可以与上面的二词例不同。",
  },
];
