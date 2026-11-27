import { sitePath } from "@/lib/site-path";
import styles from "./resources.module.css";

interface SectionLink {
  id: string;
  name: string;
  count: number;
  unit: string;
}

export function ResourcesHeader({
  title,
  description,
  sections,
}: {
  title: string;
  description: string;
  sections: SectionLink[];
}) {
  return (
    <header className={styles.header}>
      <nav className={styles.breadcrumbs} aria-label="面包屑">
        <a href={sitePath("/infra/")}>教学中心</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{title}</span>
      </nav>
      <div className={styles.introduction}>
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <nav className={styles.sectionLinks} aria-label="页内导航">
          {sections.map((section) => (
            <a key={section.id} href={`#${section.id}`}>
              <strong>{section.name}</strong>
              <small>
                {section.count} {section.unit}
              </small>
              <span aria-hidden="true">↓</span>
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
