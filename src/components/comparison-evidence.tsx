import { evidenceStatuses, type ComparisonRow } from "../lib/comparison.ts";
import styles from "../styles/results.module.css";

export default function ComparisonEvidence({ rows }: { rows: ComparisonRow[] }) {
  return rows.map((row, index) => <article className={styles.row} key={index}>
    <div className={styles.labels}><span className={styles.priority}>{row.priority}</span>
      <span className={styles[row.status]}>{evidenceStatuses[row.status]}</span></div>
    <h3 dir="auto">{row.wording}</h3>
    {row.evidence.map((example, i) => <blockquote className={styles.quote} key={i}>
      <span>{example.source} · {example.section}</span><p dir="auto">{example.wording}</p>
    </blockquote>)}
    <p>{row.explanation}</p>
    {row.question && <p className={styles.question}>{row.question}</p>}
  </article>);
}
