import { useState } from "react";
import { Dialog, Heading, Icon } from "../ui";
import { comparison, isNode, story, type Application } from "../auto/application";
import {
  approve, current, example, excel, jobs, lantern, later, plans, postings, workKey,
  type Session, type Stage, type Track, type Work,
} from "./model";
import { Patterns, Role, SavedRoles } from "./patterns";
import { Paused, PlanView, Practice } from "./practice";
import { Evidence, Profile } from "./evidence";
import layout from "../auto/auto.module.css";
import common from "../demo.module.css";
import styles from "./coaching.module.css";

function Question({ session, answer }: { session: Session; answer: (option: "yes" | "no" | "unsure") => void }) {
  const chart = session.plan === "excel";
  return <div className={styles.project}>
    <section className={layout.rail}>
      <h2>{chart ? excel.role : "API testing"}</h2>
      <p>{chart ? excel.posting : "Atlas Studio prefers API testing. You can finish the application today and practice later."}</p>
      <div className={layout.quote}>
        <span>{chart ? "Salma’s experience" : "What counts"}</span>
        <blockquote>{chart ? "“" + excel.experience + "”" : "Send a request and check that the API responds as expected."}</blockquote>
      </div>
      {chart && <p>Salma keeps the receipts for her student club. Could she use them to practice?</p>}
    </section>
    <section className={layout.panel}>
      <h2>Think about your own work</h2>
      <div className={styles.answers}>
        <button className={common.secondary} onClick={() => answer("yes")}>I’ve already done this <Icon name="arrow" /></button>
        <button className={common.secondary} onClick={() => answer("no")}>I haven’t done it yet <Icon name="arrow" /></button>
        <button className={common.link} onClick={() => answer("unsure")}>I’m not sure</button>
      </div>
      {session.answer === "unsure" && <div role="status" className={styles.unsure}>
        <h3>What would count?</h3>
        <p>{chart ? "If you selected amounts in Excel and inserted a chart to compare them, that counts. Keeping receipts alone doesn’t show whether you’ve made a chart." :
          "For example, you might have checked that a missing note returns an error. Writing the sharing route alone doesn’t show whether you tested it."}</p>
        <p>This skill stays unconfirmed. You can come back later.</p>
      </div>}
    </section>
  </div>;
}

type Props = {
  track: Track; stage: Stage; session: Session; save: (session: Session) => void;
  go: (stage: Stage, replace?: boolean) => void; leave: () => void; returnLabel: string;
  base: Application; submitted: boolean; stored: boolean;
};

