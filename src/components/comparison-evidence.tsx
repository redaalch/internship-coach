import Link from "next/link";
import { evidenceStatuses, type ComparisonRow } from "../lib/comparison.ts";
import { Icon } from "./icon";
import styles from "../styles/results.module.css";

export default function ComparisonEvidence({ rows, compact = false, editable = false }: {
  rows: ComparisonRow[]; compact?: boolean; editable?: boolean;
}) {
  if (!rows.length) return null;
  return <div className={compact ? styles.compactEvidence : styles.evidence}>
    {!compact && <div className={styles.columnTitles} aria-hidden="true">
      <span>Requirement and priority</span><span>Evidence status</span><span>Your wording and explanation</span>
    </div>}
    {rows.map((row, index) => <article className={styles.row} key={index}>
      <div>
        <h3 dir="auto">{row.wording}</h3>
        <span className={styles.note}>{row.priority}</span>
      </div>
      <div>
        <div className={styles.indicator}>
          <Icon name={row.status} />
          <span>{evidenceStatuses[row.status]}</span>
        </div>
        {editable && <Link className={styles.correct} href={"/experience?from=posting&step=review&requirement=" + (index + 1)}
          aria-label={"Clarify or correct " + row.wording}>
          <Icon name="edit" />Clarify or correct
        </Link>}
      </div>
      {!compact && <div>
        {row.evidence.map((example, i) => <blockquote className={styles.quote} key={i}>
          <span>{example.source} · {example.section}</span><p dir="auto">{example.wording}</p>
        </blockquote>)}
        <p>{row.explanation}</p>
        {row.question && <p className={styles.question}>{row.question}</p>}
      </div>}
    </article>)}
  </div>;
}
