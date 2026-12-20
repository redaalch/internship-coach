import Link from "next/link";
import { Icon } from "../components/icon";
import styles from "./entry.module.css";

export default function Home() {
  return (
    <section className={styles.entry} aria-labelledby="welcome">
      <div>
        <h1 id="welcome">Where would you like to start?</h1>
        <p className={styles.intro}>No account needed to start.</p>
        <Link href="/demo" className={styles.demo}>Try the demo with sample data</Link>
      </div>
      <nav className={styles.choices} aria-label="Choose a task">
        <Link className={styles.choice} href="/posting" aria-labelledby="compare-title" aria-describedby="compare-summary">
          <span>
            <span className={styles.title} id="compare-title">Compare an internship</span>
            <span className={styles.summary} id="compare-summary">Bring a posting. Check whether the work and dates fit your plans.</span>
          </span>
          <span className={styles.goto}><Icon name="arrow" /></span>
        </Link>
        <Link className={styles.choice} href="/experience" aria-labelledby="cv-title" aria-describedby="cv-summary">
          <span>
            <span className={styles.title} id="cv-title">Create a CV</span>
            <span className={styles.summary} id="cv-summary">Build a CV from coursework, projects, club activities or paid work.</span>
          </span>
          <span className={styles.goto}><Icon name="arrow" /></span>
        </Link>
        <Link className={styles.prepare} href="/prepare">Prepare my CV for this internship <Icon name="arrow" /></Link>
      </nav>
    </section>
  );
}
