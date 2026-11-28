import type { Chapter } from "./types.ts";
import { doc, lab, projectB, torchDoc } from "./dist-sources.ts";

export const moduleChapter: Chapter = {
  id: "modules-and-state",
  title: "让梯度找到需要更新的模型参数",
  lead: "知道 x.grad 从哪里来之后，还缺一条工程上的连接：谁把成百个叶子组织成一个模型，又由谁在每一步修改它们？先给一个只有两个参数的线性层写出完整状态。",
  concepts: ["nn.Module", "Parameter", "buffer", "state_dict", "优化器参数组"],
  sections: [
    {
      title: "同是 Tensor，谁会被优化器更新",
      paragraphs: [
        "取 y=wx+b。把 w、b 登记为 Module 的 Parameter，model.parameters() 才能按模型结构找到它们。仍可能需要随模型移动、保存但不参与训练的数，例如固定缩放值；使用 register_buffer 可以把它登记为缓冲，persistent=True 时进入 state_dict。普通 Python 属性可以引用一个 Tensor，却不会因此自动获得 Parameter 或 buffer 的注册语义。",
        "优化器接收你明确交给它的参数集合。给一个普通张量设 requires_grad=True，可以让它在反向时收到梯度；如果它没有交给优化器，optimizer.step 不会替它更新。反之，一个已注册参数若未出现在当前计算路径，.grad 也可能为 None。调试时先打印 named_parameters()、named_buffers() 与参数组，再看对象和值。",
      ],
      code: {
        language: "python",
        source:
          "import torch\nfrom torch import nn\nlayer = nn.Linear(1, 1)\nlayer.register_buffer('scale', torch.tensor(2.))\nassert set(dict(layer.named_parameters())) == {'weight', 'bias'}\nassert set(layer.state_dict()) == {'weight', 'bias', 'scale'}\nassert 'scale' not in dict(layer.named_parameters())",
      },
    },
    {
      title: "一条样本的完整更新",
      paragraphs: [
        "令 w=2、b=1、输入 x=3、目标 t=5，输出 y=7。定义半平方损失 L=(y−t)²/2，得 L=2。反向先返回 y−t=2，再给 w 累加 2×3=6，给 b 累加 2。学习率 0.1 的普通 SGD 使 w 变为 1.4、b 变为 0.8；同一个 x 现在预测 5，核对这个小算例无需训练数据或 GPU。",
        "把调用顺序写成 zero_grad、forward、loss、backward、step。zero_grad 控制本轮从什么梯度缓冲开始，backward 在参数上写入或累积梯度，step 读取它们和可能存在的优化器历史。model.train() 设置模块的训练行为，model.eval() 会影响 dropout 等模块，但本身不会关闭自动微分。推理时通常还应使用 no_grad 或 inference_mode 来规定是否记录图。",
      ],
      formula: "∂L/∂b = y−t；∂L/∂w = (y−t)x",
    },
    {
      title: "究竟要把哪些状态带到下一步",
      paragraphs: [
        "权重和持久 buffer 可以从模型 state_dict 导出；含动量的优化器还需自己的 state_dict 来恢复历史。学习率调度器、随机数与数据位置同样能改变下一步。模型 state_dict 包含张量引用，若想在同一进程中比较更新前后的值，要先克隆或深拷贝；只保存字典对象再继续原地更新可能导致两份观察一同变化。",
        "模型可以包含嵌套子模块，参数名由路径组成。Project B 的 front.query.weight 与 back.up.weight 都是矩阵，但属于不同算子；后续比较分片就依赖这些名字。张量存储、参数身份和优化器记录被分清后，下一章才能将一个标量的更新推广到整批 token。",
      ],
    },
  ],
  summary:
    "计算图决定梯度如何传播，Module 决定哪些状态被命名与收集，优化器决定哪些参数实际更新。",
  exercise: {
    question: "若仅把 weight 交给 SGD，仍对上例完整 loss 调 backward，bias 会怎样？",
    answer:
      "bias.grad 可以为 2，但未交给优化器，step 后 bias 仍为 1。还要注意该优化器的 zero_grad 不会清除它。",
  },
  task: "按手算设置 weight/bias 再执行一次 SGD；随后故意从优化器中去掉 bias，比较两个量的 .grad 与数值。",
  lessons: ["tensors", "optimizer-state", "lm-training-step"],
  sources: [
    torchDoc("PyTorch 2.9 · Module 与缓冲区注册", "generated/torch.nn.Module.html"),
    torchDoc("PyTorch 2.9 · 优化器与参数组", "optim.html"),
  ],
  links: [projectB],
};

