import { contextChapter } from "./dist-bridges.ts";
import type { Book } from "./types.ts";
import { doc, ds, lab, projectB, torchDist, zeroPaper } from "./dist-sources.ts";

export const trainingBook: Book = {
  id: "training",
  title: "大模型分布式训练系统",
  domain: "并行训练",
  project: "training",
  intro:
    "把训练缩小到可以逐元素核验的因果解码器。先保持数学目标，依次改变数据副本、单层权重、层间激活和优化器状态的所有权，随后把两个并行维组合起来。",
  outcome:
    "能为一次更新画出数据与状态所有权，手算通信与流水槽，修改训练策略后用两步参考更新验证，并通过固定版本的 ZeRO-3 代码解释真实缓冲的寿命。",
  parts: [
    {
      title: "把一个正确的单设备更新拆开",
      chapters: [
        {
          id: "replicas-and-loss",
          title: "让多个副本学习同一个目标",
          lead: "语言模型的一次更新已有完整参考。若单进程处理数据太慢，可以复制参数，各进程只处理自己的样本。我们从如何保持损失与参数更新完全对齐开始。",
          concepts: ["DP", "有效 token", "微批", "梯度累积", "优化器状态"],
          prerequisites: ["pytorch/decoder-update", "network/collective-contract"],
          sections: [
            {
              title: "分清三个计数器",
              paragraphs: [
                "模型副本数 D 表示同一份参数有几位执行者，microbatch size 是一次前向在该副本上处理的样本数，梯度累积 A 表示一次参数更新之前积累多少次微批贡献。若各副本都满批，按样本计 G=D×microbatch size×A。TP 或 PP 的其他 rank 继续为相同样本计算，不能再乘进 G。若填充、尾批或丢弃样本，各次实际计数才是依据。",
                "Project B 令全局行号 0 至 4 交替分给两个副本。rank 0 得 0、2、4，共 12 个有效 token；rank 1 得 1、3，共 10 个。每端算局部交叉熵和，再把全局分母 22 用于反向，逐参数做 SUM。相加来自不同样本的梯度，得到与完整批相同的方向。这里手工 SUM，因此不能再自动套用 DDP 的平均。",
              ],
              formula: "∇L = (Σᵣ Σᵢ∈r ∇ℓᵢ) / (Σᵣ nᵣ)",
            },
            {
              title: "一次更新必须有共同的时间线",
              paragraphs: [
                "初始参数与动量一致，前向期间不能让一个副本先更新参数再处理本轮其他微批。将各微批对同一参数位置的贡献累加，同步，裁剪（若启用），执行一次 optimizer.step，再清梯度开始下一轮。若一个 rank 因有效数为零自行跳过 collective，通信序列便不同。全局分母为零时所有 rank 应共同跳过更新，连动量和权重衰减的状态也要考虑。",
                "两个有效权重分别为 1、3 的类别做带权均值时，分母要改为有效目标的类别权重之和。把损失还原为分子与分母，再推导每个进程贡献，常比记住某个训练框架默认除几次更可靠。",
              ],
            },
            {
              title: "核对数据流，再考虑重叠",
              paragraphs: [
                "运行 dp 先检所有本地 logits，再用完整批的两轮动量 SGD 检每个参数。把数据改为两端完全相同，可以单独定位归约尺度；让两个 rank 刻意使用不同的有效长度，可检测错误的局部 mean。随后才用 DDP 在 backward 就绪时发桶，比较数值不变和关键路径是否改变。",
                "若批由 DistributedSampler 补齐，训练与验证的样本贡献可能不同。五条样本填成六条的重复项会改变全局的统计目标。Project B 使用显式切片，因此不补数据；迁移到成熟训练器时，应记录每个副本真正消费的样本标识。",
              ],
            },
          ],
          summary:
            "数据并行将样本分开，却让每个副本保留完整模型。当单个矩阵连同工作区都放不下时，必须进一步拆开算子。",
          exercise: {
            question:
              "四个 DP 副本、每个微批 2 条、累积 3 次，又使用 TP=2。满批时全局多少条序列？",
            answer: "4×2×3=24。TP 的另一进程计算每条样本的另一片，没有增加样本。",
          },
          task: "将所有 rank 的 loss 除以各自有效数再做 SUM，运行 dp 找到参考更新失配。恢复代码并核对最后一行 22 个有效 token。",
          lessons: [
            "distributed-sampler",
            "gradient-accumulation",
            "optimizer-state",
            "pytorch-ddp",
          ],
          sources: [
            torchDist,
            doc(
              "PyTorch Distributed · 梯度同步设计",
              "https://arxiv.org/abs/2006.15704",
            ),
          ],
          links: [projectB],
        },
        {
          id: "tensor-slices",
          title: "为什么两个矩阵乘可以配成一对",
          lead: "单个设备若没有空间为完整 MLP 的中间通道和权重服务，可把每个输出看成多个独立贡献。先问矩阵乘中哪个轴可以分别算，再考虑通信。",
          concepts: ["列并行", "行并行", "head 分片", "部分和", "伴随通信"],
          sections: [
            {
              title: "按输出通道拆，按输入通道合",
              paragraphs: [
                "以数学记号 Y=XW 为例。输入一行 [1,2]，W₁=[[1,0,2,0],[0,1,0,2]]，则预激活为 [1,2,2,4]。TP=2 时第一个 rank 只负责前两列，第二个负责后两列。ReLU 逐元素执行，不需要跨 rank 看其他通道。再令 W₂ 的两段行为 [[1,0],[0,1]]、[[1,0],[0,1]]，两个局部乘积为 [1,2] 与 [2,4]，相加才得到完整输出 [3,6]。",
                "PyTorch Linear 的 weight 存储为 [out,in]，实际执行 x@weight.T。代码以第 0 轴切 up 的权重，等价于数学 W₁ 的列分片；down 的第 1 轴切与局部激活配对。若有输出偏置，应在跨 rank 的部分和形成后加入一次；每端提前加同一份偏置再相加会扩大偏置。",
              ],
              table: {
                headings: ["张量", "rank 0", "rank 1"],
                rows: [
                  ["X", "[1,2]", "[1,2]"],
                  ["φ(XW₁) 的分片", "[1,2]", "[2,4]"],
                  ["与 W₂ 局部相乘", "[1,2]", "[2,4]"],
                  ["All-Reduce(SUM) 后", "[3,6]", "[3,6]"],
                ],
              },
            },
            {
              title: "反向为什么换了通信的位置",
              paragraphs: [
                "设完整输出的上游梯度为 G，每个部分和的导数都是 G，因此前向 SUM 这个映射在本例的反向直接把同一 G 交给本地路径。反过来，前向把同一个 X 交给两个分支，反向每端只算出该分支贡献的 dX，需要把两份相加。注意建模约定：此处 TP 端观察的是同一逻辑损失的副本，不能再对其求和。若两端计算彼此独立的目标，应重新推导。",
                "在上例全正且 dY=[1,1]，两端 dA 分别为 [1,1]；对应 W₁ 分片对 dX 贡献 [1,1] 和 [2,2]，合并后 dX=[3,3]。tensor_parallel.py 在输入位置使用 Copy（前向恒等、反向 SUM），在输出位置使用 Sum（前向 SUM、反向恒等）。把两个反向规则交换，前向仍可全对，训练更新会偏离。",
              ],
              formula: "Y=Σᵣ φ(XW₁ᵣ)W₂ᵣ，dX=Σᵣ[(GW₂ᵣᵀ)⊙φ′(XW₁ᵣ)]W₁ᵣᵀ",
            },
            {
              title: "同一个规则迁移到注意力的头",
              paragraphs: [
                "贯穿模型有 4 个独立头、每头宽度 2。TP=2，每端 Q、K、V 各取两个头，对应张量从 [b,5,8] 切成 [b,5,4]，重排为 [b,2,5,2]。同一头的查询需要这条序列的全部键；这里只切头，所以本地拥有计算所需的全部序列位置。输出投影按输入列分片，仍用部分和归约。",
                "若改为分割序列，每个局部 query 还需远端 key/value。可以用不同布局重排数据，或在多个块上滚动维护稳定的 softmax 统计。KV 头共享、非整除头数、上下文并行等会改变切片契约。先在简单的整除条件下通过两步更新，再引入这些扩展。",
              ],
            },
          ],
          summary:
            "TP 切的是一个算子内部的数据依赖。接下来先改变序列所有权，分析一个本地 query 为何需要远端 K/V。",
          exercise: {
            question:
              "如果先在每端对部分和 −2、3 各做 ReLU，再 SUM，与先 SUM 再 ReLU 相同吗？",
            answer: "前者 3，后者 1。非线性不能越过需要相加的部分和。",
          },
          task: "在两进程 tp 里把 Copy.backward 的 SUM 改成恒等，预测最先失去正确梯度的是哪一类复制参数，再用整模参数断言定位。",
          lessons: [
            "tensor-parallel-linear",
            "parallel-strategies",
            "sequence-context",
            "sequence-context-parallel",
            "ring-attention",
          ],
          sources: [
            doc(
              "Megatron-LM · Transformer 算子配对切分",
              "https://arxiv.org/abs/1909.08053",
            ),
            torchDist,
          ],
          links: [lab("对照 TP 前向和反向", "tensor-parallel"), projectB],
        },
        contextChapter,
        {
          id: "pipeline-boundary",
          title: "让另一进程接完这一层",
          lead: "如果模型由很多层组成，按层切分可以减少每台设备同时持有的参数。新的问题是前向被切断后，边界梯度怎样沿原路返回，以及各设备能否同时有工作可做。",
          concepts: ["流水阶段", "微批次", "fill-drain", "1F1B", "激活梯度"],
          sections: [
            {
              title: "把一条跨进程的边补回去",
              paragraphs: [
                "Project B 的 stage 0 完成嵌入与注意力，stage 1 接着做 MLP 和输出头。stage 0 发送形状 [b,5,8] 的激活 A 并保留本地计算图。接收进程拿到的是新的数值缓冲，将其视作 requires_grad 的叶子再计算损失。调用 loss.backward() 后该缓冲的 grad 就是 ∂L/∂A；发回 stage 0，再执行 A.backward(收到的梯度)，前半段的参数才会取得贡献。",
                "从样本总数 5、微批大小上限 2 得到实际行数 [2,2,1]。边界 FP32 前向字节依次为 320、320、160 B，反向梯度形状相同。三次的损失分子都除以整步有效标签 22；各自除以本微批数目会改变更新。流水微批分割了原样本集，并不在 DP 之外额外生成样本。",
              ],
            },
            {
              title: "给四阶段八微批画时间线",
              paragraphs: [
                "先看理想均衡模型：每阶段每个微批的前向耗一个槽，反向也耗一个槽，通信开销忽略。微批 0 在各阶段的前向槽为 1、2、3、4，微批 1 为 2、3、4、5，微批 7 为 8、9、10、11。全部前向排空后，按相反方向和微批逆序反向，最后一个反向槽为 22。每阶段做了 16 个有用槽，利用率是 16/22=8/11。",
                "1F1B 常在预热后交替做一个前向和一个反向，使较早微批的激活能尽早释放。在同样简化的同步参数更新设置中，改调度主要能改变激活存活量，不能凭调度名认为所有空泡消失。若某阶段更慢、通信占用流或各微批长度不同，需要按真实依赖重新排表。",
              ],
              table: {
                headings: [
                  "微批",
                  "stage 0 前向",
                  "stage 3 前向",
                  "stage 3 反向",
                  "stage 0 反向",
                ],
                rows: [
                  ["0", "1", "4", "19", "22"],
                  ["1", "2", "5", "18", "21"],
                  ["7", "8", "11", "12", "15"],
                ],
              },
            },
            {
              title: "数值验证与吞吐实验分开做",
              paragraphs: [
                "教学实现故意用简明的阻塞 send/recv 与整段前后分离的 GPipe 风格顺序，便于追查激活与梯度是否属于相同微批。全部梯度累加后才统一更新，stage 1 拼起的 logits 与全模型逐行对照，两端各自拥有的参数与参考更新对照。这个短程序的时间不代表优化后流水调度的吞吐。",
                "若把反向接收顺序误改成正序，微批形状相同的两段会悄悄串梯度，尾批不同形状甚至会触发消息不匹配。调试时给每条边记录迭代号、微批号、方向、shape、rank。检验顺序后再考虑非阻塞重叠。",
              ],
            },
          ],
          summary:
            "TP 改变单层乘法的所有权，PP 切断层间边并显式送回激活梯度。它们仍可能保留重复的优化器状态，下一章继续拆开这笔内存。",
          exercise: {
            question: "P=4、M=8 的理想对称 fill-drain 中，各阶段槽位合计空多少？",
            answer:
              "4×22−4×16=24 个阶段槽，空泡比例 24/88=3/11。时间槽和跨阶段加总的阶段槽要分开。",
          },
          task: "运行两进程 pipeline，用纸写下第二个微批前向/反向的发送方、形状和有效分母，然后用 4 阶段模拟器检查手排表。",
          lessons: ["pipeline", "interleaved-pipeline", "activation-checkpointing"],
          sources: [
            doc("GPipe · Microbatch Pipeline", "https://arxiv.org/abs/1811.06965"),
            torchDist,
          ],
          links: [
            lab("改变流水阶段与微批数量", "pipeline"),
            lab("交错调度", "interleaved-1f1b"),
            projectB,
          ],
        },
      ],
    },
    {
      title: "状态寿命、工业实现与并行组合",
      chapters: [
        {
          id: "state-shards",
          title: "跟踪一个参数从持久分片到完整计算缓冲",
          lead: "数据副本之间很少需要永远保留相同的一切。把参数、梯度和动量分开记账，再问每一份数据究竟在哪个时刻必须完整。",
          concepts: ["ZeRO stages", "FSDP", "All-Gather", "Reduce-Scatter", "预取"],
          sections: [
            {
              title: "从优化器开始消除冗余",
              paragraphs: [
                "假设有 8 个 FP32 参数，使用与参数同 dtype 的 SGD 动量，不另设主权重。忽略其他开销，每个完整副本各存权重 32 B、梯度 32 B、动量 32 B。两个数据副本若只按参数坐标分担动量，每端长期持有的动量可变为 16 B；进一步分担梯度只为本端坐标保留归约结果；再分担权重，则前向用矩阵时需要临时取得完整可计算视图。",
                "这三步分别对应 ZeRO 的优化器状态、再加梯度、再加参数的逐级分片思想。FP16 与 AdamW 的具体账本须另列 dtype、是否有 FP32 主权重及一阶二阶矩。不能将示例的三个 32 B 直接乘进真实模型；激活、通信桶、allocator 保留空间和临时工作区还未列入。",
              ],
            },
            {
              title: "还原矩阵，再把属于自己的梯度取回",
              paragraphs: [
                "Project B 的单块框架有 856 个参数。两个 rank 各持 428 个 FP32 权重和对应动量，初始化后删除实际完整模板，另保留 meta 设备上的形状骨架。每次 all_gather_into_tensor 拼出完整平坦向量，再根据参数名、元素数和 shape 建成视图交给 functional_call。各自样本回传的完整梯度以相同参数顺序展平，reduce_scatter_tensor(SUM) 同时相加并将每端 428 个结果交还所有者。",
                "本实现以全模型为一个分组，在本轮反向之后释放完整计算缓冲。生产实现常按层或一组层进行多次 gather 和 reshard。工程为了逐元素验算，还在每进程持有一个独立完整模型充当裁判。后者和脚本启动时的工作区会增加真实进程内存，不能据此宣称实测每卡内存正好减半。",
              ],
              table: {
                headings: ["区间", "每个 rank 的持久状态", "附加临时量（教学实现）"],
                rows: [
                  ["更新前", "W 分片、动量分片", "无完整计算权重"],
                  ["权重收集后", "同上", "完整 W、前向激活"],
                  ["反向后", "同上", "完整梯度及临时梯度向量"],
                  ["规约分片后", "更新本地 W 和动量", "可释放完整缓冲"],
                ],
              },
            },
            {
              title: "在通信等待和峰值之间作选择",
              paragraphs: [
                "若常驻 32 MiB、激活与工作区合计 20 MiB，两个互不重叠的额外完整参数缓冲为 24、40 MiB，串行情况下峰值是 92 MiB。若让后一组的 gather 在前一组释放前就分配完成，两者重叠时总量上升到 116 MiB。预取能隐藏多少等待，依赖下组参数就绪与当前计算结束的相对时刻。",
                "预算仅有 100 MiB 时，当前预取窗口在这个模型下不可行。真实实现可能复用缓冲、限速或主动保留小参数。看 trace 中的内存生命周期与等待区间，先检验模型假设，再移动分组边界；选择更大的分组也会减少调用次数并增大每次 gather 的体积。",
              ],
            },
          ],
          summary:
            "分片省下长驻冗余，同时引入参数重建和后向规约。现在带着所有权表去读 DeepSpeed，区分机制承诺与某个软件版本的具体分支。",
          exercise: {
            question:
              "7 个参数、3 个 rank 等长块分片，每端需多少坐标，填充槽参与更新吗？",
            answer:
              "每端 ceil(7/3)=3，共 2 个填充槽。可用零作为规约填充并裁掉它们，不能把填充算作模型训练参数。",
          },
          task: "运行 shard，在断点写出 rank 1 某个权重的位置、其梯度位置与动量位置。把分片数改成 3，再检查末尾填充。",
          lessons: [
            "zero-fsdp",
            "zero-offload",
            "optimizer-state",
            "activation-checkpointing",
          ],
          sources: [
            zeroPaper,
            doc(
              "PyTorch 2.9 · fully_shard",
              "https://docs.pytorch.org/docs/2.9/distributed.fsdp.fully_shard.html",
            ),
          ],
          links: [lab("按阶段检查 FSDP 生命周期", "fsdp-step"), projectB],
        },
        {
          id: "zero-source",
          title: "逐层阅读并修改 DeepSpeed ZeRO-3",
          lead: "上一章把整个模型作为一个分组，极易核验。工业框架要在模块执行前后查明哪些参数已到位、哪些还在传输、哪些可以释放。沿一次真实调用链追这三种状态。",
          concepts: [
            "DeepSpeedEngine",
            "ZeRO 参数协调器",
            "INFLIGHT",
            "分片梯度",
            "插桩",
          ],
          sections: [
            {
              title: "画出初始化交给了谁",
              paragraphs: [
                "取 DeepSpeed v0.16.4 的固定提交 e2dc3ee。沿 deepspeed/__init__.py 的 initialize 读入用户模型、配置与优化器；常规非 PipelineModule 分支建立 DeepSpeedEngine。runtime/engine.py 的 _configure_zero_optimizer 依 stage 选择优化器包装，stage3.py 管分片优化器、梯度与更新。parameter_offload.py 将参数生命周期挂接在 PyTorch 模块钩子上，partitioned_param_coordinator.py 管单个模块所需参数的 fetch、在途任务和 release。",
                "先在纸上给一个 [4,2] 参数画出全局 8 个元素，两数据 rank 各持本地 4 个分片元素。源码里总元素数、分片长度、参数身份 ds_id 和模块 ds_id 是不同的量。flatten 后的字节顺序如何还原要查实际参数布局，不能用模块编号猜坐标。这里跟普通稠密参数、无 CPU/NVMe offload 的 ZeRO-3 路径；其他 stage、有叶模块设置或 offload 时分支不同。",
              ],
            },
            {
              title: "前向和反向各走一遍钩子",
              paragraphs: [
                "用户调用 engine(inputs)，engine.forward 最终调用模块。pre_sub_module_forward_function 转入 fetch_sub_module(forward=True)。协调器列出本次所需参数，找出 NOT_AVAILABLE 且尚需抓取的分片；发出本模块所需的 all-gather，维护 in-flight 句柄，并在当前模块真正使用参数前满足等待条件。已有可用缓冲可以省去这次 fetch；预取能否触发还受 trace 与容量预算等约束。",
                "完整权重到位后，线性层仍由正常的 PyTorch 运算下发具体后端 GEMM。名称为 DeepSpeedEngine 不等于所有算子必然进入一种 fused kernel。模块调用后 post_sub_module_forward_function 请求 release。反向有自己的 pre/post 钩子，必要时用 forward=False 重新取得参数。共享参数、持久参数和其他活跃模块可能仍需要它，release 的调用不保证立刻释放全部字节。",
              ],
              table: {
                headings: ["本次调用场景", "要观察的字段", "能得出的结论"],
                rows: [
                  [
                    "首次用缺失参数",
                    "ds_status，partition_numel",
                    "需要抓取多少本地分片元素",
                  ],
                  [
                    "已有在途请求",
                    "inflight registry，等待分支",
                    "消费者需满足完成依赖",
                  ],
                  [
                    "模块结束",
                    "ds_active_sub_modules，持久化条件",
                    "是否仍有模块保留需求",
                  ],
                  ["反向需要完整参数", "forward=False", "同一参数可能按需再次抓取"],
                ],
              },
            },
            {
              title: "从一个梯度走到一次本地更新",
              paragraphs: [
                "读取 stage3.py 中 __reduce_and_partition_ipg_grads。它根据配置与梯度桶条件选择分支。在这里研究开启 reduce_scatter 的相应稠密路径，__avg_scatter_grads 对同一组参数取完整局部梯度，并调用 reduce_scatter_coalesced，将归约结果交给所有者。其他配置可能使用连续缓冲与 all_reduce，不能把一个函数名推广成每次执行路径。两端参数顺序与归约尺度决定这些分片是否真属于同一坐标。",
                "随后 step 按子组准备优化器输入，_optimizer_step 调底层 optimizer.step，再把更新结果写回分片。某些优化器/设备组合可能使用优化 kernel；Adam、CPUAdam 和 SGD 的状态数与路径并不相同。作业要确认 kernel 名和通信区间，需要有真实设备、实际配置与 profiler 时间线。这里只对固定源码做静态跟读，Project B 的运行记录对应独立的教学框架。",
              ],
            },
            {
              title: "实际修改一个观测点",
              paragraphs: [
                "项目目录的 zero-fetch.patch 给 fetch_numel 计算后加一个 DEBUG 记录，只由 rank 0 输出模块编号、前后向方向和当前缺失参数的本地分片元素数。它不改变参数集合、不插入 collective，也不对设备做额外同步。若两个 rank 各持长度 4 的本地分片，且这个模块只有该参数、初始完全缺失，日志期望为 4，而非完整参数的 8 或 32 字节。",
                "将补丁复制到同版本 DeepSpeed 检出目录；先核对提交，再执行 git apply --check、git apply 和 Python 语法检查。安装对应运行依赖后，在两 rank 的 ZeRO-3 作业开启 DeepSpeed logger DEBUG，对比开启与关闭预取时同一模块的记录，另做无日志吞吐对照。本站已在该提交的原文件实际应用补丁并通过语法检查，尚未运行修改后的 DeepSpeed 作业。",
              ],
              code: {
                language: "bash",
                source:
                  "git rev-parse HEAD\n# e2dc3eeb1923073e32739596a4fd051417d4ff92\ngit apply --check zero-fetch.patch && git apply zero-fetch.patch\npython -m py_compile deepspeed/runtime/zero/partitioned_param_coordinator.py",
              },
            },
          ],
          summary:
            "从固定提交找到初始化、前后向钩子、通信分支和更新位置，也能指出日志中数字的量纲。下一章把不同并行组拼起来，用状态与流量账本检查一个完整配置。",
          exercise: {
            question: "插桩报告某模块 fetch_numel=0，可否断定它的 GEMM 不会等待通信？",
            answer:
              "不能。参数可能已经在途，还需等待已有句柄；也可能已完整可用。要结合 registry、参数状态、流与等待区间判断。",
          },
          task: "只看 patch 写下它能回答的一个问题和不能回答的一个性能问题。到固定源码找到 pre_backward 中传入 forward=False 的调用。",
          lessons: ["zero-offload", "zero-fsdp", "parallel-strategies"],
          sources: [
            ds("入口 · initialize", "__init__.py", 69),
            ds("引擎 · _configure_zero_optimizer", "runtime/engine.py", 1615),
            ds("模块前后向钩子", "runtime/zero/parameter_offload.py", 457),
            ds(
              "参数协调器 · fetch_sub_module",
              "runtime/zero/partitioned_param_coordinator.py",
              285,
            ),
            ds("梯度分桶与分片", "runtime/zero/stage3.py", 1294),
            ds("底层优化器更新", "runtime/zero/stage3.py", 972),
            zeroPaper,
          ],
          links: [
            projectB,
            doc(
              "下载该提交的最小日志补丁",
              "/infra-projects/training/zero-fetch.patch",
            ),
          ],
        },
        {
          id: "mesh-and-recovery",
          title: "组合并行、定位瓶颈并恢复下一步",
          lead: "一个策略的局部数值正确后，还要辨清多个并行维上谁拥有同一参数。先从四个进程的可运行网格开始，再为更大规模的实验设计反证。",
          concepts: ["DP×TP", "关键路径", "全局梯度范数", "检查点", "实验对照"],
          sections: [
            {
              title: "每个维度只回答一个问题",
              paragraphs: [
                "将 rank 排为 [[0,1],[2,3]]。0 和 1 的样本完全一样，但分别拥有 Q/K/V 和 MLP 的不同通道；2 和 3 处理另一批。张量组 [0,1]、[2,3] 在每层合成部分和。数据组 [0,2]、[1,3] 在反向后合成同参数坐标的梯度。两个组都用 SUM 时，第一种归约求层输出，第二种归约求样本贡献。一个归约再乘或除以哪个组大小，必须从目的推导。",
                "以词嵌入为例，它在本项目 TP 维度复制。经过输入 Copy 的反向后各 TP lane 都已获得完整的相应输入梯度；求全局梯度范数时若再把两份相同梯度的平方和都加上，会把复制参数重复计算。TP 分片权重则需把互不重叠坐标的平方和相加。这类错误可以通过每个参数的名字、形状、所有者和复制组建一张表检测。",
              ],
              table: {
                headings: ["状态", "同样本的两个 lane", "不同数据行的同 lane"],
                rows: [
                  ["输入 token", "相同", "不同"],
                  ["Q 投影权重", "不同输出通道", "同一通道副本"],
                  ["最终 logits", "完整且相同", "对应不同样本"],
                  ["分片权重梯度", "不同坐标", "SUM 得全局目标"],
                ],
              },
            },
            {
              title: "给优化主张找一个能推翻它的实验",
              paragraphs: [
                "固定全局 token 数、模型、目标和 dtype。如果一个优化将通信变短 1 ms，且这 1 ms 原来全部藏在计算下面，那么整步可能几乎不变。先用 profiler 看最后一个梯度就绪、最后一次通信完成、优化器开始和下一批前向的时刻，再决定是启动开销、单组链路还是负载不均衡在限制完成时间。",
                "在 Project B 用 --trace-dir 写独立的各 rank 时间线，先核对每个工作进程接受的形状、调用顺序与 profile 标签。主机时钟跨机器未必同步；若需合并时间线，要明确时钟对齐方法。吞吐的分子可用实际有效 token 数，分母取所有参与者共同完成的训练窗口。剔除参考模型与 profiler 的开销后多轮采样，报告各次作业与分位数。",
              ],
            },
            {
              title: "恢复的验收是下一次更新",
              paragraphs: [
                "在相同更新边界保存参数分片、优化器状态、组布局、随机数生成器与数据游标。将完整不中断作业作为 A，对 B 执行保存、退出、恢复、再前进一步。先对齐下一批样本标识，再核对输出、梯度与更新后的每个拥有者分片。两份 checkpoint 的文件大小相同无法验证不同分片是否写到了正确坐标。",
                "Project B 的 mesh 验证了同一步中的组语义与两轮持久动量；完整崩溃恢复、跨拓扑重分片和长时间性能实验是后续可以独立开展的任务。已有的故障恢复专题提供最小事务与损坏检测案例。把恢复失败前的第一个不变量写成测试，能避免只凭某一次 loss 看起来正常就判定新实现通过。",
              ],
            },
          ],
          summary:
            "完整训练系统的推理单位是一轮更新。先固定更新的数学目标，再沿每个 rank 说明状态归属、通信语义、活跃区间与故障边界。",
          exercise: {
            question:
              "DP=2、TP=2、某一复制标量在 TP 维的两个副本都为梯度 3，另有两个互不重叠梯度分片 [4] 和 [12]。全局 L2 范数是多少？",
            answer:
              "真实坐标各取一次，sqrt(3²+4²+12²)=13。重复计复制标量会得到 sqrt(178)。这里的梯度已完成 DP 同步。",
          },
          task: "实际运行四进程 mesh，保存 trace。将数据组错换成 tensor 组，观察同名参数检查在哪里破坏，再恢复组并写出一个能推翻吞吐假设的对照。",
          lessons: [
            "parallel-folding",
            "global-grad-norm",
            "packed-resume",
            "checkpoints",
            "auto-parallel",
            "scaling-experiment",
            "experiment-design",
            "measurement-contracts",
          ],
          sources: [
            torchDist,
            doc("Megatron-LM · 大规模多维策略", "https://arxiv.org/abs/2104.04473"),
          ],
          links: [
            lab("对照各 rank 的所有权", "device-mesh"),
            doc("系统研究问题与证据", "/infra/research/#questions"),
            projectB,
          ],
        },
      ],
    },
  ],
};
