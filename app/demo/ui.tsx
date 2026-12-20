import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import type { Posting, Project } from "./model";
import styles from "./demo.module.css";

const paths = {
  bookmark: "M6 3h12v18l-6-4-6 4z",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7 7-7-7 7-7",
  plus: "M5 12h14M12 5v14",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.15",
  file: "M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h6",
  work: "M3 6h18v15H3zM8 6V3h8v3M3 11l9 2 9-2M12 12v3",
  team: "M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4a4 4 0 0 1 0 7m1 3a5 5 0 0 1 3 5",
  learning: "M2 9l10-5 10 5-10 5zM6 11v6q6 4 12 0v-6m4-2v7",
  link: "M10 14a5 5 0 0 1 0-7l3-3a5 5 0 0 1 7 7l-3 3m-7-4-6 6m10-6a5 5 0 0 1 0 7l-3 3a5 5 0 0 1-7-7l3-3",
  edit: "M4 16 16 4l4 4L8 20H4zM14 6l4 4",
  remove: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  copy: "M8 8h12v13H8zM4 16H3V3h12v1",
  letter: "M2 5h20v14H2zM2 5l10 8L22 5",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6",
  next: "M9 5l7 7-7 7",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  found: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7.5 12l3 3 6-6",
  supported: "M4 12l5 5L20 6",
  missing: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12h10",
  clarify: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 7v6m0 4v.1",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

export function Action({ title, hint, icon, onClick }: {
  title: string; hint: string; icon?: keyof typeof paths; onClick: () => void;
}) {
  return <button type="button" className={styles.choice} aria-label={title} onClick={onClick}>
    {icon && <span className={styles.symbol}><Icon name={icon} /></span>}
    <span><strong>{title}</strong><span>{hint}</span></span>
    <span className={styles.circle}><Icon name="arrow" /></span>
  </button>;
}

export function Dialog({ title, close, children, closeLabel = "Cancel" }: {
  title: string; close: () => void; children: ReactNode; closeLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-labelledby="demo-dialog-title" onCancel={close}>
    <h2 id="demo-dialog-title" tabIndex={-1}>{title}</h2>
    {children}
    <button className={styles.cancel} type="button" onClick={close}>{closeLabel}</button>
  </dialog>;
}

export function Heading({ title, children }: { title: string; children: ReactNode }) {
  return <>
    <h1 tabIndex={-1}>{title}</h1>
    <p className={styles.lead}>{children}</p>
  </>;
}

export function Note({ children }: { children: ReactNode }) {
  return <p className={styles.note}><Icon name="info" />{children}</p>;
}

export function Original({ title, children }: { title: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => { ref.current!.open = window.matchMedia("(min-width: 801px)").matches; }, []);
  return <details ref={ref} className={styles.original}>
    <summary>{title}</summary><div>{children}</div>
  </details>;
}

export function ProjectText({ projects }: { projects: Project[] }) {
  return projects.map(({ title, text }, index) => <div key={index}>
    {title && <strong dir="auto">{title}</strong>}<p className={styles.raw} dir="auto">{text}</p>
  </div>);
}

export function Comparing({ posting }: { posting: Posting }) {
  return <div className={styles.comparing}>
    <Icon name="work" />
    <div><p>Comparing with</p><strong dir="auto">{posting.role}</strong><p dir="auto">{posting.employer}</p></div>
  </div>;
}

export function Facts({ posting }: { posting: Posting }) {
  return <dl className={styles.facts}>
    <div><dt>Eligibility</dt><dd>{posting.eligibility || "Not stated"}</dd></div>
    <div><dt>Internship dates</dt><dd>{posting.dates || "Not stated"}</dd></div>
    <div><dt>Application deadline</dt><dd>{posting.deadline || "Not stated"}</dd></div>
  </dl>;
}

export function ResultHeading({ title, posting, children, facts }: {
  title: string; posting: Posting; children: ReactNode; facts?: boolean;
}) {
  return <div className={facts ? styles.compareHeading : styles.resultHeading}>
    <div><Heading title={title}>{children}</Heading></div>
    <aside className={styles.context}>
      <p className={styles.caption}>Confirmed posting{posting.id === "example-studio" && " · Fictional example"}</p>
      <strong dir="auto">{posting.role}</strong><p dir="auto">{posting.employer}</p>
      {facts && <Facts posting={posting} />}
    </aside>
  </div>;
}

export function Next({ children, disabled }: { children: ReactNode; disabled?: boolean }) {
  return <button className={styles.primary} type="submit" disabled={disabled}>{children}<Icon name="arrow" /></button>;
}

export function ErrorMessage({ message }: { message: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (message) ref.current?.focus(); }, [message]);
  return message ? <p ref={ref} tabIndex={-1} role="alert">{message}</p> : null;
}
