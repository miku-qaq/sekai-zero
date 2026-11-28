import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { activities } from "@/content/infra/interactives";
import { sitePath } from "@/lib/site-path";
import { chaptersForLesson } from "@/content/infra/books/library";
import { ChapterList } from "../../books/library-ui";
import Simulator from "../../simulator";
import styles from "../../infra.module.css";
export const dynamic = "force-static";
export const generateStaticParams = () => activities.map(({ id }) => ({ id }));
type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const model = activities.find((a) => a.id === id);
  return {
    title: (model?.title ?? "模拟器") + " · MIKU AI Infra Lab",
    description: model?.prompt,
  };
}
export default async function Lab({ params }: Props) {
  const { id } = await params;
  const model = activities.find((a) => a.id === id);
  if (!model) notFound();
  return (
    <main id="main-content" className={styles.singleLab}>
      <nav aria-label="实验位置">
        <a href={sitePath("/infra/")}>教学中心</a> /{" "}
        <a href={sitePath("/infra/labs/")}>交互实验室</a>
      </nav>
      <h1>{model.title}</h1>
      <p>
        配套课程 · <a href={sitePath(model.coursePath)}>{model.courseTitle}</a>
      </p>
      <Simulator kind={id} family={model.family} standalone />
      <section>
        <h2>回到教材，解释这次实验</h2>
        <ChapterList entries={chaptersForLesson(model.lesson)} />
      </section>
    </main>
  );
}
