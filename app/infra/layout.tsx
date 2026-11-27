import { SiteFooter } from "../components/site-footer";
import { sitePath } from "@/lib/site-path";
import { activities } from "@/content/infra/interactives";
import { results } from "@/content/infra/catalog";
import { Search } from "./search";
import styles from "./infra.module.css";
export default function InfraLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.labShell}>
      <nav aria-label="教学中心导航" className={styles.labNav}>
        <div>
          <a className={styles.wordmark} href={sitePath("/infra/")}>
            <b aria-hidden="true">μ</b> MIKU AI Infra Lab
          </a>
          <div className={styles.navLinks}>
            {[
              ["课程", "/infra/#curriculum"],
              ["知识图谱", "/infra/atlas/"],
              ["实验室", "/infra/labs/"],
              ["论文与科研", "/infra/research/"],
            ].map(([name, path]) => (
              <a key={path} href={sitePath(path)}>
                {name}
              </a>
            ))}
          </div>
          <Search
            items={[
              ...results,
              ...activities.map((a) => ({
                kind: "模拟器",
                title: a.title,
                context: [a.id, a.prompt, ...a.controls].join(" · "),
                path: a.path,
              })),
            ]}
          />
        </div>
      </nav>
      {children}
      <SiteFooter />
    </div>
  );
}
