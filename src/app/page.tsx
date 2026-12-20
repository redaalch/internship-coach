import Link from "next/link";
import styles from "./entry.module.css";

export default function Home() {
  return (
    <section className={styles.entry} aria-labelledby="welcome">
      <div>
        <h1 id="welcome">Where would<br />you like to start?</h1>
        <p className={styles.intro}>No account needed to start.</p>
        <Link href="/demo" className="text-action">Try the demo with sample data</Link>
      </div>
      <nav className={styles.choices} aria-label="Choose a task">
        <Link className={styles.choice} href="/prepare" aria-labelledby="prepare-title" aria-describedby="prepare-summary">
          <span>
            <span className={styles.title} id="prepare-title">Prepare my CV for this internship</span>
            <span className={styles.summary} id="prepare-summary">Bring a posting and your experience. See the gaps and get a CV draft to edit and print.</span>
          </span>
          <span className={styles.goto} aria-hidden="true"><span className="arrow" /></span>
        </Link>
        <Link className={styles.choice} href="/posting" aria-labelledby="compare-title" aria-describedby="compare-summary">
          <span>
            <span className={styles.title} id="compare-title">Compare an internship</span>
            <span className={styles.summary} id="compare-summary">Bring a posting. Check whether the work and dates fit your plans.</span>
          </span>
          <span className={styles.goto} aria-hidden="true"><span className="arrow" /></span>
        </Link>
        <Link className={styles.choice} href="/experience" aria-labelledby="cv-title" aria-describedby="cv-summary">
          <span>
            <span className={styles.title} id="cv-title">Create a CV</span>
            <span className={styles.summary} id="cv-summary">Build a CV from coursework, projects, club activities, or paid work.</span>
          </span>
          <span className={styles.goto} aria-hidden="true"><span className="arrow" /></span>
        </Link>
      </nav>
    </section>
  );
}