export const contextChapter: Chapter = {
  id: "sequence-layout",
  title: "把长序列分开，仍然计算同一个注意力",
  lead: "上一章把头分给了不同进程，每个头保留整段序列。现在假设长度扩大到单个 rank 难以保存全部激活。切序列能节省本地空间，却让一个 query 需要的 key/value 分散到多个进程。",
  concepts: [
    "Context Parallelism",
    "Sequence Parallelism",
    "All-to-All 换轴",
    "在线 softmax",
    "因果掩码",
  ],
  sections: [
    {
      title: "看同一行 query 的依赖",
      paragraphs: [
        "设 B=1、S=4、头数 H=2，每头宽度 2，两端按位置各持两行。位置 3 的因果 query 可见位置 0 至 3 的所有 K/V，本地只有 2、3；仅在本地做注意力会丢失前半段。位置 0 只可见 0，却仍不能用本地序号替代全序列位置，否则放到第二个 rank 上的本地 0 会被当作序列开头。",
        "序列维切片的用途要看在哪一段程序发生。Megatron 风格的序列并行可在某些逐 token 算子（如 LayerNorm）中分摊保存的输入，并在进入需要完整布局的 TP 运算前后收集或规约分发。上下文并行则要处理注意力跨序列的 K/V 依赖。两个概念可以组合，不能只用本地 shape [S/P,...] 的外观判断通信。",
      ],
    },
    {
      title: "以头换序列的第二种布局",
      paragraphs: [
        "每端初始局部 Q 块 [2 个位置,2 个头,2]。在一次按头目标切分的 All-to-All 中，rank 0 留下本地位置的头 0，把头 1 送给 rank 1；rank 1 的两种头也分别送往相应所有者。重排收到的分片之后，rank 0 获得 [4 个位置,1 个头,2]，rank 1 类似。K 与 V 同样换轴后，每个本地头有整条序列，计算完成再做逆交换。",
        "只统计 Q 的远端载荷：每端发送 2×1×2=4 个元素，Q/K/V 合计 12 个，FP32 时每端 48 B。若 Q/K/V 具有不同头数、通信融合或额外填充，数字随之变化。这个简单的换轴例子要求头和序列切分可整除。",
      ],
      table: {
        headings: ["进程", "交换前的位置、头", "交换后的所有权"],
        rows: [
          ["0", "位置 0、1；头 0、1", "位置 0–3；头 0"],
          ["1", "位置 2、3；头 0、1", "位置 0–3；头 1"],
        ],
      },
    },
    {
      title: "让 K/V 块绕环，避免先收齐全部数据",
      paragraphs: [
        "另一条路径让 query 留在原地，逐块接收 K/V。设一个 query 的两个块分别给出单个分数 0 和 log 2，对应值为 3 和 6。第一块的最大值 m=0、相对指数和 l=1、未归一化加权和 o=3。与第二块合并时新最大 m′=log 2；旧统计量乘 exp(−log 2)=1/2，再加上新块，得到 l′=1.5、o′=7.5，最终输出 5。把两个局部 softmax 的 3 和 6 直接平均只得到 4.5。",
        "因果屏蔽必须按全局位置应用。一个全被屏蔽的块应跳过或显式表示其零贡献，避免将两个负无穷相减生成 NaN。反向也需将每个 query 对不同 K/V 所有者的梯度正确返回、累加；仅前向输出匹配不足以验证训练。先做密集完整注意力的数值比较，再衡量 K/V 传输可否被块计算遮住。",
      ],
      formula: "m′=max(m,m块)，l′=e^(m−m′)l+e^(m块−m′)l块，o′同理，y=o′/l′",
    },
  ],
  summary:
    "从头分片到序列分片，先判断一个输出依赖哪些输入，再选择换轴或移动 K/V。接下来把不同层交给不同 rank，则需要显式返回边界激活的梯度。",
  exercise: {
    question: "同一示例若将第二块完全屏蔽，输出和对第二块 value 的梯度应是什么？",
    answer:
      "只剩第一块，输出为 3；第二块权重为零，value 的梯度为零。若本地仍给出 4.5，说明屏蔽或块间归一化有误。",
  },
  task: "在 Ring Attention 互动中更换分块；在纸上算一次两个块的归一化，再在长序列专题里对照前向和反向的单设备参考。",
  lessons: [
    "sequence-context",
    "sequence-context-parallel",
    "ring-attention",
    "online-softmax",
  ],
  sources: [
    doc("DeepSpeed Ulysses · 序列与头的换轴", "https://arxiv.org/abs/2309.14509"),
    doc("Ring Attention · 跨设备分块计算", "https://arxiv.org/abs/2310.01889"),
    doc(
      "Reducing Activation Recomputation · 序列并行",
      "https://arxiv.org/abs/2205.05198",
    ),
  ],
  links: [lab("运行分块的 Ring Attention", "ring-attention")],
};
