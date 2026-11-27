import type { Lesson } from "./types.ts";

export const autoParallel: Lesson[] = [
  {
    id: "auto-parallel",
    module: "08",
    title: "在 48 个并行方案里找到一个可以推翻的预测",
    english: "Automatic Parallelism and UniAP",
    summary:
      "用可穷举的四层网络检查流水线切点、层内布局和显存约束，再沿 UniAP 原论文与固定版本实现追踪这些量如何进入求解。",
    level: "科研",
    minutes: 60,
    prerequisites: ["parallel-strategies", "pipeline", "experiment-design"],
    goals: [
      "区分硬件测量、代价模型预测与求解器对候选集的最优性",
      "手算一个有重排代价的可行计划，并用完整枚举核对",
      "设计能推翻预测排序的实机实验",
    ],
    sections: [
      {
        depth: "L1",
        title: "最便宜的层不一定拼成最便宜的网络",
        paragraphs: [
          "把四张卡分成两个固定的两卡 stage，四层顺序网络的相邻两层之间任选一处切开。每层有两种布局。D 让两个副本各处理半个微批，T 让两卡合作处理同一微批的特征切片。两种布局都消费同一份全局输入；从 D 切到 T 或反向切换时，需要重排张量。一张卡上各层分配的显存也要合起来算。",
          "三个非空连续切点乘四个二选一布局，共 3×2⁴=48 个候选。下表完全由教学用合成输入构造。每格先写单方向服务时间（tick），后写每卡显存预留（单位）；在固定的四个微批下，预留按本 stage 的层相加。真实系统需从实际张量寿命估计峰值。",
        ],
        table: {
          headings: ["层", "布局 D · 时间 / 显存", "布局 T · 时间 / 显存"],
          rows: [
            ["0", "4 / 5", "3 / 3"],
            ["1", "3 / 5", "6 / 2"],
            ["2", "3 / 5", "5 / 2"],
            ["3", "5 / 6", "3 / 3"],
          ],
        },
      },
      {
        depth: "L2",
        title: "先检查约束，然后推演一个可行计划",
        paragraphs: [
          "取 TD|DT，竖线是流水切点。左段的显存是 3+5=8，右段为 5+3=8，均在预算 9 内。相邻布局变换加 1 tick，所以左段时间 3+3+1=7，右段 3+3+1=7。跨段传输占用独立通信站，基本开销为 1；边界是 D→D，无额外重排，因此三站服务时间为 [7,1,7]。",
          "前向阶段，四个微批依次经过计算、传输、计算三个独占站点。第一个需要三站时间之和，随后每隔最慢站的服务时间完成一个。全部前向排空后，反向在相反顺序经过相同的三个站，本例专门假设反向服务时间与前向对称。脚本还用每站的最早释放时刻逐微批推进，独立核对闭式公式。",
          "该计划总时长为 2×(7+1+7+3×7)=72 个模型 tick。穷举后预算内有 15 个候选，此计划唯一最优。统一布局中的最好候选为 TT|TT，结果为 90。这里的 90/72 描述两项模型预测；本实验没有采集 GPU 吞吐。",
        ],
        formula:
          "Tmodel = 2 [ Σᵢ sᵢ + (m−1) maxᵢ sᵢ ]，m=4；每个 stage 的每卡预留总和 ≤ 预算",
      },
      {
        depth: "L2",
        title: "在 UniAP 中查到每个决策变量",
        paragraphs: [
          "UniAP（CVPR 2025）联合考虑层与流水阶段的放置、各层内部并行策略、阶段内重分片、阶段间 P2P 与显存限制。论文将分配变量和策略变量放进约束关系，结合 profiling 和代价模型搜索。实验脚本把拓扑和 stage 数固定、穷举离散变量，刻意缩小搜索空间，便于逐项复算。",
          "源码定位基于本地核对的 UniAP Git 快照 3d9fb67914c3e5196c2b3cf18e733a2163eef17a。uniap/algorithm/integer_programming.py 的 IPAlgForPP._do_fit 在第 221 行进入建模，第 224–226 行约束每层唯一归属与阶段非空，第 234 行约束每层唯一策略，第 313 行施加显存上限。第 326–336 行取各站成本最大值并构造、最小化目标。uniap/cost_model/cost_model.py 定义 MemoryCostModel 与 IntraTimeCostModel。该快照与论文实验使用版本之间的对应关系尚未证实。",
          "核对时，快照 README 中的 UniAP GitHub 地址对匿名访问返回 404。持有该版本的读者可以用下面的 Git 命令逐行查看。公开的源码对读可使用 Alpa 固定提交中的 training_dp，观察另一种搜索器如何从子网格选择、阶段成本与微批数构造候选。",
        ],
        code: {
          language: "shell",
          source:
            "git show 3d9fb67914c3e5196c2b3cf18e733a2163eef17a:uniap/algorithm/integer_programming.py | nl -ba | sed -n '221,245p;300,338p'",
        },
      },
      {
        depth: "L3",
        title: "翻转排序，再上真机检查原因",
        paragraphs: [
          "把布局转换从 1 调到 5 tick，不改显存和层表。TD|DT 的两个计算站都增加 4 tick，变为 [11,1,11]，预测总时长 112。TT|TT 保持 90 并成为首选。一个未经校准的转换项就能翻转最优解。把预算降到 4 时，候选全被排除，也应显式返回无解。",
          "在目标硬件上为每种候选层布局分别采集目标序列长度、微批、dtype、TP 与布局转换的成本，另留完整训练运行做验证。记录搜索输入与求解状态；有时间限制的 MIQP 若只返回可行解，还需看界与最优间隙。理想成本函数即便已精确求到最小值，也可能漏建通信争用或低估显存。",
          "预先固定假设“A 的稳态步时短于 B”。先验证两个实现的有效样本、梯度与一次更新相符。保持全局 token 数、设备、并行组、数据顺序、精度、重算和显存上限不变，在相同分配上轮换 A/B 并独立重复。分别记录模型预测、真实 step 时间分布、峰值 allocated/reserved、通信尾部与 OOM。如果排序反转，优先复查布局转换和最慢 stage；若实测不确定区间跨过零，记录结论未定。更换序列长度后重新 profiling，保留独立验证集。",
        ],
      },
    ],
    mentor:
      "先让每个策略的成本都能还原为具体的张量与进程组。若第一名与第二名只差一次重排，哪条输入测量最值得复查？",
    exercise: {
      question:
        "若预算从 9 放宽到 10，DD|DT 是否可行？还需要修改代价模型才能计算它的预测吗？",
      answer:
        "两段显存分别为 10 与 8，原有服务时间已足够评估。左段 4+3=7，右段 3+3+1=7，传输 1。预测仍为 72 tick，与 TD|DT 并列。若真实运行只有一个方案 OOM，应查显存模型与分配器实际峰值。",
    },
    references: [
      {
        title: "UniAP · CVPR 2025 原论文",
        url: "https://openaccess.thecvf.com/content/CVPR2025/papers/Lin_UniAP_Unifying_Inter-_and_Intra-Layer_Automatic_Parallelism_by_Mixed_Integer_CVPR_2025_paper.pdf",
      },
      {
        title: "Alpa · OSDI 2022 原论文与作者讲解",
        url: "https://www.usenix.org/conference/osdi22/presentation/zheng-lianmin",
      },
      {
        title: "对照源码 · Alpa b8078a9 的 stage_construction.training_dp",
        url: "https://github.com/alpa-projects/alpa/blob/b8078a9f75cb4c90cabb4550ee48c99ef394e209/alpa/pipeline_parallel/stage_construction.py#L311",
      },
    ],
    lab: {
      file: "auto-parallel.py",
      environment: "Python 3.9+，标准库，CPU；固定合成成本与四个微批",
      command:
        "python3 auto-parallel.py\npython3 auto-parallel.py --conversion 5\npython3 auto-parallel.py --memory 10\npython3 auto-parallel.py --memory 4",
      check:
        "遍历完整 48 个候选。默认 15 个可行、最优 72 tick；提高转换成本后最优 90，放宽预算后有两个并列最优，预算 4 时无解。每个可行解都用逐站调度验算。",
      benchmark:
        "CPU 只运行枚举与公式对照。时间单位为合成 tick；GPU 的训练步时、吞吐与内存峰值需另行测量。",
      status: "CPU 穷举与调度对照已运行",
    },
    updated: "2026-11-27",
    version: "1.0",
    quality: { reviewed: true, sources: true, code: true, benchmark: false },
  },
];
