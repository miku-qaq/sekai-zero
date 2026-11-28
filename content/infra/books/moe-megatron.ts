import type { Book, Chapter } from "./types.ts";
import {
  core,
  coreReader,
  dispatcher,
  experts,
  layer,
  mapping,
  moeDemo,
  router,
  source,
} from "./moe-refs.ts";

const revision = "core_v0.13.0 · c550cf6";
const paper = {
  title: "Megatron-LM：Transformer 层的并行分解",
  url: "https://arxiv.org/abs/1909.08053",
};

const groups: Chapter = {
  id: "groups",
  title: "先建立训练进程到模型参数的对应表",
  lead: "你已经可以让两个进程分别持有两个专家。真实训练往往同时切分注意力矩阵、复制数据、拆流水阶段和分散专家。此时看到源文件中的 rank=1，单凭这个数字无法回答它有哪些参数。这一册始终沿同一个版本的代码，先建立所有权，再读执行，再改动它。",
  concepts: [
    "ModuleSpec",
    "模型并行组",
    "专家组",
    "expert data parallel",
    "参数所有权",
    "parallel folding",
  ],
  prerequisites: ["moe/dispatch"],
  sections: [
    {
      title: "从训练入口缩小到一层",
      paragraphs: [
        "先固定 core_v0.13.0。仓库根部的 pretrain_gpt.py 负责根据配置得到模型并执行训练所需的 forward_step；megatron/core/models/gpt 下的 layer specs 把层的位置与实现连接起来。ModuleSpec 可以看作一张装配说明，规定要构造哪种模块、将哪些子模块交给它。学会先寻找实际选中的说明，再进目录找 forward，可避免同时跟踪互斥的实现。",
        "本案例使用 decoder-only 模型，关注一个 MoE FFN，top-k=2、E=4、EP=2、expert TP=1，关闭共享专家及容量填充，先选 SequentialMLP 便于看清边界。把本层视为输入输出均是 [S,B,H] 的变换。注意力、残差和优化器仍属于完整训练，但可以沿这一个张量边界读懂一层。",
      ],
    },
    {
      title: "同一批进程可以属于不同的通信组",
      paragraphs: [
        "以四个进程为例，假设固定了一个流水阶段、普通 TP=1，且在这个例子里明确指定专家组为 [0,1] 和 [2,3]。前两进程共同拥有一套四个专家，后一对拥有另一份副本。E0 在 rank 0 与 2 各有同一坐标的一份；讨论 E0 的数据并行梯度时，应该联系这两个副本。E0 和 E2 属于不同参数，不能把它们当作相同参数坐标求平均。",
        "这里的全局 rank 排序是示例约定。实际进程清单从 parallel_state.py 的 RankGenerator、构造时的 order 和 get_ranks 读取。源码分别构造 decoder 和 expert 的 rank 生成器，再由 generator_wrapper 选择相应分组。对于不含额外 encoder 的示例，expert DP 度为 decoder_world_size/(expert TP×EP×PP)，还必须满足整除及源码的其他约束。不要把这一因子回乘到有效 batch 上。",
      ],
      table: {
        headings: ["全局 rank", "示例 EP 组内编号", "持有专家", "相同专家副本位置"],
        rows: [
          ["0", "0", "E0、E1", "2"],
          ["1", "1", "E2、E3", "3"],
          ["2", "0", "E0、E1", "0"],
          ["3", "1", "E2、E3", "1"],
        ],
      },
    },
    {
      title: "在构造阶段截住错误的假设",
      paragraphs: [
        "BaseMoELayer 持有传入的 ModelCommProcessGroups，从 ep_group.size() 和 ep_group.rank() 得到本地专家数和专家编号起点。四专家、EP=2 时，局部编号 0 不一定是全局 E0，因为组内 rank 1 的起点已经是 2。沿 MoELayer.__init__ 可依次定位 TopKRouter、token_dispatcher 和按 submodules.experts 装配的专家模块。",
        "调试第一天可以只在组内一个 rank 记录本层的组成员、局部专家编号、权重形状与分派器类型。随后挑另一 rank 做同样检查，手工拼出一个完整专家组。若直接从模型打印的一串相似类名猜并行策略，很难区分形态看似相同、但权重复制关系不同的配置。",
      ],
    },
  ],
  summary:
    "并行配置描述的是哪一组进程共享数据、持有哪些参数坐标。真实调用链起始于被装配的子模块。带着组成员与权重清单进入前向，比单独记住 EP/TP 数字更可靠。",
  exercise: {
    question:
      "在上面的明确布局中，rank 3 的局部专家 0 对应哪个全局专家？它的专家副本在哪？如果 EP=2、expert TP=1、PP=1、W=4，专家 DP 度是多少？",
    answer:
      "rank 3 在组内编号 1，本地 0 对应 E2，另一副本在 rank 1；4/(2×1×1)=2。进入其他 order 的训练作业时必须重新取得组成员。",
  },
  task: "对照 parallel_state.py 和 BaseMoELayer，把“组创建、组内编号、专家编号起点、dispatcher 构造”写为四步。尝试令 E=5、EP=2，指出构造阶段哪一个整除条件会失败。",
  lessons: [
    "process-groups",
    "parallel-strategies",
    "parallel-folding",
    "megatron-dispatch",
  ],
  sources: [
    paper,
    {
      title: "MoE Parallel Folding：解耦注意力与专家层的并行配置",
      url: "https://arxiv.org/abs/2504.14960v1",
    },
    source("megatron", "pretrain_gpt.py", 95, 192, "训练入口如何选择 GPT 组装方式"),
    core("models/gpt/gpt_layer_specs.py", 329, 392, "普通 MLP 与 MoE 子模块的装配分支"),
    core("parallel_state.py", 779, 832, "专家组生成器与大小关系"),
    core("parallel_state.py", 1205, 1298, "EP、专家 TP 与专家 DP 的进程组"),
    core(layer, 41, 161, "从专家所有权到实际模块的构造"),
  ],
  links: [coreReader],
};
const execution: Chapter = {
  id: "execution",
  title: "跟踪一次 MoE 前向的张量身份",
  lead: "上一章已经选定实际装配的层和参数所有者。现在让 rank 0 的两个 token 同时选远端专家，看看输入张量如何先按目的进程、再按本地专家排列，又如何恢复到原位置。每次遇到 view、sort 或 all_to_all，先问它改变的是形状、顺序还是所有者。",
  concepts: [
    "routing map",
    "两次 permutation",
    "门控乘入位置",
    "SequentialMLP",
    "恢复顺序",
    "tensor layout",
  ],
  sections: [
    {
      title: "从 forward 中的四行划分边界",
      paragraphs: [
        "在 MoELayer.forward 找 custom_forward 的四次调用，分别是 router_and_preprocess、dispatch、experts_compute、combine。先保持 S=2、B=1、H=4、TP=1。原张量有八个数，展平成 [2,4] 仍是两枚 token；top-k 为两位时可产生四条专家分配，逻辑分配行数变为四。不要把展平两个轴和路由复制混成同一步。",
        "固定版本的 TopKRouter 先生成 logits，再在所选 routing 配置下产出概率与布尔路由映射。路由图的每一列对应一个全局专家，每一行对应一枚 token；其尺寸 [T,E] 即使许多位置为零也没有自动变成紧凑的 [T,k] 编号表。预处理利用映射得到每专家数量与通信 splits。若启用容量截断，后面的有效分配量要按实际映射重算。",
      ],
    },
    {
      title: "收件箱与专家工作区有不同的顺序",
      paragraphs: [
        "输入按目的/专家打包，dispatcher 在 token_dispatch 中通过 EP 组发走激活与相应概率。若两个源 rank 均向某个接收进程发送 E2、E3 的行，收件箱可能是 [源0:E2,源0:E3,源1:E2,源1:E3]。此时 E2 的两行分开，无法直接当作一段连续输入。dispatch_postprocess 将各块整理为局部专家次序，得到 [E2:源0,E2:源1,E3:源0,E3:源1]。",
        "各非空专家的输入占据连续且互不重叠的行区间。空专家也需在 counts 中占据自己的位置。例如 [0,2] 表示只有本地专家 1 收到两行。若先移除零项再从 0 开始枚举，就会错误地使用本地专家 0 的权重。SequentialMLP 的实现按 tokens_per_expert 对激活与概率做同样的 split，逐位配对 local_experts。工业实现不同后端可能使用变长 GEMM，本例用显式 split 作为语义参照。",
      ],
      table: {
        headings: ["位置", "行的身份", "此处需保留"],
        rows: [
          ["router 后", "(token,expert) 分支", "概率、映射"],
          ["收件箱", "(source,local expert) 分块", "各来源 splits"],
          ["专家输入", "(local expert,source) 分块", "tokens_per_expert"],
          ["返回源进程", "原 token 的若干分支", "逆置换映射和原形状"],
        ],
      },
    },
    {
      title: "给每个门控概率找到唯一的乘法",
      paragraphs: [
        "教学项目把 gate 留在源端，回来后才乘。这里查固定版本的 SequentialMLP：它把 probs 和 tokens 一起送进本地 MLP。选择无融合、无偏置的分支时，MLP 在激活后给中间行乘 per_token_scale，再经第二次线性映射。这在无输出偏置时与缩放最终专家输出等价；线性映射和标量缩放可以交换，但不能一般性地把缩放穿过非线性。",
        "若层实际选择 GroupedMLP，切到同文件的 grouped 路径逐项对照：它会把两套权重分别 view 成按本地专家分组的三维张量，将拼好的行和 tokens_per_expert 传给两次 gg.ops.gmm，中间做激活及概率缩放。全空 rank 有单独矩阵乘路径，以便仍能产生参数梯度。继续沿 grouped_gemm_util.py 给出的 v1.1.4 进入后端：batch_sizes 必须是 CPU int64 向量，激活是 GPU BF16。对正常前向、未转置的权重，编译宏指向 SM80 才进入此版本的 CUTLASS 分支，其他所示配置走 cuBLAS。只看到 Python 上的一次 gmm 调用，还无法判断设备端有几次 GEMM。",
        "combine_preprocess 撤销专家侧重排；token_combine 按来源发回；combine_postprocess 调用 unpermute，重建原 token 的聚合输出与 [S,B,H]。这条路径的 unpermute 没有再传门控概率。若把教学 combine 中的乘权也抄进来，相当于在前向使用 g²。概率都为 1 的 top-1 测试无法发现这个错误。",
      ],
    },
  ],
  summary:
    "把形状、顺序、所有者、权重的乘入位置分别写下来。同一个符号 H 没变，不代表第 i 行仍属于同一枚 token。比对两套实现时，门控系数必须沿途只应用一次。",
  exercise: {
    question: "若两分支权重为 0.75 与 0.25，专家输出为 2 与 6，重复乘权后输出是多少？",
    answer:
      "正确输出是 0.75×2+0.25×6=3。重复乘权得到 0.75²×2+0.25²×6=1.5。此反例比所有权重取 1 的烟雾测试更敏感。",
  },
  task: "用源码阅读器手走一次 token dispatch 与归还，再在固定版 MLP 的 per_token_scale 处补上纸笔标记。写下哪些配置会进入另一套融合或 grouped 实现。",
  lessons: ["megatron-dispatch", "grouped-gemm", "moe-routing", "dropless-tiles"],
  sources: [
    core(layer, 163, 269, "前向装配与四阶段"),
    core(router, 394, 460, "从输入到路由结果"),
    core(dispatcher, 547, 700, "发送、接收和本地专家排序"),
    core(experts, 919, 974, "SequentialMLP 的分段与概率"),
    core(experts, 242, 301, "GroupedMLP 的两次 GEMM 与空接收分支"),
    core("transformer/moe/grouped_gemm_util.py", 3, 22, "后端入口与固定依赖版本"),
    source(
      "grouped",
      "csrc/grouped_gemm.cu",
      346,
      407,
      "v1.1.4 的约束与 CUTLASS/cuBLAS 分支",
    ),
    source(
      "grouped",
      "csrc/grouped_gemm.cu",
      151,
      188,
      "构造分组参数并在当前流执行 CUTLASS 内核",
    ),
    core("transformer/mlp.py", 123, 189, "固定 MLP 的门控缩放"),
    core(dispatcher, 701, 802, "还原专家次序与原 token"),
  ],
  links: [coreReader],
};
const adjoint: Chapter = {
  id: "adjoint",
  title: "从通信的伴随算子追到实际反向图",
  lead: "前向每一行已经回到正确的 token，还不能说明训练正确。设某个专家只在另一个进程使用了你的输入，它的输入梯度如何返回？若同一 token 产生两条分支，其两个梯度由谁相加？本章用一个与上游代码同形的实例把这两个操作分开。",
  concepts: [
    "逆 all-to-all",
    "autograd.Function",
    "梯度分片",
    "门控梯度",
    "激活重计算",
    "参数副本",
  ],
  sections: [
    {
      title: "把交换写成可手工求导的函数",
      paragraphs: [
        "rank 0 拥有 [1,2,3]，发送拆分 [1,2]；rank 1 拥有 [4]，发送拆分 [1,0]。接收行按源进程编号拼接后，rank 0 得 [1,4]，rank 1 得 [2,3]。假设损失在这两个目的进程上分别给出上游导数 [10,40] 与 [20,30]。交换对应的局部函数对每个输入只做一次复制，因此反向只需沿同一条边把上游导数还给拥有这个输入的位置。",
        "调换拆分以后，rank 0 发回 [1,1] 行，从其原来的 [1,2] 拆分接收，得到 [10,20,30]；rank 1 得 [40]。若此前某个 token 被复制成两条分配，返回到这两条分配后还需将梯度累加到原始 token。交换和复制的伴随在不同位置发生。",
      ],
      formula:
        "〈P x, v〉 = 〈x, Pᵀ v〉；对一一交换 Pᵀ=P⁻¹；若路由复制 R 含同一列的多条非零，则 Rᵀ 会求和。",
    },
    {
      title: "在源码中找梯度所需的最小状态",
      paragraphs: [
        "tensor_parallel/mappings.py 的 _AllToAll.forward 把 group、output_split_sizes 与 input_split_sizes 放入 ctx。输入先连续化；变长模式按输出拆分之和建第一维，再调用 PyTorch all_to_all_single。backward 恰好用相反顺序的拆分再调用同一类，并对非张量参数返回 None。这里没有将每个全部输入和输出都复制存入 ctx，因为反向交换依赖的是行身份及数量。",
        "专家权重梯度却需要其输入与上游导数，门控 logits 的梯度也要依赖分支输出和 softmax 的概率。若启用 moe 层重计算，custom_forward 可能在反向中重跑，因此只数 forward hook 的出现次数就会把重算误认为多训练了一批数据。读 profiler 时将训练步编号、前向/重算、反向的标签分开。",
      ],
    },
    {
      title: "一次错误平均能否躲过对照",
      paragraphs: [
        "若每个专家仅一个 EP 所有者，对所有 EP rank 的不同权重梯度直接 all-reduce，会把代表不同函数的同名局部参数混在一起。在存在专家数据副本时才沿对应 expert DP 组聚合。复制的 router 又有它自己的复制关系和目标损失分母。先把一次更新的全局目标写在纸上，再决定是 SUM 还是 mean。",
        "项目 C 让每个 rank 只对自己的输入贡献全局均方目标的一部分，router 梯度跨组做 SUM；本地专家已有从两端来到自己的上游梯度，直接用本地 dW 更新。测试把每位专家的更新与单进程持有所有专家的参考比较，还检查 x.grad。仅比分布式总 loss 会漏掉错误归约。",
      ],
    },
  ],
  summary:
    "交换、重复选路、门控和参数复制有各自的伴随关系。源码中的 ctx 决定一个 autograd 节点需要保存什么，参数归约组则决定一个训练步中哪些梯度才能相加。",
  exercise: {
    question:
      "若 rank 1 的输出为空，却仍有本地输入送到了 rank 0，能否跳过 rank 1 的 backward？",
    answer:
      "不能。rank 1 的输入梯度依赖 rank 0 反向送回的行，其他 rank 也有匹配的集体操作。应让空输出保留图中的边，并使用包含零的分片表。",
  },
  task: "在 Project C 的 check_patch.py 中手工推导 send/recv 与 x.grad，先遮住断言，再对照实际运行结果；要检测缩放错误，令每个目的位置的上游导数不同。",
  lessons: [
    "collectives",
    "gradient-accumulation",
    "activation-checkpointing",
    "global-grad-norm",
    "megatron-dispatch",
  ],
  sources: [
    core(mapping, 420, 461, "_AllToAll 的保存状态与反向"),
    core(layer, 245, 272, "完整 MoE 的可选重计算"),
    core("parallel_state.py", 1277, 1307, "专家数据副本的进程组"),
  ],
  links: [moeDemo],
};
const patch: Chapter = {
  id: "source-lab",
  title: "修改一个真实通信边界，并证明它仍可求导",
  lead: "前面追踪的是 GPU 训练系统，学习者却不必等到获得多卡集群才练习源码修改。固定文件的变长 all-to-all 分支把输出地点绑定到当前 CUDA 设备。我们提出一项可核验的小改动，让结果随输入设备分配，然后在两进程 CPU/Gloo 上验证这一个 autograd 边界。",
  concepts: [
    "源码补丁",
    "设备契约",
    "回归用例",
    "文件 SHA-256",
    "分层验证",
    "性能假设",
  ],
  sections: [
    {
      title: "先复述旧分支和目标行为",
      paragraphs: [
        "打开固定 commit 的 mappings.py，在 _AllToAll.forward 找到 group.size()==1 快路，然后找 output_split_sizes 为 None 的等分分支。只有变长分支主动按第一维总数分配输出，并显式传入 torch.cuda.current_device()。因此只跑 world_size=1 或等分 API，根本不会执行准备修改的语句。",
        "补丁把显式 device 改为 input.device。对输入已经位于当前 CUDA 设备的正常调用，它仍要求相同的设备；在 CPU 输入和支持 all-to-all 的 Gloo 后端组合下，这一分配不再要求初始化 CUDA。若调用者原本传入的输入与后端或进程组不匹配，这一行不能独自修复整个分布式配置。",
      ],
    },
    {
      title: "在同一份源码上核验前向和反向",
      paragraphs: [
        "Project C 附有标准 git patch 及测试脚本。先在隔离目录拿到指定版本，执行 git apply --check 确认 diff 能匹配文件，再应用到这份一次性 checkout。测试核对改后文件的 SHA-256，然后由 Python AST 只取这个固定文件中未重写的 _AllToAll 类。它在 autograd 和真实 Gloo 组内运行，没把整个 Megatron 运行时装进测试。",
        "输入拆分是不对称的且有空对端。前向必须得到上一章的 [1,4] 和 [2,3]，再以真实输出的十倍作为上游导数反向，比对来源位置的 [10,20,30] 和 [40]。这同时排除了“输出碰巧相同”和“交换错误而梯度常量掩盖错位”两种薄弱测试。",
      ],
      code: {
        language: "shell",
        source:
          "git -C Megatron-LM rev-parse HEAD\ngit -C Megatron-LM apply --check ../input-device.patch\ngit -C Megatron-LM apply ../input-device.patch\npython check_patch.py Megatron-LM/megatron/core/tensor_parallel/mappings.py",
      },
    },
    {
      title: "把通过单元测试后的下一步具体化",
      paragraphs: [
        "先选设备条件与后端匹配的 NCCL 用例，检查默认 CUDA 设备和输入设备相同时与原版一致。再沿 MoELayer→dispatcher→_AllToAll 跑一小步，逐项比输出、参数与 router 梯度、一次更新和显存。将等分、非均匀、零长度、重计算及并行组布局分别纳入覆盖。此项目已跑边界单测，尚不能替代完整 Megatron 作业或跨节点性能验收。",
        "若想尝试性能改动，另立假设。例如固定路由计数时，复用 splits 可省下一次可见 host 等待。先记录触发同步的位置、复用键应含哪些组/形状/路由代次，安排相邻两步路由相同与不同的对照。若计数过期导致错误收包，哪怕计时更小也不能接入训练。以 correctness→单层→整步的顺序扩大证据范围。",
      ],
    },
  ],
  summary:
    "从用户可观察的设备与张量契约出发，给固定上游写最小补丁，构造一定经过该分支的不对称输入，验收前向、反向和验证边界。这个过程可以迁移到真正的专家调度修改。",
  exercise: {
    question: "为什么不能把“两个进程的源码单测通过”写成“Megatron CPU 训练已验证”？",
    answer:
      "测试只从固定版本提取并运行一个通信类，覆盖指定 Gloo 张量及梯度。完整模型的组初始化、CUDA 专用流、专家算子、优化器、训练入口和 checkpoint 均是其他执行路径。",
  },
  task: "按项目步骤应用补丁并运行单测；然后将 upstream 设为全 1 比较。写出该退化测试可能漏掉的行错位，并说明保留原不同导数的价值。",
  lessons: [
    "megatron-dispatch",
    "communication-tail",
    "cluster-triage",
    "experiment-design",
  ],
  sources: [
    core(mapping, 420, 461, "补丁的固定上游上下文"),
    core(dispatcher, 602, 630, "通向待测通信算子的工业调用点"),
    {
      title: "PyTorch 分布式集合通信 API",
      url: "https://docs.pytorch.org/docs/2.9/distributed.html#torch.distributed.all_to_all_single",
    },
  ],
  links: [coreReader],
};
export const megatronBook: Book = {
  id: "megatron",
  title: "Megatron-Core 原理与源码解析",
  domain: "工业训练系统",
  intro: `沿固定源码 ${revision} 读完一条 MoE 训练调用链。从进程组与模块装配开始，跟踪概率、分片和专家参数，最后亲手修改真实 autograd 通信算子，并用两个进程检查它的前向和反向。`,
  outcome:
    "能定位配置实际选中的 MoE 执行路径，辨认状态与梯度所有者，给工业代码设计可重复的最小修改试验。",
  project: "experts",
  parts: [
    { title: "从配置与组装到实际前向", chapters: [groups, execution] },
    { title: "从梯度所有权到修改上游源码", chapters: [adjoint, patch] },
  ],
};
