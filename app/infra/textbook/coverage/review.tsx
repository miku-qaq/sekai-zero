import {
  books,
  bookPath,
  chapters,
  chaptersForLesson,
  projects,
} from "@/content/infra/books/library";
import { lessons } from "@/content/infra/catalog";
import { readingMap } from "@/content/infra/reading-map";
import { sitePath } from "@/lib/site-path";
import { ChapterList } from "../../books/library-ui";
import s from "../../books/library.module.css";

const phases = [
  {
    title: "盘点课程与参考资料",
    books: [],
    work: "逐项核对 AIInfraGuide 的目录入口，记录本站相应专题。梳理训练主线时发现，原有指针、线程、GEMM 和源码专题之间缺少从空文件开始的实现步骤。",
    check:
      "按唯一课程 ID 计数，同时检查一个参考入口映射到多个专题的情况；课程、术语、模拟器与练习各自计数。",
    next: "将原有材料作为专题继续使用，补写能够顺序学习的正文。",
  },
  {
    title: "打通书架、正文、专题与项目",
    books: ["systems"],
    work: "以一个地址为起点，将布局、局部性、模型输入和一次参数更新串联起来。新章可翻页、回看先修、按技术名检索、在原来的进度本记录阅读与掌握程度。",
    check:
      "编译运行 C++ 程序，核对偏移 6 个 float 等于 24 字节，以及通过别名修改后的结果。检查从任一专题返回教材的路径。",
    next: "用首次写 CUDA 的路径检验这种结构能否支持独立调试。",
  },
  {
    title: "用 CUDA 算子检验教材结构",
    books: ["gpu", "cuda", "performance"],
    work: "从向量加、越界和访存事务走到分块矩阵乘、向量载入、双缓冲、WMMA 与 CUTLASS。让同一份 CPU 参考贯穿每次 GPU 改动。",
    check:
      "在 TITAN Xp 上运行非整块、空专家和数值检查，七种 FP32 GEMM 各保留九轮原始样本。配合寄存器与 SASS 记录解释一个优化反而变慢的案例。WMMA 单独注明编译目标。",
    next: "把参数所有权、何时等数据和独立对照的写法移到分布式训练。",
  },
  {
    title: "扩展到训练框架与专家系统",
    books: ["pytorch", "network", "training", "moe", "megatron"],
    work: "让一个优化步贯穿反向图、集合通信、DP、TP、PP、ZeRO，再让同一批 token 经路由、两次交换、专家计算和梯度回传。",
    check:
      "手写 Ring 在 2、3、4 个 Gloo 进程上与库实现对照。用含空专家与倾斜路由的输入比较 MoE 参考结果与梯度。在固定上游文件应用修改，并记录单测覆盖边界。",
    next: "以确定正确的小系统为基线，练习换样本、定位瓶颈和推翻假设。",
  },
  {
    title: "补全语言、科研方法与复核路径",
    books: ["triton", "compiler", "research", "serving"],
    work: "用分块地址说明 Triton 的掩码，用布局和通信账本推导自动并行决策，再从原始计时重算配对差值。推理选读复用既有专题。",
    check:
      "在 CPU 验证地址与编译计划，用 Triton 解释器执行向量、行 softmax 和矩形 GEMM；三只内核离线编译为 sm_80。另从原始记录复算两组通信样本。修改计时配对时，两个配置各自的中位数可以保持固定，配对差值仍会改变。",
    next: "用新的硬件、形状和未见过的题目复测结论；由真实学习者独立完成下方验收任务后，记录卡住的位置并修订。",
  },
];
const reviews = [
  [
    "零基础学习者",
    "从空文件运行向量加，再把长度改成 1、32、33。检查到旧样例固定读取第 35 项，已改成按输入长度检查最后一项。练习中的 35 个元素和每块 16 线程也已加入模拟器，最后一块留下 13 个跳过的线程。",
  ],
  [
    "工程开发者",
    "用包含零有效标签的副本重跑 Project B。修正了写死的有效 token 数，让实际输入决定日志。用有意写错的块数验证错误会定位到具体下标。",
  ],
  [
    "高性能计算专家",
    "对照源码、计时范围、寄存器与真实指令。将注意力输出投影的宽度 H 与词表投影的宽度 V 区分。GEMM 记录区分静态指令位置、每线程寄存器与运行时间。",
  ],
  [
    "系统研究员",
    "独立复算配对差值，并构造改变配对顺序的反例。复算工具增加对重复配置、非有限样本的检查。Project B 的查询权重另用中心差分验证。",
  ],
  [
    "教材编辑",
    "沿知识点检索进入章节、再去专题、回到教材并恢复进度。补上专题开头的回读入口、章节内的知识点和移动端目录，让做题前可以回查先修。",
  ],
];
export function EditorialReview() {
  const refs = readingMap.flatMap((group) => group.entries);
  return (
    <section aria-labelledby="review-log">
      <h2 id="review-log">这版教材怎样编写与核验</h2>
      <details className={s.prior}>
        <summary>本次修订 · 从首个 CUDA 程序到独立优化 GEMM</summary>
        <p>
          从空目录试做后补齐了首个程序的
          main、设备缓冲、架构选择和逐步诊错。共享面板练习加入能给邻居搬数据的越界线程，工程增加空白答题文件、CPU
          地址判题和四阶段设备判题。
        </p>
        <p>
          首课与 3×5 转置在 TITAN Xp
          实跑，另写的一份四象限实现也通过四个阶段各七组形状。工作坊公布了两种 K
          长度下的 72
          个原始事件计时。其他硬件上的速度排序与真实新手的独立完成率仍待复测。
        </p>
        <a href={sitePath("/infra/textbook/cuda-gemm/")}>走一遍完整实作路线</a>
      </details>
      <p>
        2026 年 11 月 28 日版包含 {books.length} 本书、{chapters.length}{" "}
        个有正文的章节、{projects.reduce((n, p) => n + p.stages.length, 0)}{" "}
        个工程阶段。下方矩阵覆盖 {refs.length} 个参考目录入口，原有{" "}
        {lessons.filter((l) => chaptersForLesson(l.id).length).length}{" "}
        个专题均可返回教材。
      </p>
      {phases.map((p, i) => (
        <details className={s.prior} key={p.title}>
          <summary>
            阶段 {i + 1} · {p.title}
          </summary>
          <p>{p.work}</p>
          <p>
            <b>核验 </b>
            {p.check}
          </p>
          <p>
            <b>后续 </b>
            {p.next}
          </p>
          {p.books.length > 0 && (
            <>
              <h3>本阶段编写的章节</h3>
              <ChapterList
                entries={chapters.filter((e) => p.books.includes(e.book.id))}
              />
            </>
          )}
        </details>
      ))}
      <h3>五种模拟读者视角的复核记录</h3>
      <p>
        检查知识完整性时查缺失的先修与映射，检查教学连续性时逐步完成相邻任务。技术准确性要求原始出处和独立计算，解释深度要求能预测一次改动。实践价值由完整运行与故障诊断检验，科研价值由对照、边界和可证伪条件检验。
      </p>
      <dl>
        {reviews.map(([role, report]) => (
          <div className={s.prior} key={role}>
            <dt>
              <b>{role}</b>
            </dt>
            <dd>{report}</dd>
          </div>
        ))}
      </dl>
      <h3>可以独立提交的验收任务</h3>
      <ol className={s.checklist}>
        <li>
          给向量加换一个未见过的长度。先预测最后一个块的活动线程数，写出可运行的内核，让程序报告故意漏掉的第一个元素。
          <a href={sitePath("/infra/projects/operators/#stage-2")}>向量加工程</a>
        </li>
        <li>
          用三进程传输不能等分的数据。在纸上写出每轮收到的块，覆盖空块，再与库的
          All-Reduce 比较。
          <a href={sitePath("/infra/books/network/ring-algorithm/")}>
            Ring 的分块与更新
          </a>
        </li>
        <li>
          用两份有效 token 数不同的数据构造 DP，然后切开一层 MLP，再设置 PP
          边界。交付形状、通信方向、全局损失归一化和两步后的参数误差。
          <a href={sitePath("/infra/projects/training/")}>分布式训练工程</a>
        </li>
        <li>
          不看补丁，先预测某个 rank 没有 token
          时的分配和反向交换，写出修改后运行对照。标明哪些上游调用参与了此次单测。
          <a href={sitePath("/infra/books/megatron/source-lab/")}>
            Megatron-Core 修改实验
          </a>
        </li>
        <li>
          构造两个总 token 数相同、专家分布不同的输入。记录远端字节、专家行数、填充和每
          rank 完成时间，写出一个观测到就会放弃的假设。
          <a href={sitePath(bookPath("research"))}>科研实验设计</a>
        </li>
      </ol>
      <p>
        这些是可复跑的教学与工程验收。真实学习者在陌生问题上的独立完成率、跨节点网络表现，以及不同
        GPU 架构的性能排序仍需另行收集。
      </p>
    </section>
  );
}
