import type { Book } from "./types.ts";
import { doc, lab, ncclGuide, projectB, ringTrail, torchDist } from "./dist-sources.ts";

const nccl = (title: string, path: string) =>
  doc(title, "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/" + path);
export const networkBook: Book = {
  id: "network",
  title: "高性能网络与 NCCL 集合通信",
  domain: "互联与并行运行时",
  project: "training",
  intro:
    "从两个互相看不到地址空间的 Python 进程出发，把发送、完成、规约与拓扑连成一件事。你将独立执行四人环，检查每轮到底是哪一段数据经过哪条边，然后把同一份账本带到固定版 NCCL 主机端与设备端源码。",
  outcome:
    "能解释一个通信调用何时可以读写缓冲，完成可通过独立对照的 Ring All-Reduce，并从拓扑、数据量与就绪时间提出性能假设。",
  parts: [
    {
      title: "端点、传输与逻辑操作",
      chapters: [
        {
          id: "ranks-and-links",
          title: "先建立两个可以互相找到的端点",
          lead: "一个 Python 进程中的两个变量可以共享同一块存储，另一台机器上的同名变量却不会看见它。要让训练程序跨过这道边界，先建立成员身份和交换约定。",
          concepts: ["rank", "world size", "rendezvous", "communicator", "进程组"],
          sections: [
            {
              title: "同一组里的号码有何用",
              paragraphs: [
                "rank 是通信组内的进程编号，world size 是该组成员数。若用四个进程做两对独立计算，组 A=[0,2]、B=[1,3]，全局 rank 2 在 A 内的编号是 1。LOCAL_RANK 只给出启动器分配的本地进程序号，需要按启动约定绑定设备。一个进程持有一个 GPU 是常见布局；CPU/Gloo 的四个进程同样可以有四个 rank。",
                "单机 torchrun 为几个独立解释器设置 RANK、WORLD_SIZE 等信息。进程通过约定好的 rendezvous 找到对端、建立后端通信组；之后 All-Reduce 的数据由后端传输。用于相互发现的地址不能直接当作每字节张量都经过的中转站。Project B 的 --master-addr=127.0.0.1 明确限定本机，多机运行时每个节点需要能够到达同一 rendezvous 端点。",
              ],
            },
            {
              title: "建组顺序也是协议的一部分",
              paragraphs: [
                "将四个进程排成表，行为数据副本，列为张量分片。先按行建 [0,1]、[2,3]，再按列建 [0,2]、[1,3]；让所有进程按同一序列参与 new_group 的创建。前两组内的 rank 看到同一批输入，后两组持有同一分片的不同副本。错误地把列当成行聚合，形状可以完全匹配，数值却属于不同参数。",
                "观察 Project B 中 mesh_groups。它返回本进程所在的两种组和数据副本编号。写日志时一并记录全局 rank、组成员、局部 rank、操作序号、shape、dtype。只有 rank 号而没有组，难以区分相同标签的两次归约。",
              ],
              table: {
                headings: ["进程", "同一份输入的伙伴", "同一份分片的副本"],
                rows: [
                  ["0", "1", "2"],
                  ["1", "0", "3"],
                  ["2", "3", "0"],
                  ["3", "2", "1"],
                ],
              },
            },
            {
              title: "先得到不会误判的连通测试",
              paragraphs: [
                "让 rank r 填入值 r+1。对于三位成员，SUM 后每个输出都应等于 6。接着用不同坐标放不同值，检出顺序被悄悄调换的问题。显存可见仅说明进程能看见设备；两端 collective 都正确才说明所选的数据路径在这个小输入上可用。",
                "若某个进程先因形状错误退出，其他进程常在后续 collective 等待。诊断顺序是找每个 rank 最早的异常，比较最后一个一致完成的操作，缩小到紧接着的一次。不要仅根据最后报超时的进程断定根因。",
              ],
            },
          ],
          summary:
            "通信组界定参与者与编号。还必须规定传什么、沿什么路径，以及读者什么时候可以安全使用结果。",
          exercise: {
            question: "在 [1,3] 上对每个 rank 的全局编号求和，会得到 4 还是 1？",
            answer:
              "若输入写的是全局编号 1 和 3，两个输出都为 4；组内编号 0 和 1 只描述成员位置。",
          },
          task: "先在两进程下运行 ring，再用四进程运行 mesh。手列每个 rank 的行组与列组，对照 trainer 的构造顺序。",
          lessons: [
            "process-groups",
            "backend-check",
            "cluster-triage",
            "parallel-folding",
          ],
          sources: [torchDist],
          links: [lab("修改并行网格，观察进程组", "device-mesh"), projectB],
        },
        {
          id: "data-path",
          title: "沿一段缓冲区走过 PCIe 和 RDMA",
          lead: "知道对方是谁，并不等于可以解引用对方的指针。现在跟随一段 16 KiB 的训练数据，分清内存、传输引擎和完成通知各自负责什么。",
          concepts: [
            "PCIe",
            "DMA",
            "memory region",
            "queue pair",
            "完成队列",
            "GPUDirect RDMA",
          ],
          sections: [
            {
              title: "从 CPU 搬运到设备发起搬运",
              paragraphs: [
                "在同一进程复制数组时，程序会从源地址读、向目的地址写。在跨节点路径中，GPU 显存、主机内存、网卡和另一节点各自有地址与访问权限。可以把显存复制到锁页主存，由网卡发送，在对端主存接收后再复制回显存。这样的中转带来额外的数据移动和依赖。若设备、驱动和 PCIe 拓扑支持 GPUDirect RDMA，网卡可以对已映射的 GPU 缓冲执行 DMA；控制面与完成判断仍然需要软件。",
                "直接内存访问（DMA）让设备按描述符读写已授权内存。远程直接内存访问（RDMA）把这种机制延伸到联网的两端。登记内存区域会建立可访问范围和相关键值；本地地址并不自动成为对端可用的远程地址。RDMA write 等单边操作需要远端给出有效地址、长度约束和远程键。普通 send/receive 使用匹配的接收缓冲，两者的协议不能混写。",
              ],
            },
            {
              title: "把一次操作拆成可观察的状态",
              paragraphs: [
                "在可靠连接的 send/receive 例子中，每端有一个队列对（QP），包括发送队列与接收队列。接收方先把指向可写缓冲的接收请求投递到本端接收队列，发送方把指向源缓冲的发送请求投递到本端发送队列。网卡异步执行，完成队列（CQ）交付所请求的工作完成记录。遇到错误还需要检查完成状态。提交调用成功、发送缓冲可复用、对端 CPU 已处理以及对端 GPU 工作可见，是不同的观察点。",
                "举一个容易出错的安排：GPU 核心在流 A 里刚开始写梯度，主机同时允许 NIC 读这段显存。NIC 能到达地址，不能证明写入已经完成。必须依照具体通信库和平台的同步与可见性契约，建立生产者完成、传输和消费者读取之间的顺序。通过同一流调用 NCCL 与自己直接拼接 verbs 和 CUDA，责任边界不同。",
              ],
              table: {
                headings: ["问题", "应记录的证据"],
                rows: [
                  ["缓冲在哪里？", "设备/NUMA 节点、注册与长度"],
                  ["谁向谁搬？", "GPU、NIC、链路和方向"],
                  ["谁可以复用？", "相应队列的 completion 或库的完成语义"],
                  ["消费者能否读？", "流、事件、内存可见性及对端协议"],
                ],
              },
            },
            {
              title: "先算下界，再查路径",
              paragraphs: [
                "假设两张 GPU 各要从同一出口发送 16 KiB，出口的可用单向带宽为 8 GiB/s，且不计协议和启动。共享出口至少承载 32 KiB，对应 3.815 µs。即使上游各自带宽翻倍，这个下界不变。若出站流量实际走两张独立网卡，假设已经变化，不能直接复用这个数字。",
                "用 nvidia-smi topo -m 获取相对拓扑，用后端日志确认实际通信通道，再做同机、跨机、单对和并发对照。拓扑标签不能单独证明启用了 GPUDirect RDMA。本站双 TITAN Xp 记录仅说明该同机 PCIe 路径的数值与时间，跨节点 RDMA 在本项目中属于待测配置。",
              ],
            },
          ],
          summary:
            "路径描述的是字节怎么到达，collective 描述的是参与者应得到什么。下一章先不假设使用任何特定网络。",
          exercise: {
            question:
              "两张卡各以 8 GiB/s 标称速度共用同一条 8 GiB/s 上行链路，同时各发 8 MiB，合计下界是多少？",
            answer:
              "同向累计 16 MiB，至少 16 MiB ÷ 8 GiB/s = 1.953125 ms。独立双向流量需要另按链路方向计算。",
          },
          task: "分别画出经主存中转与直接 GPU 缓冲 DMA 的数据路线，给每一条箭头标上谁发起与谁观察完成。",
          lessons: ["rdma-path", "backend-check", "cluster-triage"],
          sources: [
            doc(
              "NVIDIA · GPUDirect RDMA 同步与拓扑",
              "https://docs.nvidia.com/cuda/gpudirect-rdma/",
            ),
            doc(
              "rdma-core · ibv_post_send 的本地与远程字段",
              "https://github.com/linux-rdma/rdma-core/blob/master/libibverbs/man/ibv_post_send.3",
            ),
          ],
          links: [lab("多个 rank 共用出口", "rail-congestion")],
        },
        {
          id: "collective-contract",
          title: "用输入和输出定义集合通信",
          lead: "同一条链路既能送专家输入，也能传梯度。先画输出应该放在哪里，再决定用 SUM、拼接还是重排。",
          concepts: [
            "All-Reduce",
            "All-Gather",
            "Reduce-Scatter",
            "All-to-All",
            "伴随算子",
          ],
          sections: [
            {
              title: "写出两个端点的期望值",
              paragraphs: [
                "令 rank 0 提供 [1,2]，rank 1 提供 [10,20]。All-Reduce(SUM) 在两端都得到 [11,22]。若按第一个维度切成两个等长分片，Reduce-Scatter(SUM) 让 rank 0 得 [11]、rank 1 得 [22]；再对两个分片 All-Gather 才恢复每端相同的完整结果。All-Gather 原始输入会得到 [1,2,10,20]，其中没有发生加法。",
                "All-to-All 则按源到目的的对应关系移动片段。例如源 0 按目标切成 [a] 与 [b,c]，源 1 切成 [] 与 [d]，目的 0 收到 [a]，目的 1 按源顺序得到 [b,c,d]。输入行数和输出行数可不同，接口必须支持变长 splits 且所有端点的发送数与对应接收数相等。固定大小的 NCCL AlltoAll 示例不能直接承载这种不均匀形状。",
              ],
            },
            {
              title: "形状相同，张量身份仍可能错",
              paragraphs: [
                "设模型有 a、b 两个同形参数，两个 rank 必须都先归约 a 再归约 b。若顺序交叉，数值可能变成 a₀+b₁ 和 b₀+a₁，通信库的大小与 dtype 检查仍能通过。应为测试输入编码 rank 与元素编号，并检验每个坐标，不能仅比较数组元素和。",
                "应用到反向：两个 rank 分别拥有 x₀、x₁，All-Gather 后各自的损失给 [x₀,x₁] 的梯度分别是 [1,2] 和 [4,8]。全局目标取两个损失和时，每个输入所有者应拿到 5 和 10，这正是 SUM Reduce-Scatter。若某处提前除以组大小，要把这个系数带入导数。",
              ],
              formula: "〈AllGather(x),g〉 = 〈x,ReduceScatter_SUM(g)〉",
            },
            {
              title: "把语义交给领域模型",
              paragraphs: [
                "数据并行需要对同一参数坐标处的贡献求和。张量并行的行分片线性层需要将多个局部乘积相加。专家并行通常需要依据非均匀的目标 rank 列表重排输入。三者数据量有时一样，通信合同和负载均衡难点却不同。网络算法的选择位于这些声明的下一层。",
                "预测实验时先求各 rank 的输入输出长度，再画逻辑箭头。统计跨进程箭头的元素数，最后按 dtype 换算字节。是否跨越 PCIe 或跨节点要结合实际 rank 映射，不能对逻辑箭头全部乘上网络延迟。",
              ],
            },
          ],
          summary:
            "先验证集合通信的输入输出合同，才有资格用另一套算法改变实现。下一章在四个进程上亲手完成同一个 SUM。",
          exercise: {
            question:
              "两端输入 [1,10]、[2,20] 时，Reduce-Scatter 后用 All-Gather 可否得到原输入拼接？",
            answer:
              "会得到 [3,30]，原输入各端的贡献已在 SUM 中合并，无法从结果唯一恢复。",
          },
          task: "在 Reduce-Scatter 与 All-Gather 模拟器中给每个源填写不同坐标，逐轮核对逻辑结果。再构造一个发送到空对端的反例。",
          lessons: ["collectives", "sequence-context-parallel", "moe-routing"],
          sources: [ncclGuide, torchDist],
          links: [
            lab("按块归约和分发", "reduce-scatter"),
            lab("交换目的分片", "all-to-all"),
          ],
        },
      ],
    },
    {
      title: "手写一条环，到工业库中验证假设",
      chapters: [
        {
          id: "ring-algorithm",
          title: "四进程 Ring All-Reduce 的六次交换",
          lead: "一个 rank 先收齐所有人的数组再广播也能算对，但集中端点会成为热点。把结果按坐标分块，每个 rank 最终负责一块，就可以让所有边同时工作。",
          concepts: ["环形规约", "点对点消息", "块所有权", "padding", "启动成本"],
          sections: [
            {
              title: "给每条边和每个坐标编号",
              paragraphs: [
                "四个 rank 排成 0→1→2→3→0，rank r 的四个输入为 [10r,10r+1,10r+2,10r+3]。目标逐坐标是 [60,64,68,72]。每一轮同时向右发一个块、从左收一个不同块，并把收到的贡献加到本地同坐标。rank 0 起始是 [0,1,2,3]；第一轮发 c0、收 rank 3 的 c3=33，因此 c3 变成 36。",
                "下一轮发已经累加的 c3，从左收到 c2=54（32+22），本地 c2 变为 56。第三轮从左收到 c1=63（31+21+11），与本地 1 相加得到 64。此时 rank 0 只有 c1 完整。每个 rank r 同理拥有 c((r+1) mod 4)。现在错误地对每个块都继续做加法就会让部分贡献重复。",
              ],
              table: {
                headings: ["全局轮次", "rank 0 发送", "rank 0 接收", "执行后新变化"],
                rows: [
                  ["1", "c0=0", "c3=33", "c3=36"],
                  ["2", "c3=36", "c2=54", "c2=56"],
                  ["3", "c2=56", "c1=63", "c1=64（完整）"],
                  ["4", "c1=64", "c0=60", "覆盖 c0"],
                  ["5", "c0=60", "c3=72", "覆盖 c3"],
                  ["6", "c3=72", "c2=68", "覆盖 c2"],
                ],
              },
            },
            {
              title: "同一份代码也要能处理三人和尾块",
              paragraphs: [
                "令 P 表示进程数，第一阶段 step 从 0 到 P−2，本端发送 (r−step) mod P、接收 (r−step−1) mod P。第二阶段的初始块变成 (r+1) mod P，索引整体前移一位，收到的是完整值，应覆盖。ring.py 把 send 和 recv 当成一组异步请求再等待两者完成，避免四端都阻塞在同步 send。",
                "输入长度 5、P=3 时，给 3 个块各分 2 个槽，末槽填 SUM 的单位元 0，返回时裁掉它。输入为空且各 rank 已约定同样长度时可直接返回空结果。若某一个 rank 自行因长度为零跳过，而其他人仍进通信，操作序列就不一致了。教学实现为便于追踪而复制与填充缓冲。",
              ],
            },
            {
              title: "数清每个端点发了多少",
              paragraphs: [
                "给每个 rank S 字节数据，整除时每轮发送 S/P，一共 2(P−1) 轮。每端发送 2(P−1)S/P，同样数量的接收可与发送并行。若 S=16 KiB、P=4，每端发送 24 KiB。全网将所有端点的发送相加是 96 KiB；同时再加所有接收会把相同的传输重复计一遍。",
                "等宽单环的简化时间可写成每轮启动 α 加上块传输时间；GPU、网络和规约吞吐都可能限制有效 B。NCCL 可以分 channel、流水分块并选择不同协议或树，因此这个手写 Gloo 程序适于验证机制，不能代替 NCCL 的性能基线。",
              ],
              formula: "T ≈ 2(P−1)α + 2(P−1)S/(P·B)",
            },
          ],
          summary:
            "环的两个阶段分别产生独占的完整分片和所有端点的副本。把这个坐标不变量带进下一章，就不会把源码里的每次 send 都读成一轮完整 All-Reduce。",
          exercise: {
            question:
              "P=3、每端 5 个 FP32 元素，按本工程 padding，每端实际发出多少有效载荷字节？",
            answer:
              "每块 2 个 FP32，共 4 轮，每端通信缓冲实际发出 32 字节，含填充。原始逻辑输入只有 20 字节。此数未含协议头。",
          },
          task: "运行三进程 ring 的 5 种长度验证。把第二阶段首块从 r+1 改成 r 重跑，找到第一个错误输出，并用表解释。",
          lessons: ["collectives", "collective-cost", "nccl-source"],
          sources: [
            ncclGuide,
            doc(
              "NVIDIA nccl-tests · 性能指标的分子",
              "https://github.com/NVIDIA/nccl-tests/blob/master/doc/PERFORMANCE.md",
            ),
          ],
          links: [lab("亲自播放环的两阶段", "ring"), projectB],
        },
        {
          id: "nccl-execution",
          title: "从 NCCL 调用走到 kernel 与实际链路",
          lead: "环形算法告诉我们应该得到哪个和，却还没解释一行 ncclAllReduce 怎样在真实 GPU 上完成。固定一个版本和一条分支，逐层接上主机、设备程序与测量。",
          concepts: [
            "NCCL communicator",
            "channel",
            "Ring/Simple",
            "stream",
            "算法带宽与总线带宽",
          ],
          sections: [
            {
              title: "先限定一次可追踪的调用",
              paragraphs: [
                "选 NCCL v2.22.3-1 的固定提交。初始化时每个 rank 用相同唯一 ID、相同成员数和自己的编号创建 communicator，设备分配与 rank 绑定必须一致。一次 AllReduce 提供输入地址、输出地址、count、数据类型、规约类型、communicator 与 stream。两端各有 8 个 FP32，count 是 8，每个输入数组是 32 B。它没有告诉你是哪条链路、几个 channel 或累计总线字节。",
                "在源码阅读器中先打开 host API 入口，观察参数如何进入 enqueue。然后追到调度与图选择，限定最终选到 Ring 与 Simple 再进入设备分支。真实系统依架构、拓扑、大小、环境和版本选择不同路径，一个可以定位的示例分支并非所有 All-Reduce 的通用调用链。",
              ],
            },
            {
              title: "观察设备端改变的那一个块",
              paragraphs: [
                "继续假设一条 channel、两个 rank、每个输入两块，每块 4 个 FP32。rank 0 一块全是 1，对端同位置全是 10。设备原语从邻端接到不完整的块，在本地加到 11；被标为归约完成的块继续送给邻端，其余位置等另一端返回。NCCL 可以把接收、规约和继续发送组合在同一个原语中。一次函数出现 recv 与 send，不代表它对所有 S 字节额外绕了一整圈。",
                "项目把上游 host 入口、Ring 模板和 Simple 原语放在三个文件层次核对，并为关键行给出输入状态、输出状态及不变量。修改实验可先在主机端记录 count、dtype 和组大小，逐次对照调用者。把 printf 放进 GPU 热路径会改变调度与时间，不能用这种插桩推断无插桩时的性能。",
              ],
            },
            {
              title: "从裸通信返回真实训练",
              paragraphs: [
                "本站实测给两张 TITAN Xp 的每个 rank 固定 1 MiB，总量分别拆成 1、4、16 次 NCCL All-Reduce。运行中位数约 0.111、0.176、0.406 ms。这里各段已就绪，增加启动次数会延长此次裸通信；真实梯度在反向中先后就绪，小桶可能更早开始，从而减少端到端等待。阅读器固定的 NCCL 源码版本与该次实测的 NCCL 2.14.3 分别记录。",
                "复算时先用相同定义的每 rank 逻辑载荷除以时间，得到 algbw。nccl-tests 对 AllReduce 的 busbw 按规定系数 2(P−1)/P 归一化，便于与互连能力作对照。这是基准测试的指标换算，不能替代某个 PCIe 或 NIC 端口硬件计数器。检查吞吐后再画训练依赖关系，判断还剩多少通信在关键路径上。",
              ],
            },
          ],
          summary:
            "一个 API 的语义、NCCL 某分支的实现和某台机器的观测分别需要各自的依据。训练系统教材将使用这些原语改变权重、样本与激活的归属。",
          exercise: {
            question:
              "两端各有 1 MiB 输入，分成 4 次等大 All-Reduce，若总同步耗时 T，逻辑 algbw 的分子应该是什么？",
            answer:
              "固定总工作量时仍为每 rank 的 1 MiB；分成 4 次不会凭空变为 4 MiB。若另算每次指标，应以该次 256 KiB 除以对应时间。",
          },
          task: "先不看源码注释，自行指出哪一行首次得到完整块。再用实验室下载样本重算固定消息大小的中位数，写出一个在整步训练里可能翻转结论的条件。",
          lessons: ["nccl-source", "collective-cost", "communication-tail"],
          sources: [
            nccl("NCCL · 创建 communicator", "usage/communicators.html"),
            doc(
              "NCCL 2.22.3 · 固定版主机入口",
              "https://github.com/NVIDIA/nccl/blob/178b6b759074597777ce13438efb0e0ba625e429/src/collectives.cc",
            ),
            doc(
              "NCCL 2.22.3 · 设备端 AllReduce",
              "https://github.com/NVIDIA/nccl/blob/178b6b759074597777ce13438efb0e0ba625e429/src/device/all_reduce.h",
            ),
          ],
          links: [
            ringTrail,
            doc("固定总量的双卡 NCCL 实测", "/infra/benchmarks/#buckets"),
          ],
        },
      ],
    },
  ],
};
