import { SiteFooter } from "../components/site-footer";
import { sitePath } from "@/lib/site-path";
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
              ["教材", "/infra/textbook/"],
              ["工程", "/infra/projects/"],
              ["源码", "/infra/source/"],
              ["实测", "/infra/benchmarks/"],
              ["练习", "/infra/practice/"],
              ["图谱", "/infra/atlas/"],
              ["实验室", "/infra/labs/"],
              ["论文", "/infra/research/"],
            ].map(([name, path]) => (
              <a key={path} href={sitePath(path)}>
                {name}
              </a>
            ))}
          </div>
          <Search />
        </div>
      </nav>
      {children}
      <SiteFooter />
    </div>
  );
}
