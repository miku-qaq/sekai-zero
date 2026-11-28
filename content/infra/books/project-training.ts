import type { Project } from "./types.ts";
import { ds, torchDist, zeroPaper } from "./dist-sources.ts";

const run = (n: number, stage: string) =>
  `torchrun --nnodes=1 --master-addr=127.0.0.1 --nproc-per-node=${n} train.py ${stage}`;
export const trainingProject: Project = {
  id: "training",
  title: "Project B · 从一个因果解码器长成分布式训练框架",
  goal: "让同一个 856 参数 Transformer 走完两次动量 SGD。每添加一种并行策略，要对照输出与参数更新，并能说明每个进程持有什么、传什么。由浅入深的空白骨架和完整可运行参考使用同一套入口。",
  setup:
    "解压后在含 train.py 的目录执行以下命令。需要 Python 3.10+ 和提供 Gloo 的 PyTorch 2.9；例如在新的虚拟环境中按 PyTorch 的系统/设备安装说明选择对应发行版。默认 CPU，torchrun 与 python 应来自同一环境。完整参考可以先执行 python verify.py 一次跑完 12 种配置和四个 rank 的 trace，使用 --port 可更换端口。单机分布式命令使用回环地址和默认端口 29500；端口被占用时给 torchrun 加 --master-port=另一个空闲端口。拥有足够 NVIDIA GPU 和 NCCL 的环境可加 --device cuda，先做数值自检。",
  stages: [
    {
      title: "搭建模型，先检查因果约束",
      files: ["model.py", "train.py", "scaffold.py"],
      rationale: "先固定词表、目标和单设备参考，才知道并行各端在重现什么。",
      steps: [
        "下载或解压完整项目。想自己实现时，在项目根目录运行 python scaffold.py my-training，然后进入 my-training；已有目录会被拒绝覆盖。骨架预留了注意力、环规约和并行策略的实现位置，旁边的原目录保留参考代码。",
        "实现 model.py 的 attention。将 Q/K/V 从 [B,S,D] 拆成多个头，仅允许可见的前缀参与归一化。check_attention 按目标位置和单个头逐项求参考。",
        "跟读 Front、Back 与 reference_step，列出 25 个输入及 22 个有效标签。运行两轮动量更新并对比参考。",
      ],
      command: "python train.py single",
      expect:
        "PASS single，logits=[5, 5, 17]，在验证用 CPU 环境中第二轮更新前的 loss 约 3.454283。",
      debug:
        "若第一个前缀参考不匹配，先检查掩码方向与 softmax 的归一化轴。若仅第二轮出错，检查动量与清梯度的时机。",
      extension:
        "打乱最后一个 token，确认更早位置的输出不变；换成第二组序列长度时同时修改位置表与断言。",
    },
    {
      title: "写两阶段环，先验消息再上模型",
      files: ["ring.py"],
      rationale: "用相邻进程交换同一组数字，建立集合通信所需的顺序和块归属。",
      steps: [
        "实现 ring_sum。按 ceil(N/P) 分块并以零补齐，在每轮完成发送和接收后才修改将被复用的缓冲。",
        "第一阶段把从左邻收到的部分和累加；第二阶段从本 rank 已完整的块出发，将收到的完成值覆盖到正确位置。",
        "分别在两个、三个和四个进程中执行，对照后端的 SUM。",
      ],
      command: run(3, "ring"),
      expect: "PASS ring；长度 0、1、5、16、19 分别得到正确结果。",
      debug:
        "若进程等待，核对每端的操作序号、目的 rank 和长度。若值错而组大小无误，先在四人环第一阶段结束时找出每端已完整的下标。",
      extension: "给每轮加入消息字节计数并验证含 padding 的实际消息大小。",
    },
    {
      title: "把不同长度的样本交给数据副本",
      files: ["model.py", "strategies.py"],
      rationale: "在各端获得同一份全局有效 token 平均梯度，基线中暂时不重叠通信。",
      steps: [
        "填入 replicas_step 的 DP 路径，以 rank 跨行切片取出互不重复的样本。",
        "用通信组对有效 token 数求和。将本地交叉熵和除以全局分母，反向后只对同参数坐标的梯度求 SUM。",
        "每端检查局部 logits 与同样本参考一致，compare_state 要求每个同名参数经过两次更新仍一致。",
      ],
      command: run(2, "dp"),
      expect: "PASS dp，DP=2 TP=1；每轮 22 个有效标签。",
      debug:
        "一端 12、另一端 10 个有效标签；直接均分局部 mean 会改变目标，即使所有副本的参数互相一致也不够。",
      extension:
        "加一个零有效 token 的本地微批，确保两端仍参加需要的通信，并给全局全空定义一致策略。",
    },
    {
      title: "切注意力的头与 MLP 的中间通道",
      files: ["tensor_parallel.py", "strategies.py"],
      rationale:
        "数据副本仍保留完整权重。用一个可微恒等复制和一个可微部分和代替全模型中的相应边。",
      steps: [
        "跟随 AXES 将 query/key/value/up 的输出行和 out/down 的输入列配成组。",
        "实现 Copy.backward 和 Sum.forward。对每端逻辑上相同的损失，分别在输入梯度与输出部分和处执行 SUM。",
        "在 replicas_step 中为 TP>1 创建 TensorDecoder。其 check 从完整参考参数切出对应坐标核验。",
      ],
      command: run(2, "tp"),
      expect: "PASS tp，DP=1 TP=2；每端计算 4 个头中的两个。",
      debug:
        "前向正确而输入梯度错误，检查 Copy 的反向；权重对应不上时确认 Linear.weight 按 [out,in] 存储。",
      extension: "增加一个输出偏置，先预测哪个位置只能加一次，再对照复制的 bias.grad。",
    },
    {
      title: "用显式激活梯度跨过流水边界",
      files: ["strategies.py", "model.py"],
      rationale: "一个进程的自动微分图不会自动沿普通 send/recv 延伸到另一个地址空间。",
      steps: [
        "保留 front 或 back 所属阶段；把五个样本分成 2、2、1 行的微批。",
        "前向发送激活，接收端将新缓冲设为可微叶子。反向逆序把收到的激活梯度交给前一阶段。",
        "所有微批共同除以整步分母，在两个阶段分别对照同一模型对应半部的两次 SGD 更新。",
      ],
      command: run(2, "pipeline"),
      expect: "PASS pipeline，三次边界为 [2,5,8]、[2,5,8]、[1,5,8]。",
      debug:
        "若程序阻塞，分别记录方向、微批号与发送/接收 shape；若两端更新不同，检查 gradients 是否按同一微批配对。",
      extension: "改为 1F1B，记录每阶段同时存活的激活数。先确保数值一致，再评估内存。",
    },
    {
      title: "把持久参数与优化器动量分给所有者",
      files: ["strategies.py"],
      rationale:
        "把 ZeRO-3/FSDP 的关键生命周期压缩为一个明确的组，观察何时需要完整权重。",
      steps: [
        "把同名参数顺序展平为统一布局。只保留本端分片、其动量和保存逻辑形状的 meta 模块。",
        "All-Gather 形成暂时的完整计算视图，反向后对展平的梯度 Reduce-Scatter SUM。",
        "只对本端分片执行动量更新，释放完整缓冲，下一步重新收集。以独立参考参数的同一段作校验。",
      ],
      command: run(2, "shard"),
      expect: "PASS shard，两个 rank 各持 428 个持久参数元素。参考模型另占内存。",
      debug:
        "先比第一个错误参数的名称、展平偏移、shape 和 dtype，确认梯度没有多除一次进程数。",
      extension:
        "用三进程运行，核对 856 个元素的 padding；再把分组变为前、后两组，画出预取的峰值账本。",
    },
    {
      title: "控制重计算与低精度的误差",
      files: ["model.py", "strategies.py"],
      rationale: "一次只改变一项机制，分别检查存储策略和数值精度。",
      steps: [
        "运行非重入 checkpoint，只重算 back。确认两次更新仍贴合普通精度参考。",
        "打开 BF16 autocast。检查 logits、标量损失和两轮更新的所有参数，采用显式放宽的容限。",
        "交替运行两个模式；CPU 逻辑验证不代表任何 GPU 的加速或显存峰值。",
      ],
      command: "python train.py checkpoint\npython train.py amp",
      expect: "两个模式分别输出 PASS；验证 CPU 上的 BF16 第二轮损失约 3.454323。",
      debug:
        "某些 CUDA 架构没有原生 BF16 路径，先用 CPU 验机制。加入随机层后，要核查重计算时 RNG 与副作用。",
      extension: "加入 dropout，比较保留 RNG 与主动改变 RNG 的重计算结果。",
    },
    {
      title: "组合 DP×TP，并生成真正的执行轨迹",
      files: ["strategies.py", "train.py"],
      rationale: "证明两个不同进程组各自传递正确坐标，然后用 profiler 检查真实执行。",
      steps: [
        "建四人网格，按固定顺序创建两组行和两组列。TP 伙伴读相同样本，DP 伙伴持相同参数分片。",
        "用四个进程执行两轮更新，逐个分片与参考模型比对。",
        "加 --trace-dir traces 生成各 rank 的 Chrome Trace，用 trace 查看器打开，定位 project_b_mesh、矩阵乘和集合通信。范围含正确性裁判；做性能比较时分开计时。",
      ],
      command: run(4, "mesh --trace-dir traces"),
      expect: "PASS mesh，DP=2 TP=2，四份 mesh-rank*.json 分属不同执行进程。",
      debug:
        "若候选梯度形状完全匹配却和参考不同，先给每个坐标标全局参数名与分片号，再检查它落在哪一列。",
      extension:
        "给每个策略单独划出无参考计算的计时窗口，保持相同有效 token 数和输入误差，比较关键路径。",
    },
    {
      title: "在真实 DeepSpeed 的抓取路径加一个观测点",
      files: ["zero-fetch.patch"],
      rationale:
        "在工业实现中直接检查何时需要抓取本地分片，用自己的小框架解释日志中数字的单位。",
      steps: [
        "阅读训练教材的 DeepSpeed 章节，取得 v0.16.4 的固定检出 e2dc3eeb1923073e32739596a4fd051417d4ff92。把补丁放在该检出根目录。",
        "核对 HEAD，再运行下列命令。检查增加的记录仅位于 fetch_numel 计算之后。",
        "在具备相应后端的两 rank ZeRO-3 训练中打开 DeepSpeed logger DEBUG，对照 module、forward 与 unavailable_shard_elements。",
      ],
      command:
        "git rev-parse HEAD\ngit apply --check zero-fetch.patch && git apply zero-fetch.patch\npython -m py_compile deepspeed/runtime/zero/partitioned_param_coordinator.py",
      expect:
        "补丁可应用，语法检查退出码 0。完整 DeepSpeed 训练的运行与耗时仍需设备验证。",
      debug:
        "已有修改的检出或不同版本可能不匹配，请使用独立的固定提交检出。日志的单位是本地分片元素，既不是字节也不是每个模块的总参数。",
      extension:
        "追踪一次 forward=False 的重新抓取，给出能区分预取命中与已有 in-flight 请求的第二个观测量。",
    },
  ],
  files: [
    "train.py",
    "model.py",
    "ring.py",
    "tensor_parallel.py",
    "strategies.py",
    "scaffold.py",
    "verify.py",
    "zero-fetch.patch",
  ],
  verification:
    "已在 macOS arm64、Python 3.12、PyTorch 2.9.0 上运行 single、BF16 amp、checkpoint、两进程 DP/TP/PP、两与三进程参数分片（含尾部补齐）、四进程 DP×TP。手写环在两、三、四进程 Gloo 下均通过五种长度对照。参考与并行实现对比两步动量更新；CPU profiler 实际导出并读取四份 mesh trace，每份都有 project_b_mesh。DeepSpeed 补丁已对固定提交原文件执行应用与语法检查。本项目的 CUDA/NCCL 路径、DeepSpeed 修改后的 GPU 训练与跨机性能尚未验证。",
  sources: [
    torchDist,
    zeroPaper,
    ds(
      "DeepSpeed v0.16.4 · 参数协调器",
      "runtime/zero/partitioned_param_coordinator.py",
      285,
    ),
  ],
};
