import type { Metadata } from "next";
import { sitePath } from "@/lib/site-path";
import common from "../../resources.module.css";
import styles from "../textbook.module.css";
import { Equation } from "../../equation";
import { Walkthrough } from "./walkthrough";

export const dynamic = "force-static";
export const metadata: Metadata = {
  title: "两进程 MoE 训练步 · MIKU AI Infra Lab",
  description: "沿着真实 Gloo 的变长 all-to-all，核对专家前向、门控梯度和 SGD 更新。",
};
export default function MoeStep() {
  return (
    <main id="main-content" className={common.page}>
      <nav className={common.breadcrumbs} aria-label="课程位置">
        <a href={sitePath("/infra/textbook/")}>训练系统教材</a>
        <span> / </span>
        <span>贯穿案例</span>
      </nav>
      <header className={styles.caseText}>
        <p className={styles.overline}>训练系统教材 · 贯穿案例</p>
        <h1>一轮 MoE 训练，从 token 到梯度</h1>
        <p>
          把 x=[1,2,3]
          分给两个进程，用四个标量专家完成一轮训练。你可以手算中间量，然后让两个真实进程通过
          Gloo 交换张量，与单进程模型逐项比较。
        </p>
      </header>
      <section aria-labelledby="machine-heading" className={common.section}>
        <div className={common.sectionHeading}>
          <h2 id="machine-heading">跟着两张 rank 状态表走一遍</h2>
          <p>
            左列与右列表示两个参数所有者。选择任意阶段，可以看到本阶段每个进程真正持有的数据。
          </p>
        </div>
        <Walkthrough />
      </section>
      <div className={styles.caseText}>
        <h2>从发送方向和接收方向读同一张表</h2>
        <table className={styles.routes}>
          <caption>每格是从源 rank 发给专家所有者的分配行数</caption>
          <thead>
            <tr>
              <th scope="col">源进程</th>
              <th scope="col">去 rank 0</th>
              <th scope="col">去 rank 1</th>
              <th scope="col">产生的行</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">rank 0</th>
              <td>1</td>
              <td>3</td>
              <td>4</td>
            </tr>
            <tr>
              <th scope="row">rank 1</th>
              <td>1</td>
              <td>1</td>
              <td>2</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">收到的行</th>
              <td>2</td>
              <td>4</td>
              <td>6</td>
            </tr>
          </tfoot>
        </table>
        <p>
          横着读，rank 0 准备 4 行。竖着读，rank 0 的专家只计算 2
          行。反向传播时需要沿原来的边送回输入梯度。表中两个对角格是本地路由，只有另外 4
          行跨越进程边界。
        </p>
        <h2>模型和损失如何定义</h2>
        <p>
          专家 e 执行标量线性层 z=wₑx。每个 token
          预先指定两个不同的专家，只对这两个已选分支的 logits 做
          softmax。选择的离散索引固定，两个权重仍由可微分的 logits 产生。这里的 logits
          与 x 是独立叶变量，因此表中的 dX 只来自专家分支。若 logits 由 router(x)
          计算，输入还会收到路由器雅可比转置乘以 dLogits 的贡献。
        </p>
        <pre aria-label="模型和损失公式">
          {
            "gᵢ = softmax(aᵢ)\nyᵢ = Σⱼ gᵢⱼ × wₑ₍ᵢ,ⱼ₎ × xᵢ\nL = (y₀² + y₁² + y₂²) / (2 × 3) = 19.125"
          }
        </pre>
        <p>
          若每个进程把本地两枚或一枚 token
          的损失分别取平均，再将两个均值相加或平均，得到的是另一个目标。脚本先跨组得到全局
          token 数 3，令各 rank 反传自己的损失和除以 3。记录 loss 时再把两部分相加。
        </p>
        <h2>把一个梯度推回到门控 logits</h2>
        <p>
          对 token 0，两条专家输出为 1 和 3，加权输出 y=1.5，输出上游梯度为 0.5。用
          softmax 导数可得 ∂L/∂aⱼ=(∂L/∂y)gⱼ(zⱼ−y)，代入得到两个分量 −0.1875 和
          +0.1875。二者之和为零，符合同时平移两个 logits 不改变归一化权重这一性质。
        </p>
        <Equation
          formula="∂L/∂aⱼ = (∂L/∂y) × gⱼ × (zⱼ − y)"
          math={[
            {
              spoken:
                "损失对第 j 个门控 logit 的导数等于输出的上游梯度乘门控权重，再乘分支输出与加权输出之差。",
              terms: [
                { fraction: ["∂L", { subscript: ["∂a", "j"] }] },
                "=",
                { fraction: ["∂L", "∂y"] },
                "·",
                { subscript: ["g", "j"] },
                "·",
                "(",
                { subscript: ["z", "j"] },
                "−",
                "y",
                ")",
              ],
            },
          ]}
        />
        <p>
          推导这一步时，先将 y 写成所有分支输出的加权和。对第 j 个 logit 求导，softmax
          雅可比中的 δₖⱼ 项贡献 gⱼzⱼ，另一项 −gₖgⱼ 对全部 k 求和后贡献
          −gⱼΣₖgₖzₖ。括号里剩下 zⱼ−y，最后乘以下游传回的梯度。
        </p>
        <p>
          对专家 E2，要从三个 token 分别拿到 dZ 与原输入的乘积。贡献为
          0.125×1、0.625×2、1.25×3，合计 5.125。只检查最后的输出不能发现把 E2
          权重梯度错误地除以 EP 度数的问题。
        </p>
        <h2>沿着实验代码定位五个操作</h2>
        <ol>
          <li>
            <code>owner.argsort(stable=True)</code> 将分配行按目的 rank
            排列。两份发往同一 rank 的行仍按原有顺序出现。
          </li>
          <li>
            <code>dist.all_to_all_single(recv_tensor, send_tensor)</code>{" "}
            先交换每个目的地的行数。数据交换时，接收张量按真实行数分配。
          </li>
          <li>
            <code>Exchange.apply</code> 的前向将连续张量按 send 切段，输出按 receive
            接收；反向互换两个 split 向量。空段也参与相同的集体操作。
          </li>
          <li>
            <code>returned[order.argsort()]</code> 撤销打包顺序。随后与 softmax
            权重逐行相乘、按 token 求和。
          </li>
          <li>
            <code>torch.testing.assert_close</code>{" "}
            用一个拥有全部输入和全部专家的独立计算图核验 loss、输出、dX、dLogits、dW
            和更新后的权重。
          </li>
        </ol>
        <h2>下载与运行</h2>
        <p>
          需要 Python、带 CPU/Gloo 的 PyTorch，以及两个本地子进程。已在 PyTorch 2.9 CPU
          运行以下命令。
          <a href={sitePath("/infra-textbook/moe-step.py")} download>
            下载完整实验 moe-step.py
          </a>
        </p>
        <pre>python3 moe-step.py</pre>
        <p>
          除普通的非均匀通信外，第二组让两个 rank
          都只向本地专家发数据；第三组让所有分配都指向 rank 0，rank 1
          的专家收到零行。三个配置都要打印自检成功。由此验证变长分片和梯度语义；这个标量实验的耗时不代表多
          GPU 专家层吞吐。
        </p>
        <h2>带着假设读工业实现</h2>
        <p>
          这里固定专家归属、取消容量截断、只用一个 EP 组。工业实现还要处理路由统计、分组
          GEMM、并行组布局和通信重叠。沿实际源码找出它在哪一步利用了这些条件，再将时间线与激活大小对应起来。
        </p>
        <div className={styles.destinations}>
          <a href={sitePath("/infra/source/#megatron-dispatch")}>
            进入 Megatron 源码阅读器
          </a>
          <a href={sitePath("/infra/benchmarks/")}>对照真实硬件测量</a>
          <a href={sitePath("/infra/practice/#coding")}>尝试分级编程练习</a>
        </div>
        <p>
          <a href="https://docs.pytorch.org/docs/2.9/distributed.html#torch.distributed.all_to_all_single">
            PyTorch 2.9 的 all_to_all_single 契约
          </a>{" "}
          ·{" "}
          <a href="https://docs.nvidia.com/megatron-core/developer-guide/0.15.0/api-guide/moe.html">
            Megatron-Core 的专家并行设计
          </a>
        </p>
      </div>
    </main>
  );
}
