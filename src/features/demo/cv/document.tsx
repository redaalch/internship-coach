import type { DocumentData, Entry, Section, Template } from "./model";
import styles from "./document.module.css";

function Entries({ section, entries }: { section: Section; entries: Entry[] }) {
  const visible = entries.filter(entry => Object.values(entry).some(value => value.trim()));
  if (!visible.length) return null;
  return <section className={section === "Skills" ? styles.skills : styles.group}>
    <h3>{section}</h3>
    {visible.map((entry, index) => <div key={index} className={styles.item}>
      {section === "Skills" ? <p>{entry.title && <b>{entry.title}</b>} {entry.text}</p> : <>
        {(entry.title || entry.dates) && <div className={styles.title}>
          <b dir="auto">{entry.title}</b>
          {entry.dates && <span>{entry.dates}</span>}
        </div>}
        {entry.text && <p dir="auto">{entry.text}</p>}
      </>}
    </div>)}
  </section>;
}

export default function CVDocument({ data, template }: { data: DocumentData; template: Template }) {
  const { name, role, location, email, summary, languages } = data.Profile;
  const column = template === "Column";
  const identity = (name || role || location || email) && <div className={styles.identity}>
    {name && <h2 dir="auto">{name}</h2>}
    {role && <p dir="auto">{role}</p>}
    {(location || email) && <div className={styles.contacts}>
      {location && <span dir="auto">{location}</span>}{email && <span>{email}</span>}
    </div>}
    {template === "Studio" && <div className={styles.mark} aria-hidden="true"><i /><i /><i /></div>}
  </div>;
  const skills = <>
    <Entries section="Skills" entries={data.Skills} />
    {languages && <section className={styles.group}><h3>Languages</h3><p dir="auto">{languages}</p></section>}
  </>;

  return <div className={styles.scale}>
    <article className={styles.sheet + " " + styles[template]} aria-label="CV document" data-template={template}>
      <table role="presentation" className={styles.paper}>
        <thead aria-hidden="true"><tr><td /></tr></thead>
        <tbody><tr><td>
          <div className={styles.content}>
            {column && <div className={styles.sidebar}>{identity}{skills}</div>}
            <div className={styles.body}>
              {!column && identity}
              {summary && <section className={styles.summary}>
                {column && <h3>Profile</h3>}<p dir="auto">{summary}</p>
              </section>}
              <Entries section="Education" entries={data.Education} />
              <Entries section="Projects" entries={data.Projects} />
              <Entries section="Experience" entries={data.Experience} />
              {!column && skills}
            </div>
          </div>
        </td></tr></tbody>
        <tfoot aria-hidden="true"><tr><td /></tr></tfoot>
      </table>
    </article>
  </div>;
}
