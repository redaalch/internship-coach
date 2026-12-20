import type { cvDocument } from "../lib/cv/cv-preview.ts";
import type { CvDetails } from "../lib/guest-session.ts";
import styles from "../styles/results.module.css";

export default function CvDocumentView({ document, details, educationLast = false }: {
  document: ReturnType<typeof cvDocument>;
  details?: CvDetails;
  educationLast?: boolean;
}) {
  const name = details?.name ?? document.name;
  const contact = details?.contact ?? document.contact;
  const education = details?.education ?? document.education;
  const [school, ...study] = education.split(/\r?\n/u);
  const educationSection = education ? <section className={styles.cvSection}>
    <h3 className={styles.cvSectionTitle} dir="auto">{document.educationTitle ?? "Education"}</h3>
    {study.length > 0 && school ? <>
      <h4 className={styles.cvEntryTitle} dir="auto">{school}</h4>
      <p dir="auto">{study.join("\n")}</p>
    </> : <p dir="auto">{education}</p>}
  </section> : null;
  const content = <article className={styles.document} aria-label="CV document">
    {(name || contact) && <header className={styles.cvHeader}>
      {name && <h2 dir="auto">{name}</h2>}
      {contact && <p className={styles.contact} dir="auto">{contact.split(/\r?\n/u).map(line => line.trim()).filter(Boolean).join(" · ")}</p>}
    </header>}
    {!educationLast && educationSection}
    {document.sections.map(section => <section className={styles.cvSection} key={section.title}>
      <h3 className={styles.cvSectionTitle} dir="auto">{section.title}</h3>
      {section.groups.map((group, i) => <div className={styles.cvEntry} key={i}>
        {(group.heading || group.metadata?.length) && <div className={styles.cvEntryHeader}>
          {group.heading && <h4 className={styles.cvEntryTitle} dir="auto">{group.heading}</h4>}
          {group.metadata?.map((line, index) => <p className={styles.cvMetadata} dir="auto" key={index}>{line}</p>)}
        </div>}
        {section.contributions ? <ul className={styles.cvBullets}>
          {group.lines.map((line, j) => <li key={j} dir="auto">{line}</li>)}
        </ul> : group.lines.map((line, j) => <p key={j} dir="auto">{line}</p>)}
      </div>)}
    </section>)}
    {educationLast && educationSection}
    {!name && !contact && !education && !document.sections.length &&
      <p className={styles.screenOnly}>Add your CV details or mark a contribution as your own to see it here.</p>}
  </article>;

  return <table className={styles.cvPaper} role="presentation">
    <thead aria-hidden="true"><tr><td /></tr></thead>
    <tbody><tr><td>{content}</td></tr></tbody>
    <tfoot aria-hidden="true"><tr><td /></tr></tfoot>
  </table>;
}
