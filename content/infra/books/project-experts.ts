import type { Project } from "./types.ts";
import { blocksPaper, core, dispatcher, mapping, tutelPaper } from "./moe-refs.ts";

export const expertProject: Project = {
  id: "experts",
  title: "Project C · 从零编写一个可训练的专家并行层",
  goal: "把八个四维输入经可学习 router 分给四个两层 FFN，在两个真实进程上完成前向、反向、辅助损失和参数更新。用同一份路由作分组矩阵乘、通信调度、成本分析与源码修改的基准。",
  setup:
    "把下载的文件放在同一个 experts 目录，在终端进入该目录运行命令。第一关只需 Python 3，余下训练关使用带 torch.distributed/Gloo 的 PyTorch 2.9.0 CPU 与两个本地子进程。可对独立 Python 虚拟环境执行 python -m pip install torch==2.9.0。源码修改关另需 Git 与指定提交的一份独立 checkout。命令中 python 应指向安装依赖的解释器。",
  stages: [
    {
      title: "写一份能被自动检验的流量账本",
      rationale:
        "在任何张量交换前，先学会回答每个进程会收到多少行。你自己的纯 Python 函数可以直接参加四组边界测试。",
      files: ["starter.py", "work_model.py"],
      steps: [
        "在 starter.py 定义学员自己的 summarize(routes, experts, hidden, inner, item_bytes, tile)。routes[src][token] 是该 token 选择的全局专家编号；用编号除以每进程的专家数确定目的地。",
        "累加 matrix[src][dst] 和 expert_rows[expert]；非对角元素总数乘 hidden×item_bytes 得单向远端激活。按本地最高计数计算 padded_bmm_rows，将逐专家行数除以 tile 并向上取整后相加得 grouped_row_tiles。",
        "按 work_model.py 中 fields 的键名返回以上字段及 useful_linear_flops。两次线性层每条分配算 4×hidden×inner 浮点运算。先用默认参考演示，再把自己的文件交给 --grade。",
      ],
      command: "python work_model.py\npython work_model.py --grade starter.py",
      expect:
        "四种布局通过。普通样本的 matrix=[[5,3],[4,4]]，总 224 B 远端特征、18 个填充槽、5 个行 tile、1536 个有效矩阵 FLOP。",
      debug:
        "若得到 512 B，检查是否把对角线本地分配也算成跨进程。若四进程空源用例失败，不要从第一行收包长度推断所有进程的输入长度。",
      extension:
        "构造两组列和相同、远端字节不同的路由。再交换专家归属，解释哪些统计随之改变。",
    },
    {
      title: "从可微路由写到逐 token 参考和批矩阵乘",
      rationale:
        "没有正确的未分片基线，后续通信和性能差异都难以定位。先在一个进程完成完全相同的数学更新。",
      files: ["starter.py", "layers.py", "grouped.py"],
      steps: [
        "先只看 fixture 和 route，用 x[0]=[1,0,0,0] 手工推一遍 xR、top-2 和 softmax。独立编写 reference，显式遍历分支并求加权和。",
        "实现 batch_experts：稳定排序、按专家前缀和求局部槽号、补齐、两次 bmm、中间 SiLU，最后按原分配顺序读回。只有实际分配行应进入损失。",
        "接着在 starter.py 实现 tile_experts。让每位专家的行数独立上取整到 tile，只在各专家最后一个块补齐，按专家权重执行两次 BMM；用 grouped.py 的逐行定义与独立上游导数对照。该参考实现会为各块索引权重，工业内核可直接复用权重地址。",
        "比较普通与极偏斜两种 fixture 的每行输出及输入、路由器、两份专家矩阵的梯度。",
      ],
      command:
        "python layers.py\npython grouped.py\npython grouped.py --grade starter.py",
      expect:
        "普通专家行数 [4,5,4,3]，偏斜为 [8,8,0,0]。末行 PASS local，四类梯度通过双精度对照。15 种分组布局另对照分块前向与三类梯度。",
      debug:
        "若 loss 相同但激活梯度不同，先检查 slot 索引与逆序，再确认专家权重的梯度按专家编号累加。对空专家的合法结果是零梯度。",
      extension: "加入偏置，比较门控权重乘在第二层之前和之后，找一个二者不等价的例子。",
    },
    {
      title: "在两个 Gloo rank 上完成一次稀疏训练更新",
      rationale:
        "把参数所有权改为每个进程只持两位专家，仍保持数学目标不变。学习者先实现分片契约，再对照完整通信和梯度路径。",
      files: ["dispatch.py", "layers.py", "grouped.py", "train.py"],
      steps: [
        "给两个 rank 列出发送矩阵的行和接收矩阵的列。在 make_plan 中交换计数，再打包输入及本地专家号。",
        "实现 AllToAll.forward 和 backward：前向按 send 分段并按 recv 分配输出；反向交换这两个列表。restore 撤销按目的地的排序并合并门控权重。",
        "本地损失只贡献全局分母下的一部分。普通和极偏斜输入都要核对模型输出、主目标加辅助项、dX、dRouter、dW₁、dW₂ 及 SGD 更新。",
      ],
      command:
        "python train.py --schedule serial\npython train.py --schedule both --experts tiled",
      expect:
        "普通样本 loss 约 0.26494768，偏斜约 0.06937749。切换到按专家独立分块的 tiled 后，两个调度仍匹配同一未分片参考。极偏斜的 rank 1 专家收到零行仍成功退出，末行显示 PASS EP=2。",
      debug:
        "如果程序等待不结束，先检查各 rank 上集合操作的顺序和分片之和，再检查空张量是否丢失 autograd 依赖。用同一个 token 的两条不同权重检出重复乘 gate。",
      extension:
        "把 rank 0 与 rank 1 的 token 数改为 3 与 5，同时调整独立参考的切片。以全局有效 token 数归一化，检查 router 梯度。",
    },
    {
      title: "提前提交下一块，验证顺序与性能窗口",
      rationale:
        "用可重复的相同路由判断异步发起是否改变了实际前向窗口。trace 检验代码顺序，禁用 profiler 的配对测量检验耗时。",
      files: [
        "train.py",
        "dispatch.py",
        "layers.py",
        "trace_report.py",
        "observations.json",
      ],
      steps: [
        "在本块两次传输都完成后，先向相同 EP 组发起下一块的异步特征与专家编号通信，再计算本块专家。Work 与输入缓冲至少保留到 wait 完成。",
        "用 --trace-dir 保存两份 CPU 事件序列；读者可在本机的 Chrome trace 查看器打开文件。用 trace_report.py 检验 dispatch-1 发生在 expert-0 之前。",
        "另起一次无 profiler 作业，三对预热之后测九对，交替串行/异步的执行顺序，每轮选 rank 间最大用时。对照公开 JSON 的测量窗口、形状、原始样本与源代码摘要。",
      ],
      command:
        "python train.py --schedule async --trace-dir traces\npython trace_report.py traces --schedule async\npython train.py --benchmark my-run.json",
      expect:
        "两个 rank 的普通与偏斜用例都显示先提交 dispatch-1 再算 expert-0。计时文件各含九个纳秒值；不同环境允许得到不同快慢关系。",
      debug:
        "若 trace 只看到两次调用很接近，还不能推出链路传输与算子并行了多长时间。千万不要在被测区间插入打印或双端 barrier 后再宣称结果代表原始调度。",
      extension:
        "分开改变模型宽度、分块数及每专家负载，分别报告每层与整步耗时。预先列出固定提交开销大于被隐藏通信时会出现的反例。",
    },
    {
      title: "在固定 Megatron 源码上改一行，并跑前反向回归",
      rationale:
        "上游变长通信输出显式依赖当前 CUDA 设备。把设备与输入绑定后，能借助真实 Gloo 进程隔离检验这个函数的设备语义。",
      files: ["input-device.patch", "check_patch.py"],
      steps: [
        "在项目目录下新建独立的 Megatron-LM checkout，核对 HEAD 为 c550cf6c41c31cd3ec72e05c25ea0c979f2b6631。保留 input-device.patch 在 checkout 的父目录。",
        "先执行 git apply --check，再实际应用补丁。check_patch.py 校验修改后源码 SHA-256，只提取该固定上游文件中的 _AllToAll 类，用真实 torch.autograd 和 Gloo 运行两进程单元测试。",
        "按输入 [1,2,3]、[4] 算出各 rank 输出，预言交换后不同位置的上游梯度会返回哪里，再运行断言。",
      ],
      command:
        "git clone --depth 1 --branch core_v0.13.0 https://github.com/NVIDIA/Megatron-LM.git\ngit -C Megatron-LM rev-parse HEAD\ngit -C Megatron-LM apply --check ../input-device.patch\ngit -C Megatron-LM apply ../input-device.patch\npython check_patch.py Megatron-LM/megatron/core/tensor_parallel/mappings.py",
      expect:
        "PASS patched Megatron _AllToAll。得到 rank 0 输出 [1,4] 与梯度 [10,20,30]，rank 1 输出 [2,3] 与梯度 [40]。",
      debug:
        "若 file SHA 不符，先核对提交与换行符，再确认只改了 _AllToAll 的变长输出分配。world_size=1 和等长快路都不会检验所改行。",
      extension:
        "把新设备约定放回真实 GPU 环境，设计同设备 NCCL、错误进程组与完整一层训练三项回归。仅在成功采集后才报告相应验证状态。",
    },
  ],
  files: [
    "starter.py",
    "work_model.py",
    "grouped.py",
    "layers.py",
    "dispatch.py",
    "train.py",
    "trace_report.py",
    "observations.json",
    "input-device.patch",
    "check_patch.py",
  ],
  verification:
    "在 PyTorch 2.9.0、arm64 Darwin、CPU FP64 上运行逐行参考、15 种分块专家布局、普通与偏斜分配、串行与异步的双进程 Gloo、梯度及 SGD 检查，两个 rank 的 trace 顺序通过。随后独立采集九对无 profiler 原始样本。模型和路由为固定教学输入。Megatron 补丁已应用到固定源码，单独运行了变长交换类的前反向。完整 Megatron 训练、Tutel／MegaBlocks 后端、GPU 重叠比例及跨机性能需在各自环境中验证。",
  sources: [
    core(mapping, 420, 461, "待修改的 Megatron autograd 通信边界"),
    core(dispatcher, 602, 630, "Megatron 的 EP 分发调用"),
    tutelPaper,
    blocksPaper,
  ],
};
