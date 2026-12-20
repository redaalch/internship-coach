import Link from "next/link";
import type { ReactNode } from "react";
import type { DateField, PostingReview } from "../../lib/postings/posting.ts";
import styles from "../../styles/results.module.css";

export const savedBase = "/saved-internships";
export const savedApi = "/api/saved-internships";

export function savedTitle(posting: Pick<PostingReview, "role">) {
  return posting.role || "Untitled internship";
}

export function savedDate(posting: Pick<PostingReview, "dateConflicts"> & Partial<Record<DateField, string>>, field: DateField) {
  return posting[field] || (posting.dateConflicts.includes(field) ? "Conflicting dates" : "Not listed");
}

export function SavedShell({ title, intro, children, back }: { title: string; intro?: string; children: ReactNode; back?: boolean }) {
  return <div className={styles.workspace}>
    <Link className="back-link" href={back ? savedBase : "/"}><span className="arrow" aria-hidden="true" />
      {back ? "Back to saved internships" : "Back to choices"}
    </Link>
    <header className={styles.header}><h1>{title}</h1>{intro && <p dir="auto">{intro}</p>}</header>
    {children}
  </div>;
}

export function SavedError({ message, retry }: { message: string; retry?: () => void }) {
  return <section className={styles.empty} aria-label="Saved work message">
    <p className={styles.formError} role="alert">{message}</p>
    {retry && <button className={styles.primary} type="button" onClick={retry}>Try again</button>}
  </section>;
}