export default function Coach({ stage, track, session, save, go, leave, returnLabel, base, submitted, stored }: Props) {
  const [dialog, show] = useState<"roles" | "lantern">();
  const { plan, answer, approved, declined } = session;
  const chart = track === "excel";
  const prior = answer === "yes";
  const work = current(session);
  const project = plans[plan];
  const hasRoute = comparison(base).some(row => isNode(row.wording) && row.status === "supported");
  const titles: Record<Stage, [string, string]> = {
    patterns: ["What keeps coming up?", "See which skills appear across your " + jobs.length + " saved internships."],
    question: [chart ? excel.clarify : "Have you tested an API before?", "An example from class, a club or a personal project can count."],
    project: [project.title, chart ? "“" + excel.studentAnswer + "”" : plan === "T02"
      ? "Start with a small task endpoint. Practice one successful request and two ways a request can fail."
      : (hasRoute ? "Build on your Node.js work." : "Use the team’s shared notes app.") +
        " API testing appears in " + postings("API testing").count + " saved roles. Practice it with three tests."],
    practice: [prior ? "Tell us about your example." : chart ? "Chart your club’s expenses." :
      plan === "T01" ? "Test your sharing route." : "Test your task API.",
      prior ? "You can use work you’ve already completed." : (chart ? "Excel" : "API testing") + " · " + project.time],
    paused: ["Pick up where you left off.", stored ? "Your sample progress is saved in this browser." : "Progress is available in this tab."],
    evidence: ["Review your evidence.", "Decide what to include in your next application."],
    profile: [declined || !approved ? "Your profile is unchanged." : "Your new example is ready.",
      declined || !approved ? "You can revisit your evidence whenever you’re ready." :
      "Your profile and " + (chart ? excel.role : lantern.fictional_employer) + " draft now include your work."],
  };
  const back: Partial<Record<Stage, [Stage, string]>> = {
    question: chart ? undefined : ["patterns", "Saved internships"],
    project: chart ? ["question", "Your answer"] : ["patterns", "Saved internships"],
    practice: prior ? ["question", "Your answer"] : ["project", "Project overview"],
    paused: ["practice", "Project workspace"],
    evidence: ["practice", prior ? "Your example" : "Project workspace"],
    profile: chart ? undefined : ["patterns", "Saved internships"],
  };
  function setWork(item: Work) {
    save({ ...session, started: true, work: { ...session.work, [workKey(session)]: item } });
  }
  function respond(option: "yes" | "no" | "unsure") {
    save({ ...session, answer: option, started: option === "yes", declined: false });
    if (option !== "unsure") go(option === "yes" ? "practice" : "project");
  }
  const [title, lead] = titles[stage];
  const prev = back[stage];
  const future = !chart && (stage === "evidence" || stage === "profile" || (stage === "practice" && work.sample));
  return <div className={layout.workspace + " " + styles.coach}>
    <div className={layout.top}>
      <button onClick={() => prev ? go(prev[0], true) : leave()}><Icon name="back" />{prev?.[1] ?? returnLabel}</button>
      {stage === "patterns" && <button className={common.link} onClick={() => show("roles")}><Icon name="bookmark" />All saved roles</button>}
      {stage === "practice" && <button className={common.link} onClick={() => go("paused")}><Icon name="bookmark" />Save &amp; pause</button>}
      {stage === "project" && !chart && <button className={common.link} onClick={() => go("question")}>Change answer</button>}
    </div>
    <div className={layout.heading + " " + styles.head}>
      <div><Heading title={title}>{lead}</Heading></div>
      {!chart && stage === "evidence" && <button className={layout.role} onClick={() => show("lantern")}>
        <span><strong>{lantern.internship}</strong><small>{lantern.fictional_employer}</small></span><Icon name="next" />
      </button>}
    </div>
    {stage === "patterns" && <Patterns session={session} base={base} go={go} />}
    {stage === "question" && <Question session={session} answer={respond} />}
    {stage === "project" && <PlanView session={session} switchPlan={plan => save({ ...session, plan, started: !!session.work[plan] })}
      start={() => {
        save({ ...session, started: true, answer: "no", work: { ...session.work, [plan]: work } });
        go("practice");
      }} />}
    {stage === "practice" && <Practice session={session} setWork={setWork}
      preview={proposal => { setWork({ ...work, proposal }); go("evidence"); }} />}
    {stage === "paused" && <Paused session={session} stored={stored} resume={() => go("practice", true)}
      load={() => { setWork(example(plan)); go("practice"); }} />}
    {stage === "evidence" && <Evidence session={session} revise={proposal => setWork({ ...work, proposal })}
      decide={accept => {
        const next = accept ? approve(session) : { ...session, declined: true };
        if (!next) return;
        save(next);
        go("profile", true);
      }} />}
    {stage === "profile" && <Profile session={session} base={base} submitted={submitted} track={track} go={go} stored={stored}
      undo={() => save({ ...session, approved: session.previous ?? undefined, previous: undefined, declined: true })} />}
    {!chart && <footer className={layout.footer}><span>Fictional sample</span>
      <time dateTime={future ? later.demo_date : story.demo_date}>{future ? "22 May 2027" : "14 May 2027"}</time>
    </footer>}
    {dialog && <Dialog title={dialog === "roles" ? "All saved roles" : lantern.fictional_employer} closeLabel="Close" close={() => show(undefined)}>
      {dialog === "roles" ? <SavedRoles /> : <Role job={lantern} />}
    </Dialog>}
  </div>;
}
