import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import type { Posting, Project } from "./model";
import styles from "./demo.module.css";
import { Icon, type IconName } from "../../components/icon";

export { Icon };

export function Action({ title, hint, icon, onClick }: {
  title: string; hint: string; icon?: IconName; onClick: () => void;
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
